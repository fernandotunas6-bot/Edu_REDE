-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- Fase 5 (docs/GESTAO-ESCOLAR.md §10): avisos aos encarregados de educação, pelos canais que o sistema já tem.
--
--   * Propina a vencer (N dias antes do vencimento) e propina em atraso (no dia seguinte): ao encarregado principal
--     (sem principal, a todos), porque é quem paga.
--   * Notas publicadas: quando a direcção publica um trimestre, um aviso por aluno a cada encarregado, com as
--     negativas do trimestre.
--   * Faltas: ao fim do dia, as faltas por justificar de cada aluno (as dos dois dias antes também, para as aulas
--     registadas no dia seguinte).
--
-- A base de dados escreve os avisos em escola_avisos (um por encarregado, com uma chave que impede repetir) e põe-nos
-- no sino do site de quem tem conta (customer_notifications, tipo 'escola'). A Edge Function (POST /cron/escola-avisos)
-- envia o email, o push e, se a escola o ligar, a SMS. O agendador só a chama entre as 7 h e as 21 h de Luanda e só
-- quando há avisos por enviar.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. O que a escola quer avisar, e quem não quer avisos
-- ---------------------------------------------------------------------------------------------------------------
alter table public.escola_configuracoes
  add column if not exists avisos_propinas boolean not null default true,
  add column if not exists avisos_propinas_dias smallint not null default 3,
  add column if not exists avisos_notas boolean not null default true,
  add column if not exists avisos_faltas boolean not null default true,
  add column if not exists avisos_sms boolean not null default false;
alter table public.escola_configuracoes drop constraint if exists escola_configuracoes_avisos_propinas_dias;
alter table public.escola_configuracoes add constraint escola_configuracoes_avisos_propinas_dias
  check (avisos_propinas_dias between 1 and 15);
comment on column public.escola_configuracoes.avisos_propinas_dias is 'Quantos dias antes do vencimento sai o aviso da propina.';
comment on column public.escola_configuracoes.avisos_sms is
  'Os avisos também por SMS (pagas, com o teto diário de Integrações → PRO2SMS). O email, o push e o sino são sempre.';

alter table public.encarregados add column if not exists recebe_avisos boolean not null default true;
comment on column public.encarregados.recebe_avisos is 'Falso: a escola não lhe envia avisos de propinas, notas nem faltas.';

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Os avisos: um por encarregado, à espera de envio
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.escola_avisos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('propina_a_vencer', 'propina_vencida', 'notas_publicadas', 'faltas')),
  chave text not null unique check (length(chave) <= 200),
  aluno_id uuid not null references public.alunos (id) on delete cascade,
  encarregado_id uuid not null references public.encarregados (id) on delete cascade,
  titulo text not null check (length(btrim(titulo)) between 1 and 120),
  texto text not null check (length(btrim(texto)) between 1 and 500),
  link text not null default '/escola' check (link ~ '^/[^/]'),
  criado timestamptz not null default now(),
  enviado_em timestamptz,
  canais jsonb not null default '{}'::jsonb,
  erro text not null default '' check (length(erro) <= 300)
);
comment on table public.escola_avisos is
  'Os avisos aos encarregados (propinas, notas, faltas). A chave não deixa repetir; enviado_em e canais dizem o que saiu.';
create index if not exists escola_avisos_por_enviar_idx on public.escola_avisos (criado) where enviado_em is null;
create index if not exists escola_avisos_criado_idx on public.escola_avisos (criado desc);
create index if not exists escola_avisos_aluno_idx on public.escola_avisos (aluno_id);
create index if not exists escola_avisos_encarregado_idx on public.escola_avisos (encarregado_id);

alter table public.escola_avisos enable row level security;
drop policy if exists escola_avisos_ler on public.escola_avisos;
create policy escola_avisos_ler on public.escola_avisos for select to authenticated using ((select private.escola_equipa()));
revoke all on table public.escola_avisos from public, anon, authenticated;
grant select on public.escola_avisos to authenticated;
grant select, update on public.escola_avisos to service_role;

-- O sino do site e o registo dos envios aceitam a escola.
select private.check_list_add('public.customer_notifications', 'customer_notifications_kind_check', 'kind', array['escola']);
-- A regra dos contextos escreve-se por extenso (o teste notificationContexts.test.ts lê-a assim): a de
-- 20261129120000_avise_me_quando_chegar, com 'escola'.
alter table public.notification_logs drop constraint if exists notification_logs_context_check;
alter table public.notification_logs add constraint notification_logs_context_check
  check (context = any (array[
    'order', 'order_status', 'payment', 'receipt', 'account', 'welcome', 'test', 'contact', 'campaign',
    'staff_alert', 'staff_summary', 'staff_report', 'support_reply', 'support_notice', 'thanks', 'colportagem', 'otp',
    'reposicao', 'escola'
  ]));

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Ajudas: o valor em kwanzas, o nome curto, quem recebe e a escrita do aviso
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_kz(p numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(trunc(abs(p))::bigint::text, '(\d)(?=(\d{3})+$)', '\1 ', 'g')
    || case when abs(p) <> trunc(abs(p)) then ',' || lpad(round((abs(p) - trunc(abs(p))) * 100)::int::text, 2, '0') else '' end
    || ' Kz';
$$;

-- «Ana Maria Ngola» → «Ana Ngola»: o título fica curto e ainda distingue irmãos.
create or replace function private.escola_nome_curto(p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  with n as (select regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g') as nome)
  select case when position(' ' in nome) = 0 then nome
              else split_part(nome, ' ', 1) || ' ' || regexp_replace(nome, '^.* ', '') end
  from n;
$$;

-- Quem recebe os avisos de um aluno: os encarregados que os aceitam. p_so_principal: só o principal (sem principal
-- marcado, todos).
create or replace function private.escola_destinatarios(p_aluno uuid, p_so_principal boolean)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ae.encarregado_id
  from public.aluno_encarregados ae
  join public.encarregados e on e.id = ae.encarregado_id
  where ae.aluno_id = p_aluno and e.recebe_avisos
    and (not p_so_principal or ae.principal
         or not exists (select 1 from public.aluno_encarregados x where x.aluno_id = p_aluno and x.principal));
$$;

-- Escreve o aviso para cada encarregado. A chave leva o encarregado: o mesmo aviso nunca sai duas vezes à mesma pessoa.
create or replace function private.escola_escrever_aviso(
  p_tipo text, p_chave text, p_aluno uuid, p_so_principal boolean, p_titulo text, p_texto text, p_link text
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  insert into public.escola_avisos (tipo, chave, aluno_id, encarregado_id, titulo, texto, link)
  select p_tipo, left(p_chave || ':' || d, 200), p_aluno, d, left(p_titulo, 120), left(p_texto, 500), p_link
  from private.escola_destinatarios(p_aluno, p_so_principal) d
  on conflict (chave) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- No sino de quem tem conta no site (já dado por enviado: o resto dos canais é com escola_avisos).
create or replace function private.escola_avisos_no_sino()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.customer_notifications (customer_id, kind, title, body, href, dispatched_at)
  select e.profile_id, 'escola', new.titulo, new.texto, new.link, now()
  from public.encarregados e
  where e.id = new.encarregado_id and e.profile_id is not null;
  return null;
end $$;
drop trigger if exists escola_avisos_no_sino on public.escola_avisos;
create trigger escola_avisos_no_sino after insert on public.escola_avisos
  for each row execute function private.escola_avisos_no_sino();

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Os geradores
-- ---------------------------------------------------------------------------------------------------------------

-- Propinas: as que vencem de hoje a N dias, e as que venceram na última semana (uma vez cada). Só alunos activos.
create or replace function private.escola_gerar_avisos_propinas(p_hoje date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.escola_configuracoes%rowtype;
  v_n int := 0;
  r record;
begin
  select * into v_cfg from public.escola_configuracoes where id;
  if not coalesce(v_cfg.avisos_propinas, false) or p_hoje is null then return 0; end if;
  for r in
    select c.id, c.aluno_id, c.descricao, c.vencimento, c.valor - c.valor_pago as em_falta, a.nome,
           c.vencimento >= p_hoje as a_vencer
    from public.cobrancas c
    join public.alunos a on a.id = c.aluno_id
    where c.tipo = 'propina' and c.estado in ('por_pagar', 'parcial') and a.estado = 'activo'
      and c.vencimento between p_hoje - 7 and p_hoje + v_cfg.avisos_propinas_dias
    order by c.vencimento
  loop
    if r.a_vencer then
      v_n := v_n + private.escola_escrever_aviso('propina_a_vencer', 'propina_a_vencer:' || r.id, r.aluno_id, true,
        'Propina a vencer · ' || private.escola_nome_curto(r.nome),
        r.descricao || ' de ' || r.nome || ': ' || private.escola_kz(r.em_falta)
          || case when r.vencimento = p_hoje then ', vence hoje.' else ', vence a ' || to_char(r.vencimento, 'DD/MM/YYYY') || '.' end
          || ' Pode pagar na tesouraria da escola. Se já pagou, ignore este aviso.',
        '/escola?aluno=' || r.aluno_id || '&aba=propinas');
    else
      v_n := v_n + private.escola_escrever_aviso('propina_vencida', 'propina_vencida:' || r.id, r.aluno_id, true,
        'Propina em atraso · ' || private.escola_nome_curto(r.nome),
        r.descricao || ' de ' || r.nome || ': ' || private.escola_kz(r.em_falta) || ' por pagar desde '
          || to_char(r.vencimento, 'DD/MM/YYYY') || '. Regularize na tesouraria da escola. Se já pagou, ignore este aviso.',
        '/escola?aluno=' || r.aluno_id || '&aba=propinas');
    end if;
  end loop;
  return v_n;
end $$;

-- Faltas por justificar, uma mensagem por aluno e por dia. Olha também os dois dias antes: há aulas registadas no
-- dia seguinte. Um dia que já teve aviso não volta a ter.
create or replace function private.escola_gerar_avisos_faltas(p_dia date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.escola_configuracoes%rowtype;
  v_n int := 0;
  r record;
begin
  select * into v_cfg from public.escola_configuracoes where id;
  if not coalesce(v_cfg.avisos_faltas, false) or p_dia is null then return 0; end if;
  for r in
    select m.aluno_id, a.nome, au.data, count(*)::int as n, string_agg(distinct d.nome, ', ' order by d.nome) as disciplinas
    from public.presencas p
    join public.aulas au on au.id = p.aula_id
    join public.matriculas m on m.id = p.matricula_id
    join public.alunos a on a.id = m.aluno_id
    join public.disciplinas d on d.id = au.disciplina_id
    where p.estado = 'falta' and au.data between p_dia - 2 and p_dia and m.estado = 'activa' and a.estado = 'activo'
    group by m.aluno_id, a.nome, au.data
    order by au.data
  loop
    v_n := v_n + private.escola_escrever_aviso('faltas', 'faltas:' || r.aluno_id || ':' || r.data, r.aluno_id, false,
      case when r.n = 1 then 'Falta' else 'Faltas' end || ' · ' || private.escola_nome_curto(r.nome),
      r.nome || ' faltou a ' || r.n || case when r.n = 1 then ' aula' else ' aulas' end || ' no dia '
        || to_char(r.data, 'DD/MM/YYYY') || ': ' || r.disciplinas
        || '. Se houve motivo, fale com o director de turma para a justificar.',
      '/escola?aluno=' || r.aluno_id || '&aba=notas');
  end loop;
  return v_n;
end $$;

-- Notas publicadas: um aviso por aluno com notas nesse trimestre, a cada encarregado, com as negativas.
create or replace function private.escola_gerar_avisos_notas(p_trimestre uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.escola_configuracoes%rowtype;
  v_tri public.trimestres%rowtype;
  v_n int := 0;
  v_com int;
  v_negativas text;
  r record;
begin
  select * into v_cfg from public.escola_configuracoes where id;
  select * into v_tri from public.trimestres where id = p_trimestre;
  if not found or not v_tri.notas_publicadas or not coalesce(v_cfg.avisos_notas, false) then return 0; end if;
  for r in
    select m.id as matricula_id, m.aluno_id, a.nome, c.nome as classe, t.nome as turma, c.nota_minima
    from public.matriculas m
    join public.alunos a on a.id = m.aluno_id
    join public.turmas t on t.id = m.turma_id
    join public.classes c on c.id = t.classe_id
    where m.ano_lectivo_id = v_tri.ano_lectivo_id and m.estado = 'activa' and a.estado = 'activo'
      and exists (select 1 from public.notas x where x.matricula_id = m.id and x.trimestre = v_tri.numero)
  loop
    select count(*) filter (where x.mt is not null)::int,
           string_agg(x.disciplina || ' (' || round(x.mt)::int || ')', ', ' order by x.ordem, x.disciplina)
             filter (where round(x.mt) < r.nota_minima)
    into v_com, v_negativas
    from (
      select n.disciplina, n.ordem, case v_tri.numero when 1 then n.mt1 when 2 then n.mt2 else n.mt3 end as mt
      from private.escola_notas_da_matricula(r.matricula_id, false) n
    ) x;
    v_n := v_n + private.escola_escrever_aviso('notas_publicadas', 'notas:' || p_trimestre || ':' || r.aluno_id, r.aluno_id, false,
      'Notas do ' || v_tri.numero || '.º trimestre · ' || private.escola_nome_curto(r.nome),
      'Já saíram as notas do ' || v_tri.numero || '.º trimestre de ' || r.nome || ' (' || r.classe || ', turma ' || r.turma || ').'
        || case
             when v_com = 0 then ''
             when v_negativas is null then ' Sem negativas.'
             else ' Negativas: ' || v_negativas || '.'
           end,
      '/escola?aluno=' || r.aluno_id || '&aba=notas');
  end loop;
  return v_n;
end $$;

create or replace function private.trimestres_avisos_notas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.notas_publicadas and not old.notas_publicadas then
    perform private.escola_gerar_avisos_notas(new.id);
  end if;
  return null;
end $$;
drop trigger if exists trimestres_avisos_notas on public.trimestres;
create trigger trimestres_avisos_notas after update of notas_publicadas on public.trimestres
  for each row execute function private.trimestres_avisos_notas();

-- Os avisos ficam 13 meses (o ano lectivo e um pouco mais, para a secretaria responder a quem diz que não recebeu).
create or replace function private.escola_limpar_avisos()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  delete from public.escola_avisos where criado < now() - interval '13 months';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- A direcção pode preparar já os avisos de hoje (propinas ou faltas), sem esperar pelo agendador.
create or replace function public.escola_gerar_avisos(p_tipo text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'Africa/Luanda')::date;
begin
  perform private.escola_exigir(array['escola_direccao']);
  if p_tipo = 'propinas' then return private.escola_gerar_avisos_propinas(v_hoje); end if;
  if p_tipo = 'faltas' then return private.escola_gerar_avisos_faltas(v_hoje); end if;
  raise exception 'Tipo de aviso inválido.';
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. O envio: o agendador chama a Edge Function só de dia e só quando há avisos
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.run_escola_avisos(p_agora timestamptz default now())
returns void
language plpgsql
security definer
set search_path = net, extensions
as $$
declare
  v_queue_url text;
  v_token text;
  v_hora int := extract(hour from p_agora at time zone 'Africa/Luanda')::int;
begin
  -- Ninguém recebe uma SMS da escola de noite: o que fica pronto depois das 21 h sai às 7 h.
  if v_hora < 7 or v_hora >= 21 then return; end if;
  if not exists (
    select 1 from public.escola_avisos a where a.enviado_em is null and a.criado > p_agora - interval '3 days'
  ) then
    return;
  end if;
  select decrypted_secret into v_queue_url from vault.decrypted_secrets where name = 'email_queue_url' limit 1;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'email_queue_token' limit 1;
  if v_queue_url is null or v_token is null then
    raise notice 'Avisos da escola: faltam os segredos email_queue_url/email_queue_token no Vault.';
    return;
  end if;
  perform http_post(
    url := regexp_replace(v_queue_url, '(/functions/v1/app).*$', '\1') || '/cron/escola-avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-queue-token', v_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function
  private.escola_kz(numeric), private.escola_nome_curto(text), private.escola_destinatarios(uuid, boolean),
  private.escola_escrever_aviso(text, text, uuid, boolean, text, text, text), private.escola_avisos_no_sino(),
  private.escola_gerar_avisos_propinas(date), private.escola_gerar_avisos_faltas(date), private.escola_gerar_avisos_notas(uuid),
  private.trimestres_avisos_notas(), private.escola_limpar_avisos(), private.run_escola_avisos(timestamptz)
  from public, anon, authenticated;
revoke all on function public.escola_gerar_avisos(text) from public, anon;
grant execute on function public.escola_gerar_avisos(text) to authenticated;

-- Propinas às 8 h e faltas às 17 h 30 de Luanda (UTC+1); o envio, de 5 em 5 minutos quando há o que enviar.
select cron.schedule('escola-avisos-propinas', '7 7 * * *',
  $$select private.escola_gerar_avisos_propinas((now() at time zone 'Africa/Luanda')::date); select private.escola_limpar_avisos()$$);
select cron.schedule('escola-avisos-faltas', '37 16 * * *',
  $$select private.escola_gerar_avisos_faltas((now() at time zone 'Africa/Luanda')::date)$$);
select cron.schedule('escola-avisos', '*/5 * * * *', $$select private.run_escola_avisos()$$);
