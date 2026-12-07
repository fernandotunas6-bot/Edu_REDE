-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- O KanGest da escola liga-se ao site (docs/GESTAO-ESCOLAR.md §8). O KanGest é a secretaria e a tesouraria: as facturas
-- das propinas são documentos fiscais e só ele as emite e recebe. O site é o portal (alunos, encarregados, professores)
-- e a parte pedagógica (notas, faltas, horários).
--
-- Na volta de sincronização (POST /kangest/sinc, sinc/escola.rs) o KanGest que manda na escola manda, em ordem:
--   anos lectivos → turmas → alunos (com o encarregado) → matrículas → cobranças (as facturas das propinas,
--   dos emolumentos e das multas, com o que já está pago).
-- Cada registo fica no site com a chave do KanGest (kangest_posto, kangest_id). O que vem de lá não se muda nem se
-- cobra no site (escola_kangest_protege; pagamento_cobrancas): muda-se e recebe-se no KanGest, e a mudança chega na
-- volta seguinte. Assim não há recibos a dobrar nem duas versões do mesmo aluno.
--
-- Só um posto manda na escola (kangest_postos.manda_escola), como no catálogo.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. O posto que manda na escola
-- ---------------------------------------------------------------------------------------------------------------
alter table public.kangest_postos
  add column if not exists manda_escola boolean not null default false;
create unique index if not exists kangest_postos_uma_escola_idx on public.kangest_postos ((true)) where manda_escola;
comment on column public.kangest_postos.manda_escola is
  'Os anos lectivos, as turmas, os alunos, as matrículas e as propinas vêm deste KanGest (kangest_escola_do_posto). Só um posto.';

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A chave do KanGest em cada registo
-- ---------------------------------------------------------------------------------------------------------------
alter table public.anos_lectivos
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint;
alter table public.turmas
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint;
alter table public.alunos
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint;
alter table public.encarregados
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint;
alter table public.matriculas
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint;
alter table public.cobrancas
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint,
  add column if not exists kangest_numero text not null default '' check (length(kangest_numero) <= 60);

create unique index if not exists anos_lectivos_kangest_idx on public.anos_lectivos (kangest_posto, kangest_id) where kangest_id is not null;
create unique index if not exists turmas_kangest_idx on public.turmas (kangest_posto, kangest_id) where kangest_id is not null;
create unique index if not exists alunos_kangest_idx on public.alunos (kangest_posto, kangest_id) where kangest_id is not null;
create unique index if not exists encarregados_kangest_idx on public.encarregados (kangest_posto, kangest_id) where kangest_id is not null;
create unique index if not exists matriculas_kangest_idx on public.matriculas (kangest_posto, kangest_id) where kangest_id is not null;
create unique index if not exists cobrancas_kangest_idx on public.cobrancas (kangest_posto, kangest_id) where kangest_id is not null;

comment on column public.cobrancas.kangest_numero is 'O número da factura no KanGest (ex.: FT A/123): é lá que se paga.';

-- ---------------------------------------------------------------------------------------------------------------
-- 3. O que vem do KanGest não se muda no site
-- ---------------------------------------------------------------------------------------------------------------
-- Só enquanto o posto de onde veio manda na escola: se a escola desligar o KanGest (painel → KanGest → Postos), o site
-- volta a mandar no que já chegou. As colunas protegidas vão nos argumentos do gatilho. A sincronização liga
-- `edu.kangest` na transacção (só a função abaixo o faz). Uma matrícula pode passar de activa a concluída no site: é o
-- fecho do ano, que é pedagógico.
create or replace function private.escola_kangest_manda(p_posto uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_posto is not null and exists (select 1 from public.kangest_postos k where k.id = p_posto and k.manda_escola);
$$;
revoke all on function private.escola_kangest_manda(uuid) from public, anon;
-- os gatilhos correm com o papel de quem muda (a secretaria, a tesouraria)
grant execute on function private.escola_kangest_manda(uuid) to authenticated, service_role;

create or replace function private.escola_kangest_protege()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  k text;
  v_antes jsonb;
  v_depois jsonb;
begin
  if old.kangest_id is null or coalesce(current_setting('edu.kangest', true), '') = 'on'
     or not private.escola_kangest_manda(old.kangest_posto) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Este registo vem do KanGest da escola: apaga-se lá.';
  end if;
  v_antes := to_jsonb(old);
  v_depois := to_jsonb(new);
  foreach k in array tg_argv loop
    if v_depois -> k is distinct from v_antes -> k then
      if k = 'estado' and v_antes ->> k = 'activa' and v_depois ->> k = 'concluida' then
        continue;
      end if;
      raise exception 'Este registo vem do KanGest da escola (%): muda-se lá, e chega ao site na sincronização seguinte.', k;
    end if;
  end loop;
  return new;
end $$;

create trigger anos_lectivos_kangest before update or delete on public.anos_lectivos
  for each row execute function private.escola_kangest_protege('nome', 'inicio', 'fim');
create trigger turmas_kangest before update or delete on public.turmas
  for each row execute function private.escola_kangest_protege('ano_lectivo_id', 'classe_id', 'nome', 'turno', 'sala', 'capacidade');
create trigger alunos_kangest before update or delete on public.alunos
  for each row execute function private.escola_kangest_protege(
    'numero_processo', 'nome', 'data_nascimento', 'sexo', 'documento', 'naturalidade', 'provincia', 'morada', 'telefone',
    'email', 'necessidades_especiais', 'observacoes', 'estado');
create trigger encarregados_kangest before update or delete on public.encarregados
  for each row execute function private.escola_kangest_protege('nome', 'telefone', 'email');
create trigger matriculas_kangest before update or delete on public.matriculas
  for each row execute function private.escola_kangest_protege('aluno_id', 'ano_lectivo_id', 'turma_id', 'desconto_percentagem', 'data', 'estado');
create trigger cobrancas_kangest before update or delete on public.cobrancas
  for each row execute function private.escola_kangest_protege(
    'aluno_id', 'matricula_id', 'tipo', 'mes', 'descricao', 'valor', 'valor_pago', 'vencimento', 'estado');

-- Um aluno do KanGest matricula-se no KanGest (é lá que nasce a propina), e uma factura do KanGest paga-se lá.
create or replace function private.escola_kangest_matricula_nova()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kangest_id is null and coalesce(current_setting('edu.kangest', true), '') <> 'on'
     and exists (select 1 from public.alunos a
                 where a.id = new.aluno_id and a.kangest_id is not null and private.escola_kangest_manda(a.kangest_posto)) then
    raise exception 'Este aluno vem do KanGest da escola: matricula-se lá (é lá que nascem as propinas).';
  end if;
  return new;
end $$;
create trigger matriculas_kangest_nova before insert on public.matriculas
  for each row execute function private.escola_kangest_matricula_nova();

-- E as facturas de um aluno do KanGest lançam-se lá (o site não lhe junta cobranças suas).
create or replace function private.escola_kangest_cobranca_nova()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kangest_id is null and coalesce(current_setting('edu.kangest', true), '') <> 'on'
     and exists (select 1 from public.alunos a
                 where a.id = new.aluno_id and a.kangest_id is not null and private.escola_kangest_manda(a.kangest_posto)) then
    raise exception 'Este aluno vem do KanGest da escola: as facturas lançam-se lá.';
  end if;
  return new;
end $$;
create trigger cobrancas_kangest_nova before insert on public.cobrancas
  for each row execute function private.escola_kangest_cobranca_nova();

-- Para os ecrãs da secretaria e da tesouraria: há um KanGest a mandar na escola? (O que vem dele fica só de leitura.)
create or replace function public.escola_kangest_activo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.kangest_postos k where k.manda_escola);
$$;
revoke all on function public.escola_kangest_activo() from public, anon;
grant execute on function public.escola_kangest_activo() to authenticated, service_role;

create or replace function private.escola_kangest_pagamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_numero text;
begin
  select c.kangest_numero into v_numero from public.cobrancas c
  where c.id = new.cobranca_id and c.kangest_id is not null and private.escola_kangest_manda(c.kangest_posto);
  if found then
    raise exception 'Esta cobrança é uma factura do KanGest da escola (%): recebe-se lá, com o recibo fiscal.', nullif(v_numero, '');
  end if;
  return new;
end $$;
create trigger pagamento_cobrancas_kangest before insert on public.pagamento_cobrancas
  for each row execute function private.escola_kangest_pagamento();

-- As multas das propinas do KanGest são do KanGest (escola_multas): o site não lhes junta as suas, enquanto ele manda.
create or replace function private.escola_aplicar_multas(p_data date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.escola_configuracoes%rowtype;
  v_n int;
begin
  select * into v_cfg from public.escola_configuracoes where id;
  if v_cfg.multa_percentagem <= 0 then return 0; end if;
  insert into public.cobrancas (aluno_id, matricula_id, tipo, descricao, valor, vencimento, multa_de)
  select c.aluno_id, c.matricula_id, 'multa', left('Multa por atraso: ' || c.descricao, 200),
         round(c.valor * v_cfg.multa_percentagem / 100, 2), p_data, c.id
  from public.cobrancas c
  where c.tipo = 'propina' and c.estado in ('por_pagar', 'parcial')
    and (c.kangest_id is null or not private.escola_kangest_manda(c.kangest_posto))
    and c.vencimento + v_cfg.multa_tolerancia_dias < p_data
    and round(c.valor * v_cfg.multa_percentagem / 100, 2) > 0
    and not exists (select 1 from public.cobrancas m where m.multa_de = c.id)
  on conflict (multa_de) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function private.escola_aplicar_multas(date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Ajudas: telefone, classe e texto
-- ---------------------------------------------------------------------------------------------------------------
-- Um telefone de Angola no formato do site (+244 9xx xxx xxx), ou '' quando não se percebe.
create or replace function private.escola_telefone(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  with d as (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as n),
       l as (select case when n like '00244%' then substr(n, 6) when length(n) = 12 and n like '244%' then substr(n, 4) else n end as n from d)
  select case when n ~ '^9[0-9]{8}$' then '+244 ' || substr(n, 1, 3) || ' ' || substr(n, 4, 3) || ' ' || substr(n, 7, 3) else '' end from l
$$;

-- Um nome para comparar: minúsculas, sem acentos e só letras e algarismos («7.ª Classe» → «7aclasse»).
create or replace function private.escola_chave(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñª º', 'aaaaaeeeeiiiiooooouuuucna o'),
    '[^a-z0-9]', '', 'g')
$$;

-- A classe do site para o texto da classe no KanGest: pelo nome; senão, pelo número à frente (a 7.ª é a de ordem 7).
create or replace function private.escola_classe_do_texto(p text)
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v uuid;
  v_n int;
begin
  select c.id into v from public.classes c where private.escola_chave(c.nome) = private.escola_chave(p) limit 1;
  if v is not null then return v; end if;
  v_n := nullif(substring(btrim(coalesce(p, '')) from '^([0-9]{1,2})'), '')::int;
  if v_n is null then return null; end if;
  select c.id into v from public.classes c where c.ordem = v_n;
  return v;
end $$;

revoke all on function private.escola_telefone(text), private.escola_chave(text), private.escola_classe_do_texto(text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. A recepção: kangest_escola_do_posto
-- ---------------------------------------------------------------------------------------------------------------
-- p_itens: a lista da volta, em ordem (anos, turmas, alunos, matrículas, cobranças), cada um com `tipo` e `id` (o id
-- no KanGest). Devolve, para cada um, {tipo, id, estado, erro}:
--   feita     — está no site;
--   espera    — falta um registo de que depende (o ano, a turma, o aluno…): o KanGest volta a mandá-lo daqui a pouco;
--   recusada  — os dados não servem (o KanGest só volta a tentar quando o registo mudar, ou no dia seguinte);
--   erro      — outra falha (o KanGest tenta outra vez, cada vez mais tarde).
-- Cada registo vai no seu bloco: um que falhe não desfaz os outros.
create or replace function public.kangest_escola_do_posto(p_posto uuid, p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  i jsonb;
  v_out jsonb := '[]'::jsonb;
  v_tipo text;
  v_kid bigint;
  v_estado text;
  v_erro text;
  v_id uuid;
  v_ano uuid;
  v_turma uuid;
  v_aluno uuid;
  v_matricula uuid;
  v_classe uuid;
  v_enc uuid;
  v_nome text;
  v_processo text;
  v_inicio date;
  v_fim date;
  v_tel text;
  v_email text;
  v_total numeric;
  v_pendente numeric;
  v_hoje date := (now() at time zone 'Africa/Luanda')::date;
begin
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.manda_escola and p.estado = 'activo') then
    raise exception 'Este KanGest não manda na escola (painel → Configurações → KanGest → Postos).';
  end if;
  perform set_config('edu.kangest', 'on', true);

  for i in select value from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 200 loop
    v_tipo := i ->> 'tipo';
    v_kid := case when jsonb_typeof(i -> 'id') = 'number' then (i ->> 'id')::bigint end;
    v_estado := 'feita';
    v_erro := null;
    begin
      if v_kid is null or v_kid <= 0 then
        v_estado := 'recusada'; v_erro := 'Sem id.';

      -- ano lectivo: «2026/2027», do mês de início ao fim do mês do fim
      elsif v_tipo = 'ano' then
        v_nome := btrim(coalesce(i ->> 'designacao', ''));
        v_inicio := (i ->> 'inicio')::date;
        v_fim := ((date_trunc('month', (i ->> 'fim')::date) + interval '1 month')::date - 1);
        if v_nome !~ '^[0-9]{4}(/[0-9]{4})?$' then
          v_estado := 'recusada'; v_erro := format('O ano lectivo «%s» não tem o formato 2026/2027.', v_nome);
        elsif v_fim <= v_inicio or v_fim > v_inicio + 550 then
          v_estado := 'recusada'; v_erro := 'As datas do ano lectivo não servem (o fim antes do início, ou mais de 18 meses).';
        else
          select a.id into v_id from public.anos_lectivos a where a.kangest_posto = p_posto and a.kangest_id = v_kid;
          if v_id is null then
            select a.id into v_id from public.anos_lectivos a where a.nome = v_nome and a.kangest_id is null;
          end if;
          if (i ->> 'corrente')::boolean then
            update public.anos_lectivos set activo = false where activo and id is distinct from v_id;
          end if;
          if v_id is null then
            insert into public.anos_lectivos (nome, inicio, fim, activo, kangest_posto, kangest_id)
            values (v_nome, v_inicio, v_fim, coalesce((i ->> 'corrente')::boolean, false), p_posto, v_kid);
          else
            update public.anos_lectivos set nome = v_nome, inicio = v_inicio, fim = v_fim,
              activo = coalesce((i ->> 'corrente')::boolean, activo), kangest_posto = p_posto, kangest_id = v_kid
            where id = v_id;
          end if;
        end if;

      -- turma: a classe pelo nome (ou pelo número), a letra, o turno, a sala e a capacidade
      elsif v_tipo = 'turma' then
        select a.id into v_ano from public.anos_lectivos a where a.kangest_posto = p_posto and a.kangest_id = (i ->> 'ano_id')::bigint;
        v_classe := private.escola_classe_do_texto(i ->> 'classe');
        v_nome := left(btrim(coalesce(i ->> 'turma', '')), 40);
        if v_ano is null then
          v_estado := 'espera'; v_erro := 'O ano lectivo ainda não chegou ao site.';
        elsif v_classe is null then
          v_estado := 'recusada';
          v_erro := format('A classe «%s» não existe no site: crie-a no painel (Escola → Plano → Classes) com o mesmo nome.', i ->> 'classe');
        elsif v_nome = '' then
          v_estado := 'recusada'; v_erro := 'A turma não tem nome.';
        else
          select t.id into v_id from public.turmas t where t.kangest_posto = p_posto and t.kangest_id = v_kid;
          if v_id is null then
            select t.id into v_id from public.turmas t
            where t.ano_lectivo_id = v_ano and t.classe_id = v_classe and t.nome = v_nome and t.kangest_id is null limit 1;
          end if;
          if v_id is null then
            insert into public.turmas (ano_lectivo_id, classe_id, nome, turno, sala, capacidade, kangest_posto, kangest_id)
            values (v_ano, v_classe, v_nome,
              case private.escola_chave(i ->> 'turno') when 'tarde' then 'tarde' when 'noite' then 'noite' else 'manha' end,
              left(coalesce(i ->> 'sala', ''), 40),
              case when coalesce((i ->> 'capacidade')::int, 0) between 1 and 120 then (i ->> 'capacidade')::int else 40 end,
              p_posto, v_kid);
          else
            update public.turmas set ano_lectivo_id = v_ano, classe_id = v_classe, nome = v_nome,
              turno = case private.escola_chave(i ->> 'turno') when 'tarde' then 'tarde' when 'noite' then 'noite' else 'manha' end,
              sala = left(coalesce(i ->> 'sala', ''), 40),
              capacidade = case when coalesce((i ->> 'capacidade')::int, 0) between 1 and 120 then (i ->> 'capacidade')::int else 40 end,
              kangest_posto = p_posto, kangest_id = v_kid
            where id = v_id;
          end if;
        end if;

      -- aluno, e o encarregado (o cliente das facturas) quando tem um telefone que se perceba
      elsif v_tipo = 'aluno' then
        v_processo := regexp_replace(btrim(coalesce(i ->> 'processo', '')), '\s+', '', 'g');
        v_nome := btrim(coalesce(i ->> 'nome', ''));
        v_email := lower(btrim(coalesce(i ->> 'email', '')));
        if v_processo !~ '^[0-9A-Za-z/-]{1,20}$' then
          v_estado := 'recusada'; v_erro := format('O n.º de processo «%s» só pode ter letras, algarismos, / e - (até 20).', i ->> 'processo');
        elsif length(v_nome) not between 3 and 120 then
          v_estado := 'recusada'; v_erro := 'O nome do aluno tem de ter entre 3 e 120 letras.';
        else
          select a.id into v_id from public.alunos a where a.kangest_posto = p_posto and a.kangest_id = v_kid;
          if v_id is null then
            select a.id into v_id from public.alunos a where a.numero_processo = v_processo;
            if v_id is not null and exists (select 1 from public.alunos a where a.id = v_id and a.kangest_id is not null) then
              v_estado := 'recusada'; v_erro := format('O n.º de processo %s já é de outro aluno do KanGest.', v_processo);
            end if;
          end if;
          if v_estado = 'feita' then
            if v_id is null then
              insert into public.alunos (numero_processo, nome, kangest_posto, kangest_id) values (v_processo, v_nome, p_posto, v_kid)
              returning id into v_id;
            end if;
            update public.alunos set
              numero_processo = v_processo, nome = v_nome,
              sexo = case when i ->> 'sexo' in ('M', 'F') then i ->> 'sexo' end,
              data_nascimento = case when (i ->> 'data_nascimento') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                and (i ->> 'data_nascimento')::date > '1900-01-01' then (i ->> 'data_nascimento')::date end,
              documento = left(coalesce(i ->> 'documento', ''), 30),
              naturalidade = left(coalesce(i ->> 'naturalidade', ''), 80),
              provincia = left(coalesce(i ->> 'provincia', ''), 60),
              morada = left(coalesce(i ->> 'morada', ''), 300),
              telefone = private.escola_telefone(i ->> 'telefone'),
              email = case when v_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email else '' end,
              necessidades_especiais = left(coalesce(i ->> 'necessidades', ''), 1000),
              observacoes = left(coalesce(i ->> 'observacoes', ''), 2000),
              estado = case i ->> 'estado' when 'TRANSFERIDO' then 'transferido' when 'DESISTENTE' then 'desistente'
                when 'CONCLUIU' then 'concluido' else 'activo' end,
              kangest_posto = p_posto, kangest_id = v_kid
            where id = v_id;
            -- o encarregado
            if jsonb_typeof(i -> 'encarregado') = 'object' and (i #>> '{encarregado,id}') ~ '^[0-9]+$' then
              v_tel := private.escola_telefone(i #>> '{encarregado,telefone}');
              v_nome := btrim(coalesce(i #>> '{encarregado,nome}', ''));
              if v_tel = '' or length(v_nome) not between 3 and 120 then
                v_erro := 'O encarregado ficou de fora: sem nome ou sem um telefone de Angola que se perceba.';
              else
                v_email := lower(btrim(coalesce(i #>> '{encarregado,email}', '')));
                select e.id into v_enc from public.encarregados e
                where e.kangest_posto = p_posto and e.kangest_id = (i #>> '{encarregado,id}')::bigint;
                if v_enc is null then
                  insert into public.encarregados (nome, telefone, email, kangest_posto, kangest_id)
                  values (v_nome, v_tel, case when v_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email else '' end,
                    p_posto, (i #>> '{encarregado,id}')::bigint)
                  returning id into v_enc;
                else
                  update public.encarregados set nome = v_nome, telefone = v_tel,
                    email = case when v_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email else '' end
                  where id = v_enc;
                end if;
                -- o encarregado do KanGest é o principal; os outros ligados no site ficam
                update public.aluno_encarregados set principal = false where aluno_id = v_id and encarregado_id <> v_enc and principal;
                insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal)
                values (v_id, v_enc,
                  case private.escola_chave(i #>> '{encarregado,parentesco}')
                    when 'pai' then 'pai' when 'mae' then 'mae' when 'tutor' then 'tutor' when 'avo' then 'avo'
                    when 'tio' then 'tio' when 'tia' then 'tio' when 'irmao' then 'irmao' when 'irma' then 'irmao'
                    else 'encarregado' end,
                  true)
                on conflict (aluno_id, encarregado_id) do update set parentesco = excluded.parentesco, principal = true;
              end if;
            end if;
          end if;
        end if;

      -- matrícula: o aluno, a turma e o ano têm de ter chegado
      elsif v_tipo = 'matricula' then
        select a.id into v_aluno from public.alunos a where a.kangest_posto = p_posto and a.kangest_id = (i ->> 'aluno_id')::bigint;
        select t.id, t.ano_lectivo_id into v_turma, v_ano from public.turmas t
        where t.kangest_posto = p_posto and t.kangest_id = (i ->> 'turma_id')::bigint;
        if v_aluno is null then
          v_estado := 'espera'; v_erro := 'O aluno ainda não chegou ao site.';
        elsif v_turma is null then
          v_estado := 'espera'; v_erro := 'A turma ainda não chegou ao site.';
        else
          select m.id into v_id from public.matriculas m where m.kangest_posto = p_posto and m.kangest_id = v_kid;
          if v_id is null then
            insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id, estado, desconto_percentagem, data, kangest_posto, kangest_id)
            values (v_aluno, v_ano, v_turma, case when i ->> 'estado' = 'ANULADA' then 'anulada' else 'activa' end,
              least(greatest(coalesce((i ->> 'desconto')::numeric, 0), 0), 100),
              coalesce(case when (i ->> 'data') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(i ->> 'data', 10)::date end, v_hoje),
              p_posto, v_kid);
          else
            update public.matriculas set aluno_id = v_aluno, ano_lectivo_id = v_ano, turma_id = v_turma,
              -- uma concluída no site (o fecho do ano) não volta a activa
              estado = case when i ->> 'estado' = 'ANULADA' then 'anulada' when estado = 'concluida' then 'concluida' else 'activa' end,
              anulada_em = case when i ->> 'estado' = 'ANULADA' then coalesce(anulada_em, now()) end,
              desconto_percentagem = least(greatest(coalesce((i ->> 'desconto')::numeric, 0), 0), 100),
              data = coalesce(case when (i ->> 'data') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(i ->> 'data', 10)::date end, data)
            where id = v_id;
          end if;
        end if;

      -- cobrança: uma factura do KanGest (`categoria`: propina, emolumento ou multa), em kwanzas, com o que falta pagar
      elsif v_tipo = 'cobranca' then
        select a.id into v_aluno from public.alunos a where a.kangest_posto = p_posto and a.kangest_id = (i ->> 'aluno_id')::bigint;
        select m.id into v_matricula from public.matriculas m
        where m.kangest_posto = p_posto and m.kangest_id = (i ->> 'matricula_id')::bigint;
        v_total := round(coalesce((i ->> 'total')::numeric, -1) / 100, 2);
        v_pendente := round(coalesce((i ->> 'pendente')::numeric, 0) / 100, 2);
        if v_aluno is null then
          v_estado := 'espera'; v_erro := 'O aluno ainda não chegou ao site.';
        elsif (i ->> 'matricula_id') is not null and v_matricula is null then
          v_estado := 'espera'; v_erro := 'A matrícula ainda não chegou ao site.';
        elsif v_total < 0 or v_pendente < 0 or v_pendente > v_total then
          v_estado := 'recusada'; v_erro := 'Os valores da factura não batem certo.';
        else
          select c.id into v_id from public.cobrancas c where c.kangest_posto = p_posto and c.kangest_id = v_kid;
          if v_id is null then
            insert into public.cobrancas (aluno_id, matricula_id, tipo, mes, descricao, valor, valor_pago, vencimento, estado,
              kangest_posto, kangest_id, kangest_numero)
            values (v_aluno, v_matricula, 'outro', null, 'Factura', 0, 0, v_hoje, 'por_pagar', p_posto, v_kid, '')
            returning id into v_id;
          end if;
          update public.cobrancas set
            aluno_id = v_aluno, matricula_id = v_matricula,
            tipo = case i ->> 'categoria' when 'propina' then 'propina' when 'multa' then 'multa' else 'outro' end,
            mes = case when (i ->> 'mes') ~ '^[0-9]{4}-[0-9]{2}$' then ((i ->> 'mes') || '-01')::date end,
            descricao = left(coalesce(nullif(btrim(i ->> 'descricao'), ''), 'Factura ' || coalesce(i ->> 'numero', '')), 200),
            valor = v_total, valor_pago = v_total - v_pendente,
            vencimento = coalesce(case when (i ->> 'vencimento') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(i ->> 'vencimento', 10)::date end, v_hoje),
            -- anulada no KanGest fica anulada; senão o estado volta a contar-se (cobrancas_estado)
            estado = case when coalesce((i ->> 'anulada')::boolean, false) then 'anulada' else 'por_pagar' end,
            motivo = case when coalesce((i ->> 'anulada')::boolean, false) then 'Anulada no KanGest.' else '' end,
            kangest_numero = left(coalesce(i ->> 'numero', ''), 60)
          where id = v_id;
        end if;

      else
        v_estado := 'recusada'; v_erro := format('Tipo desconhecido: %s.', coalesce(v_tipo, '—'));
      end if;
    exception when others then
      v_estado := 'erro';
      v_erro := left(sqlerrm, 300);
    end;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'tipo', v_tipo, 'id', i -> 'id', 'estado', v_estado, 'erro', v_erro)));
    v_id := null; v_ano := null; v_turma := null; v_aluno := null; v_matricula := null; v_classe := null; v_enc := null;
  end loop;
  return v_out;
end $$;
revoke all on function public.kangest_escola_do_posto(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.kangest_escola_do_posto(uuid, jsonb) to service_role;

-- O painel liga e desliga «manda na escola» (só um posto de cada vez, como o catálogo).
create or replace function public.kangest_posto_manda_escola(p_id uuid, p_manda boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_manda then
    update public.kangest_postos set manda_escola = false where manda_escola and id <> p_id;
  end if;
  update public.kangest_postos set manda_escola = coalesce(p_manda, false) where id = p_id;
  if not found then raise exception 'Esse posto não existe.'; end if;
  return jsonb_build_object('manda_escola', coalesce(p_manda, false));
end $$;
revoke all on function public.kangest_posto_manda_escola(uuid, boolean) from public, anon, authenticated;
grant execute on function public.kangest_posto_manda_escola(uuid, boolean) to service_role;
