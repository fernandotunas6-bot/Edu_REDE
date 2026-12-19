-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- O site público da escola (fase 4, docs/GESTAO-ESCOLAR.md §9): a oferta formativa e as pré-inscrições.
--
-- - A oferta formativa: as classes que a escola tem (classes.na_oferta), os cursos activos, as disciplinas de cada
--   classe e curso (o plano curricular, que o `anon` não lê directamente) e, se a direcção quiser, os preços do ano.
--   Tudo numa só leitura pública, `escola_oferta_publica()`.
-- - As pré-inscrições: o encarregado preenche no site (/pre-inscricao), sem conta. Entram só pela Edge Function
--   (`escola_pre_inscrever`, service role), que trata do limite por IP, do isco para robôs e do Turnstile. A secretaria
--   é avisada (staff_notifications «escola_pre_inscricao») e trata-as no painel: contacta, aceita ou recusa e, no fim,
--   passa a pré-inscrição a aluno (`escola_pre_inscricao_converter`), com o encarregado. A matrícula faz-se depois,
--   como sempre, na ficha do aluno (é aí que se escolhe a turma e nascem as propinas).
-- - Com um KanGest a mandar na escola, os alunos nascem no KanGest (é lá que se facturam as propinas): o site não
--   converte, e a secretaria regista o aluno no KanGest com os dados da pré-inscrição e marca-a como aceite.
--
-- Reverter: drop das funções escola_oferta_publica, escola_pre_inscrever, escola_pre_inscricao_tratar,
-- escola_pre_inscricao_converter, private.escola_avisar e da tabela escola_pre_inscricoes; drop das colunas
-- pre_inscricoes_* e oferta_mostrar_precos de escola_configuracoes e na_oferta de classes; tirar 'escola_pre_inscricao'
-- da regra dos avisos da equipa.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. As definições e as classes que a escola tem
-- ---------------------------------------------------------------------------------------------------------------
alter table public.escola_configuracoes
  add column if not exists pre_inscricoes_abertas boolean not null default false,
  add column if not exists pre_inscricoes_ano_id uuid references public.anos_lectivos (id) on delete set null,
  add column if not exists pre_inscricoes_texto text not null default '' check (length(pre_inscricoes_texto) <= 2000),
  add column if not exists oferta_mostrar_precos boolean not null default false;
comment on column public.escola_configuracoes.pre_inscricoes_abertas is 'O formulário de pré-inscrição do site aceita pedidos.';
comment on column public.escola_configuracoes.pre_inscricoes_ano_id is 'O ano lectivo das pré-inscrições (vazio: o ano activo).';
comment on column public.escola_configuracoes.pre_inscricoes_texto is 'A nota no topo do formulário (datas, documentos a trazer, reuniões).';
comment on column public.escola_configuracoes.oferta_mostrar_precos is 'A oferta formativa do site mostra a propina e as taxas do ano das pré-inscrições.';
create index if not exists escola_configuracoes_pre_inscricoes_ano_idx on public.escola_configuracoes (pre_inscricoes_ano_id);

alter table public.classes add column if not exists na_oferta boolean not null default true;
comment on column public.classes.na_oferta is 'A escola tem esta classe: aparece na oferta formativa e no formulário de pré-inscrição.';

-- ---------------------------------------------------------------------------------------------------------------
-- 2. As pré-inscrições
-- ---------------------------------------------------------------------------------------------------------------
create table public.escola_pre_inscricoes (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  ano_lectivo_id uuid references public.anos_lectivos (id) on delete set null,
  classe_id uuid not null references public.classes (id) on delete restrict,
  curso_id uuid references public.cursos (id) on delete set null,
  escola_id text references public.physical_stores (id) on delete set null,
  tipo text not null default 'novo' check (tipo in ('novo', 'transferencia')),
  aluno_nome text not null check (length(btrim(aluno_nome)) between 3 and 120),
  data_nascimento date check (data_nascimento > '1900-01-01'),
  sexo text check (sexo in ('M', 'F')),
  escola_anterior text not null default '' check (length(escola_anterior) <= 160),
  necessidades_especiais text not null default '' check (length(necessidades_especiais) <= 1000),
  encarregado_nome text not null check (length(btrim(encarregado_nome)) between 3 and 120),
  encarregado_telefone text not null check (encarregado_telefone ~ '^\+244 [0-9]{3} [0-9]{3} [0-9]{3}$'),
  encarregado_email text not null default '' check (encarregado_email = '' or encarregado_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  parentesco text not null default 'encarregado'
    check (parentesco in ('pai', 'mae', 'tutor', 'avo', 'tio', 'irmao', 'encarregado', 'outro')),
  observacoes text not null default '' check (length(observacoes) <= 1000),
  consentimento_em timestamptz not null,
  estado text not null default 'pendente'
    check (estado in ('pendente', 'contactada', 'aceite', 'recusada', 'desistiu', 'convertida')),
  nota_interna text not null default '' check (length(nota_interna) <= 1000),
  aluno_id uuid references public.alunos (id) on delete set null,
  tratado_por uuid references public.profiles (id) on delete set null,
  tratado_em timestamptz,
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);
comment on table public.escola_pre_inscricoes is
  'Os pedidos de pré-inscrição do site (PI-ANO-00001). Entram por escola_pre_inscrever; a secretaria trata-os no painel.';
create index escola_pre_inscricoes_estado_idx on public.escola_pre_inscricoes (estado, created desc);
create index escola_pre_inscricoes_telefone_idx on public.escola_pre_inscricoes (encarregado_telefone);
create index escola_pre_inscricoes_ano_idx on public.escola_pre_inscricoes (ano_lectivo_id);
create index escola_pre_inscricoes_classe_idx on public.escola_pre_inscricoes (classe_id);
create index escola_pre_inscricoes_curso_idx on public.escola_pre_inscricoes (curso_id);
create index escola_pre_inscricoes_escola_idx on public.escola_pre_inscricoes (escola_id);
create index escola_pre_inscricoes_aluno_idx on public.escola_pre_inscricoes (aluno_id);
create index escola_pre_inscricoes_tratado_por_idx on public.escola_pre_inscricoes (tratado_por);

-- Dados de menores: só a secretaria e a direcção (e o administrador) lêem. Escreve-se pelas funções; a direcção
-- pode apagar as que não foram para a frente.
revoke all on table public.escola_pre_inscricoes from public, anon, authenticated;
grant select, delete on public.escola_pre_inscricoes to authenticated;
alter table public.escola_pre_inscricoes enable row level security;
create policy escola_pre_inscricoes_ler on public.escola_pre_inscricoes for select to authenticated
  using ((select private.escola_tem(array['escola_secretaria', 'escola_direccao'])));
create policy escola_pre_inscricoes_apagar on public.escola_pre_inscricoes for delete to authenticated
  using ((select private.escola_tem(array['escola_direccao'])) and estado in ('recusada', 'desistiu'));

-- ---------------------------------------------------------------------------------------------------------------
-- 3. O aviso à secretaria
-- ---------------------------------------------------------------------------------------------------------------
select private.check_list_add('public.staff_notifications', 'staff_notifications_kind_check', 'kind', array['escola_pre_inscricao']);

-- Um aviso a cada pessoa da equipa com uma das permissões (o administrador recebe sempre).
create or replace function private.escola_avisar(p_permissoes text[], p_kind text, p_title text, p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.staff_notifications (staff_id, kind, title, body)
  select p.id, p_kind, left(p_title, 120), left(coalesce(nullif(btrim(p_body), ''), '—'), 500)
  from public.profiles p
  where p.role = 'admin'
     or (p.role = 'manager' and exists (select 1 from unnest(p_permissoes) k where (p.permissions -> k) = 'true'::jsonb));
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function private.escola_avisar(text[], text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. O ano das pré-inscrições e a oferta formativa (pública)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_ano_das_pre_inscricoes()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.pre_inscricoes_ano_id from public.escola_configuracoes c where c.id),
    (select a.id from public.anos_lectivos a where a.activo)
  );
$$;
revoke all on function private.escola_ano_das_pre_inscricoes() from public, anon, authenticated;

create or replace function public.escola_oferta_publica()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select c.nome_da_escola, c.pre_inscricoes_abertas, c.pre_inscricoes_texto, c.oferta_mostrar_precos,
           private.escola_ano_das_pre_inscricoes() as ano_id
    from public.escola_configuracoes c where c.id
  ),
  ano as (select a.id, a.nome, a.inicio, a.fim from public.anos_lectivos a join cfg on a.id = cfg.ano_id),
  oferta as (select c.* from public.classes c where c.na_oferta)
  select jsonb_build_object(
    'escola', (select nome_da_escola from cfg),
    'pre_inscricoes', jsonb_build_object(
      'abertas', coalesce((select pre_inscricoes_abertas from cfg), false),
      'texto', coalesce((select pre_inscricoes_texto from cfg), ''),
      'ano', (select to_jsonb(ano) from ano)
    ),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.nome, 'ordem', c.ordem, 'ciclo', c.ciclo, 'nota_maxima', c.nota_maxima,
        'plano', coalesce((
          select jsonb_agg(jsonb_build_object(
            'curso_id', p.curso_id, 'disciplina', d.nome, 'sigla', d.sigla, 'carga_semanal', p.carga_semanal,
            'com_exame', p.com_exame
          ) order by p.ordem, d.nome)
          from public.plano_curricular p
          join public.disciplinas d on d.id = p.disciplina_id and d.activa
          left join public.cursos cu on cu.id = p.curso_id
          where p.classe_id = c.id and (p.curso_id is null or cu.activo)
        ), '[]'::jsonb)
      ) order by c.ordem)
      from oferta c
    ), '[]'::jsonb),
    'cursos', coalesce((
      select jsonb_agg(jsonb_build_object('id', cu.id, 'nome', cu.nome, 'sigla', cu.sigla) order by cu.nome)
      from public.cursos cu where cu.activo
    ), '[]'::jsonb),
    'campus', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.name, 'provincia', s.province) order by s.sort_order, s.name)
      from public.physical_stores s where s.active
    ), '[]'::jsonb),
    'precos', case when coalesce((select oferta_mostrar_precos from cfg), false) then coalesce((
      select jsonb_agg(jsonb_build_object(
        'classe_id', pr.classe_id, 'propina', pr.propina, 'taxa_matricula', pr.taxa_matricula,
        'taxa_confirmacao', pr.taxa_confirmacao))
      from public.precos pr join ano on ano.id = pr.ano_lectivo_id join oferta c on c.id = pr.classe_id
    ), '[]'::jsonb) else '[]'::jsonb end
  );
$$;
revoke all on function public.escola_oferta_publica() from public;
grant execute on function public.escola_oferta_publica() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Pré-inscrever (só pela Edge Function)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_pre_inscrever(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.escola_configuracoes;
  v_classe public.classes;
  v_curso uuid := nullif(p ->> 'curso_id', '')::uuid;
  v_escola text := nullif(btrim(coalesce(p ->> 'escola_id', '')), '');
  v_tel text := private.escola_telefone(p ->> 'encarregado_telefone');
  v_email text := lower(btrim(coalesce(p ->> 'encarregado_email', '')));
  v_nome text := regexp_replace(btrim(coalesce(p ->> 'aluno_nome', '')), '\s+', ' ', 'g');
  v_enc text := regexp_replace(btrim(coalesce(p ->> 'encarregado_nome', '')), '\s+', ' ', 'g');
  v_nasc date;
  v_sexo text := upper(nullif(btrim(coalesce(p ->> 'sexo', '')), ''));
  v_tipo text := coalesce(nullif(p ->> 'tipo', ''), 'novo');
  v_par text := coalesce(nullif(p ->> 'parentesco', ''), 'encarregado');
  v_ano uuid;
  v_id uuid;
  v_numero text;
  v_ano_txt text := to_char(current_date, 'YYYY');
begin
  if auth.role() <> 'service_role' then
    raise exception 'A pré-inscrição entra pelo formulário do site.' using errcode = '42501';
  end if;
  select * into v_cfg from public.escola_configuracoes where id;
  if not coalesce(v_cfg.pre_inscricoes_abertas, false) then
    raise exception 'As pré-inscrições estão fechadas de momento.';
  end if;
  if length(v_nome) < 3 then raise exception 'Indique o nome completo do aluno.'; end if;
  if length(v_enc) < 3 then raise exception 'Indique o nome do encarregado de educação.'; end if;
  if v_tel = '' then raise exception 'Telefone do encarregado inválido: 9 algarismos, a começar por 9.'; end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Email do encarregado inválido.'; end if;
  begin
    v_nasc := nullif(p ->> 'data_nascimento', '')::date;
  exception when others then
    raise exception 'Data de nascimento inválida.';
  end;
  if v_nasc is null then raise exception 'Indique a data de nascimento do aluno.'; end if;
  if v_nasc > current_date - 730 or v_nasc < current_date - 36500 then
    raise exception 'Data de nascimento inválida.';
  end if;
  if v_sexo is not null and v_sexo not in ('M', 'F') then v_sexo := null; end if;
  if v_tipo not in ('novo', 'transferencia') then v_tipo := 'novo'; end if;
  if v_par not in ('pai', 'mae', 'tutor', 'avo', 'tio', 'irmao', 'encarregado', 'outro') then v_par := 'encarregado'; end if;
  if v_tipo = 'transferencia' and length(btrim(coalesce(p ->> 'escola_anterior', ''))) < 3 then
    raise exception 'Indique a escola e a classe anteriores.';
  end if;

  select * into v_classe from public.classes where id = nullif(p ->> 'classe_id', '')::uuid and na_oferta;
  if v_classe.id is null then raise exception 'Escolha a classe pretendida.'; end if;
  -- No II ciclo escolhe-se o curso (quando a escola tem cursos); nas outras classes não há curso.
  if v_classe.ciclo = 'ii_ciclo' and exists (select 1 from public.cursos where activo) then
    if v_curso is null or not exists (select 1 from public.cursos where id = v_curso and activo) then
      raise exception 'Escolha o curso pretendido.';
    end if;
  else
    v_curso := null;
  end if;
  if v_escola is not null and not exists (select 1 from public.physical_stores where id = v_escola and active) then
    v_escola := null;
  end if;
  if coalesce((p ->> 'consentimento')::boolean, false) is not true then
    raise exception 'É preciso aceitar o tratamento dos dados.';
  end if;

  v_ano := private.escola_ano_das_pre_inscricoes();
  -- O mesmo aluno, com o mesmo telefone, no mesmo ano: uma só pré-inscrição em aberto.
  if exists (
    select 1 from public.escola_pre_inscricoes e
    where e.encarregado_telefone = v_tel and private.escola_chave(e.aluno_nome) = private.escola_chave(v_nome)
      and e.ano_lectivo_id is not distinct from v_ano and e.estado in ('pendente', 'contactada', 'aceite')
  ) then
    raise exception 'Já existe uma pré-inscrição deste aluno com este telefone. A secretaria vai contactá-lo.' using errcode = '23505';
  end if;
  -- Irmãos sim; um telefone com muitos pedidos em aberto, não.
  if (select count(*) from public.escola_pre_inscricoes e
      where e.encarregado_telefone = v_tel and e.estado in ('pendente', 'contactada')) >= 6 then
    raise exception 'Há muitas pré-inscrições em aberto com este telefone. Fale com a secretaria da escola.';
  end if;

  v_numero := 'PI-' || v_ano_txt || '-' || lpad(private.escola_proximo('pre-inscricao-' || v_ano_txt)::text, 5, '0');
  insert into public.escola_pre_inscricoes (
    numero, ano_lectivo_id, classe_id, curso_id, escola_id, tipo, aluno_nome, data_nascimento, sexo, escola_anterior,
    necessidades_especiais, encarregado_nome, encarregado_telefone, encarregado_email, parentesco, observacoes,
    consentimento_em
  ) values (
    v_numero, v_ano, v_classe.id, v_curso, v_escola, v_tipo, left(v_nome, 120), v_nasc, v_sexo,
    left(btrim(coalesce(p ->> 'escola_anterior', '')), 160), left(btrim(coalesce(p ->> 'necessidades_especiais', '')), 1000),
    left(v_enc, 120), v_tel, left(v_email, 160), v_par, left(btrim(coalesce(p ->> 'observacoes', '')), 1000), now()
  ) returning id into v_id;

  -- um aviso que falhe não perde a pré-inscrição: fica na lista do painel
  begin
    perform private.escola_avisar(array['escola_secretaria', 'escola_direccao'], 'escola_pre_inscricao',
      'Nova pré-inscrição: ' || v_classe.nome,
      v_numero || ' · ' || v_nome || ' · encarregado ' || v_enc || ' (' || v_tel || ')');
  exception when others then
    raise warning 'Pré-inscrição %: o aviso à secretaria falhou (%).', v_numero, sqlerrm;
  end;
  return jsonb_build_object('id', v_id, 'numero', v_numero);
end $$;
revoke all on function public.escola_pre_inscrever(jsonb) from public, anon, authenticated;
grant execute on function public.escola_pre_inscrever(jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Tratar no painel
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_pre_inscricao_tratar(p_id uuid, p_estado text, p_nota text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actual text;
begin
  perform private.escola_exigir(array['escola_secretaria', 'escola_direccao']);
  if p_estado not in ('pendente', 'contactada', 'aceite', 'recusada', 'desistiu') then
    raise exception 'Estado de pré-inscrição desconhecido.';
  end if;
  select estado into v_actual from public.escola_pre_inscricoes where id = p_id for update;
  if v_actual is null then raise exception 'Pré-inscrição não encontrada.'; end if;
  if v_actual = 'convertida' then raise exception 'Esta pré-inscrição já passou a aluno.'; end if;
  update public.escola_pre_inscricoes
     set estado = p_estado,
         nota_interna = case when p_nota is null then nota_interna else left(btrim(p_nota), 1000) end,
         tratado_por = auth.uid(), tratado_em = now(), updated = now()
   where id = p_id;
end $$;
revoke all on function public.escola_pre_inscricao_tratar(uuid, text, text) from public, anon;
grant execute on function public.escola_pre_inscricao_tratar(uuid, text, text) to authenticated;

-- Passa a pré-inscrição a aluno, com o encarregado (o mesmo telefone é o mesmo encarregado: os irmãos partilham-no).
create or replace function public.escola_pre_inscricao_converter(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.escola_pre_inscricoes;
  v_aluno uuid;
  v_enc uuid;
begin
  perform private.escola_exigir(array['escola_secretaria']);
  select * into v from public.escola_pre_inscricoes where id = p_id for update;
  if v.id is null then raise exception 'Pré-inscrição não encontrada.'; end if;
  if v.estado = 'convertida' then raise exception 'Esta pré-inscrição já passou a aluno.'; end if;
  if v.estado in ('recusada', 'desistiu') then raise exception 'Esta pré-inscrição foi recusada ou desistiu: reabra-a primeiro.'; end if;
  if exists (select 1 from public.kangest_postos k where k.manda_escola) then
    raise exception 'A escola trabalha com o KanGest: registe o aluno no KanGest com os dados desta pré-inscrição e marque-a como aceite (o aluno chega ao site na sincronização).';
  end if;

  insert into public.alunos (escola_id, nome, data_nascimento, sexo, necessidades_especiais, observacoes)
  values (
    v.escola_id, v.aluno_nome, v.data_nascimento, v.sexo, v.necessidades_especiais,
    left(concat_ws(E'\n', 'Pré-inscrição ' || v.numero || '.',
                   nullif('Escola anterior: ' || nullif(v.escola_anterior, ''), ''),
                   nullif(v.observacoes, '')), 2000)
  ) returning id into v_aluno;

  select e.id into v_enc from public.encarregados e where e.telefone = v.encarregado_telefone order by e.created limit 1;
  if v_enc is null then
    insert into public.encarregados (nome, telefone, email)
    values (v.encarregado_nome, v.encarregado_telefone, v.encarregado_email) returning id into v_enc;
  end if;
  insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal)
  values (v_aluno, v_enc, v.parentesco, true);

  update public.escola_pre_inscricoes
     set estado = 'convertida', aluno_id = v_aluno, tratado_por = auth.uid(), tratado_em = now(), updated = now()
   where id = p_id;
  perform private.audit_write('alunos', v_aluno::text, 'insert', 'Aluno criado da pré-inscrição ' || v.numero,
    jsonb_build_object('pre_inscricao', v.numero, 'encarregado', v_enc), false);
  return v_aluno;
end $$;
revoke all on function public.escola_pre_inscricao_converter(uuid) from public, anon;
grant execute on function public.escola_pre_inscricao_converter(uuid) to authenticated;
