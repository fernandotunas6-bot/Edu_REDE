-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A gestão académica por inteiro (docs/GESTAO-ESCOLAR.md §20): as salas (com a sala ocupada no horário), a carga
-- máxima de cada professor, apagar disciplinas, professores e turmas com mensagens claras, copiar as turmas de um ano
-- lectivo para o seguinte e o mapa das cargas horárias (o plano curricular, o horário, os professores e as salas). As
-- salas seguem também para o KanGest Escola, na fotografia académica (migração 20261212090000).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. As salas
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.salas (
  id uuid primary key default gen_random_uuid(),
  escola_id text references public.physical_stores (id) on delete set null,
  nome text not null check (length(btrim(nome)) between 1 and 40),
  tipo text not null default 'sala'
    check (tipo in ('sala', 'laboratorio', 'informatica', 'biblioteca', 'ginasio', 'auditorio', 'oficina', 'outra')),
  capacidade smallint not null default 40 check (capacidade between 1 and 300),
  activa boolean not null default true,
  observacoes text not null default '' check (length(observacoes) <= 300),
  created timestamptz not null default now()
);
comment on table public.salas is
  'As salas da escola (de aula, laboratórios, informática, ginásio…), com os lugares. escola_id: o campus, se houver mais de um.';
create unique index if not exists salas_nome_unico on public.salas (coalesce(escola_id, ''), lower(btrim(nome)));
create index if not exists salas_escola_idx on public.salas (escola_id);

alter table public.salas enable row level security;
revoke all on table public.salas from anon, authenticated;
grant select, insert, update, delete on public.salas to authenticated;
drop policy if exists salas_ler on public.salas;
create policy salas_ler on public.salas for select to authenticated using (true);
drop policy if exists salas_gerir on public.salas;
create policy salas_gerir on public.salas for all to authenticated
  using ((select private.escola_tem(array['escola_secretaria', 'escola_pedagogico', 'escola_direccao'])))
  with check ((select private.escola_tem(array['escola_secretaria', 'escola_pedagogico', 'escola_direccao'])));

-- A sala da turma (a sala habitual) e a de cada tempo do horário. O texto `sala` fica (é o que o KanGest manda e o
-- que os ecrãs antigos mostram): escolhida a sala, o texto passa a ser o nome dela; escrito só o nome, a sala é a
-- desse nome (de preferência no mesmo campus).
alter table public.turmas add column if not exists sala_id uuid references public.salas (id) on delete set null;
create index if not exists turmas_sala_idx on public.turmas (sala_id);
alter table public.horarios add column if not exists sala_id uuid references public.salas (id) on delete set null;
create index if not exists horarios_sala_idx on public.horarios (sala_id);

create or replace function private.escola_ligar_sala()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_escola text;
begin
  if tg_op = 'UPDATE' and new.sala_id is not distinct from old.sala_id and new.sala is not distinct from old.sala then
    return new;
  end if;
  if new.sala_id is not null and (tg_op = 'INSERT' or new.sala_id is distinct from old.sala_id) then
    select s.nome into new.sala from public.salas s where s.id = new.sala_id;
  elsif btrim(coalesce(new.sala, '')) = '' then
    new.sala := '';
    new.sala_id := null;
  else
    v_escola := case tg_table_name
      when 'turmas' then to_jsonb(new) ->> 'escola_id'
      else (select t.escola_id from public.turmas t where t.id = (to_jsonb(new) ->> 'turma_id')::uuid)
    end;
    new.sala_id := (
      select s.id from public.salas s
      where lower(btrim(s.nome)) = lower(btrim(new.sala))
      order by (s.escola_id is not distinct from v_escola) desc, s.activa desc, s.created
      limit 1
    );
  end if;
  -- A sala de uma turma do KanGest muda-se lá (turmas_kangest guarda o texto, mas corre antes deste gatilho: escolher
  -- outra sala pela lista mudava o texto depois dele).
  if tg_table_name = 'turmas' and tg_op = 'UPDATE' and new.sala is distinct from old.sala then
    if (to_jsonb(old) ->> 'kangest_id') is not null and coalesce(current_setting('edu.kangest', true), '') <> 'on'
       and private.escola_kangest_manda((to_jsonb(old) ->> 'kangest_posto')::uuid) then
      raise exception 'Este registo vem do KanGest da escola (sala): muda-se lá, e chega ao site na sincronização seguinte.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.escola_ligar_sala() from public, anon, authenticated;

drop trigger if exists turmas_ligar_sala on public.turmas;
create trigger turmas_ligar_sala before insert or update of sala, sala_id on public.turmas
  for each row execute function private.escola_ligar_sala();
drop trigger if exists horarios_ligar_sala on public.horarios;
create trigger horarios_ligar_sala before insert or update of sala, sala_id on public.horarios
  for each row execute function private.escola_ligar_sala();

-- Uma sala não tem duas aulas ao mesmo tempo (no mesmo ano lectivo). Corre depois de horarios_ligar_sala (os
-- gatilhos correm por ordem alfabética), já com a sala do nome.
create or replace function private.horarios_sala_livre()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outra text;
begin
  if new.sala_id is null then
    return new;
  end if;
  select c.nome || ' ' || t.nome into v_outra
  from public.horarios h
  join public.turmas t on t.id = h.turma_id
  join public.classes c on c.id = t.classe_id
  where h.sala_id = new.sala_id and h.id <> new.id and h.dia_semana = new.dia_semana
    and h.inicio < new.fim and new.inicio < h.fim
    and t.ano_lectivo_id = (select t2.ano_lectivo_id from public.turmas t2 where t2.id = new.turma_id)
  limit 1;
  if v_outra is not null then
    raise exception 'A sala % já tem aula da turma % a essa hora.', new.sala, v_outra using errcode = '23P01';
  end if;
  return new;
end $$;
revoke all on function private.horarios_sala_livre() from public, anon, authenticated;
drop trigger if exists horarios_sala_livre on public.horarios;
create trigger horarios_sala_livre before insert or update on public.horarios
  for each row execute function private.horarios_sala_livre();

-- As salas que já se escreveram nas turmas e nos horários passam a ser salas (as do mesmo nome são a mesma).
insert into public.salas (nome)
select distinct on (lower(btrim(x.sala))) btrim(x.sala)
from (select sala from public.turmas union all select sala from public.horarios) x
where btrim(coalesce(x.sala, '')) <> ''
  and length(btrim(x.sala)) <= 40
order by lower(btrim(x.sala)), btrim(x.sala)
on conflict do nothing;
update public.turmas t set sala_id = s.id
from public.salas s
where t.sala_id is null and btrim(t.sala) <> '' and lower(btrim(s.nome)) = lower(btrim(t.sala));
update public.horarios h set sala_id = s.id
from public.salas s
where h.sala_id is null and btrim(h.sala) <> '' and lower(btrim(s.nome)) = lower(btrim(h.sala));

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A carga máxima de cada professor
-- ---------------------------------------------------------------------------------------------------------------
alter table public.professores
  add column if not exists carga_maxima smallint not null default 0 check (carga_maxima between 0 and 60);
comment on column public.professores.carga_maxima is
  'Os tempos lectivos por semana que o professor pode dar (0: sem limite). As cargas horárias avisam quando passa.';

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Apagar uma disciplina, um professor ou uma turma (só o que nunca se usou; o resto desactiva-se)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_apagar_disciplina(p_disciplina uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
  v_plano integer;
begin
  perform private.escola_exigir(array['escola_pedagogico']);
  select d.nome into v_nome from public.disciplinas d where d.id = p_disciplina;
  if v_nome is null then
    raise exception 'A disciplina não existe.' using errcode = 'P0002';
  end if;
  begin
    delete from public.plano_curricular where disciplina_id = p_disciplina;
    get diagnostics v_plano = row_count;
    delete from public.disciplinas where id = p_disciplina;
  exception when foreign_key_violation then
    raise exception 'A disciplina % já tem professores, horário, aulas ou notas: desactive-a em vez de a apagar.', v_nome
      using errcode = '23503';
  end;
  return jsonb_build_object('disciplina', v_nome, 'do_plano', v_plano);
end $$;
revoke all on function public.escola_apagar_disciplina(uuid) from public, anon;
grant execute on function public.escola_apagar_disciplina(uuid) to authenticated;

create or replace function public.escola_apagar_professor(p_professor uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
begin
  perform private.escola_exigir(array['escola_pedagogico']);
  select p.nome into v_nome from public.professores p where p.id = p_professor;
  if v_nome is null then
    raise exception 'O professor não existe.' using errcode = 'P0002';
  end if;
  -- o director de turma, a coordenação de um curso e as aulas dadas ficariam sem nome: desactiva-se
  if exists (select 1 from public.turmas t where t.director_id = p_professor)
     or exists (select 1 from public.cursos c where c.coordenador_id = p_professor)
     or exists (select 1 from public.aulas a where a.professor_id = p_professor) then
    raise exception '% é director de turma, coordena um curso ou já deu aulas: desactive-o em vez de o apagar.', v_nome
      using errcode = '23503';
  end if;
  begin
    delete from public.professores where id = p_professor;
  exception when foreign_key_violation then
    raise exception '% dá disciplinas em turmas: tire-o das turmas, ou desactive-o.', v_nome using errcode = '23503';
  end;
  return v_nome;
end $$;
revoke all on function public.escola_apagar_professor(uuid) from public, anon;
grant execute on function public.escola_apagar_professor(uuid) to authenticated;

create or replace function public.escola_apagar_turma(p_turma uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turma record;
begin
  perform private.escola_exigir(array['escola_secretaria', 'escola_pedagogico']);
  select c.nome || ' ' || t.nome as nome, t.kangest_id into v_turma
  from public.turmas t join public.classes c on c.id = t.classe_id where t.id = p_turma;
  if v_turma.nome is null then
    raise exception 'A turma não existe.' using errcode = 'P0002';
  end if;
  if v_turma.kangest_id is not null then
    raise exception 'A turma % vem do KanGest: apaga-se lá.', v_turma.nome using errcode = '42501';
  end if;
  if exists (select 1 from public.matriculas m where m.turma_id = p_turma) then
    raise exception 'A turma % tem matrículas (mesmo anuladas): não se apaga.', v_turma.nome using errcode = '23503';
  end if;
  if exists (select 1 from public.aulas a where a.turma_id = p_turma) then
    raise exception 'A turma % já tem aulas no livro de ponto: não se apaga.', v_turma.nome using errcode = '23503';
  end if;
  -- os professores e o horário da turma saem com ela
  delete from public.turmas where id = p_turma;
  return v_turma.nome;
end $$;
revoke all on function public.escola_apagar_turma(uuid) from public, anon;
grant execute on function public.escola_apagar_turma(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Copiar as turmas de um ano lectivo para outro
-- ---------------------------------------------------------------------------------------------------------------
-- As mesmas turmas (classe, curso, nome, turno, sala, lugares e campus); com p_professores, também quem dá cada
-- disciplina e o director de turma (só os professores activos, e só a área pedagógica). As que o ano já tem ficam.
-- As turmas do KanGest não se copiam: vêm de lá.
create or replace function public.escola_copiar_turmas(p_de uuid, p_para uuid, p_professores boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t record;
  v_nova uuid;
  v_profs boolean;
  v_turmas integer := 0;
  v_atrib integer := 0;
  v_havia integer := 0;
  v_n integer;
begin
  perform private.escola_exigir(array['escola_secretaria', 'escola_pedagogico']);
  if p_de is null or p_para is null or p_de = p_para then
    raise exception 'Escolha dois anos lectivos diferentes.' using errcode = '22023';
  end if;
  if (select count(*) from public.anos_lectivos a where a.id in (p_de, p_para)) <> 2 then
    raise exception 'Ano lectivo inválido.' using errcode = 'P0002';
  end if;
  v_profs := coalesce(p_professores, true) and private.escola_tem(array['escola_pedagogico']);
  for v_t in
    select t.* from public.turmas t join public.classes c on c.id = t.classe_id
    where t.ano_lectivo_id = p_de and t.kangest_id is null
    order by c.ordem, t.nome
  loop
    if exists (
      select 1 from public.turmas x
      where x.ano_lectivo_id = p_para and x.classe_id = v_t.classe_id and x.nome = v_t.nome
        and x.curso_id is not distinct from v_t.curso_id and x.escola_id is not distinct from v_t.escola_id
    ) then
      v_havia := v_havia + 1;
      continue;
    end if;
    insert into public.turmas (ano_lectivo_id, escola_id, classe_id, curso_id, nome, turno, sala, sala_id, capacidade, director_id)
    values (p_para, v_t.escola_id, v_t.classe_id, v_t.curso_id, v_t.nome, v_t.turno, v_t.sala, v_t.sala_id, v_t.capacidade,
            case when v_profs then (select p.id from public.professores p where p.id = v_t.director_id and p.activo) end)
    returning id into v_nova;
    v_turmas := v_turmas + 1;
    if v_profs then
      insert into public.atribuicoes (turma_id, disciplina_id, professor_id)
      select v_nova, a.disciplina_id, a.professor_id
      from public.atribuicoes a join public.professores p on p.id = a.professor_id and p.activo
      where a.turma_id = v_t.id;
      get diagnostics v_n = row_count;
      v_atrib := v_atrib + v_n;
    end if;
  end loop;
  return jsonb_build_object('turmas', v_turmas, 'atribuicoes', v_atrib, 'ja_havia', v_havia);
end $$;
revoke all on function public.escola_copiar_turmas(uuid, uuid, boolean) from public, anon;
grant execute on function public.escola_copiar_turmas(uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. As cargas horárias do ano
-- ---------------------------------------------------------------------------------------------------------------
-- Por turma, cada disciplina com os tempos do plano curricular (carga), os tempos marcados no horário e o professor;
-- por professor, os tempos que lhe cabem (a soma das cargas das disciplinas que dá), os que estão no horário e a carga
-- máxima; por sala, os tempos ocupados e as turmas que a têm como sala habitual (com as que não cabem lá).
create or replace function public.escola_cargas_horarias(p_ano uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  perform private.escola_exigir(array['escola_secretaria', 'escola_pedagogico', 'escola_direccao']);
  with t as (
    select t.*, c.nome as classe_nome, c.ordem as classe_ordem, cu.nome as curso_nome,
           (select count(*) from public.matriculas m where m.turma_id = t.id and m.estado = 'activa')::int as alunos
    from public.turmas t
    join public.classes c on c.id = t.classe_id
    left join public.cursos cu on cu.id = t.curso_id
    where t.ano_lectivo_id = p_ano
  ),
  linhas as (
    select t.id as turma_id, d.id as disciplina_id, d.nome as disciplina, dt.ordem,
           coalesce(p.carga_semanal, 0)::int as carga,
           (select count(*) from public.horarios h where h.turma_id = t.id and h.disciplina_id = d.id)::int as marcados,
           a.professor_id, pr.nome as professor
    from t
    cross join lateral private.escola_disciplinas_da_turma(t.id) dt
    join public.disciplinas d on d.id = dt.disciplina_id
    left join lateral (
      select pc.carga_semanal from public.plano_curricular pc
      where pc.classe_id = t.classe_id and pc.disciplina_id = d.id and (pc.curso_id is null or pc.curso_id = t.curso_id)
      order by pc.curso_id nulls last
      limit 1
    ) p on true
    left join public.atribuicoes a on a.turma_id = t.id and a.disciplina_id = d.id
    left join public.professores pr on pr.id = a.professor_id
  ),
  marcados_prof as (
    select a.professor_id, count(*)::int as n
    from public.horarios h
    join t on t.id = h.turma_id
    join public.atribuicoes a on a.turma_id = h.turma_id and a.disciplina_id = h.disciplina_id
    group by a.professor_id
  )
  select jsonb_build_object(
    'turmas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'nome', t.classe_nome || ' ' || t.nome, 'classe', t.classe_nome, 'curso', t.curso_nome,
        'turno', t.turno, 'sala', t.sala, 'sala_id', t.sala_id, 'capacidade', t.capacidade, 'alunos', t.alunos,
        'carga', coalesce((select sum(l.carga) from linhas l where l.turma_id = t.id), 0),
        'marcados', (select count(*) from public.horarios h where h.turma_id = t.id),
        'sem_professor', (select count(*) from linhas l where l.turma_id = t.id and l.professor_id is null),
        'disciplinas', coalesce((
          select jsonb_agg(jsonb_build_object('id', l.disciplina_id, 'nome', l.disciplina, 'carga', l.carga, 'marcados', l.marcados,
                                              'professor_id', l.professor_id, 'professor', l.professor) order by l.ordem, l.disciplina)
          from linhas l where l.turma_id = t.id), '[]'::jsonb)
      ) order by t.classe_ordem, t.nome)
      from t), '[]'::jsonb),
    'professores', coalesce((
      select jsonb_agg(x order by x ->> 'nome')
      from (
        select jsonb_build_object(
          'id', pr.id, 'nome', pr.nome, 'activo', pr.activo, 'carga_maxima', pr.carga_maxima,
          'atribuida', coalesce((select sum(l.carga) from linhas l where l.professor_id = pr.id), 0),
          'marcados', coalesce((select m.n from marcados_prof m where m.professor_id = pr.id), 0),
          'turmas', (select count(distinct l.turma_id) from linhas l where l.professor_id = pr.id),
          'disciplinas', coalesce((
            select jsonb_agg(distinct l.disciplina) from linhas l where l.professor_id = pr.id), '[]'::jsonb)
        ) as x
        from public.professores pr
        where pr.activo or exists (select 1 from linhas l where l.professor_id = pr.id)
      ) y), '[]'::jsonb),
    'salas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'nome', s.nome, 'tipo', s.tipo, 'capacidade', s.capacidade, 'activa', s.activa,
        'ocupados', (select count(*) from public.horarios h join t on t.id = h.turma_id where h.sala_id = s.id),
        'turmas', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.classe_nome || ' ' || t.nome, 'turno', t.turno,
                                              'alunos', t.alunos, 'capacidade', t.capacidade,
                                              'nao_cabe', greatest(t.alunos, t.capacidade) > s.capacidade)
                           order by t.classe_ordem, t.nome)
          from t where t.sala_id = s.id), '[]'::jsonb)
      ) order by s.nome)
      from public.salas s), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.escola_cargas_horarias(uuid) from public, anon;
grant execute on function public.escola_cargas_horarias(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. As salas na fotografia académica do KanGest
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_academico_json()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cursos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nome', cu.nome, 'sigla', cu.sigla, 'tipo', cu.tipo, 'classe_final', cu.classe_final,
        'coordenacao', coalesce(p.nome, ''), 'vagas', cu.vagas, 'activo', cu.activo, 'ordem', cu.ordem
      ) order by cu.ordem, cu.nome)
      from public.cursos cu left join public.professores p on p.id = cu.coordenador_id
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('nome', c.nome, 'ordem', c.ordem, 'ciclo', c.ciclo,
                                          'regras', private.escola_regras_json(c.id)) order by c.ordem)
      from public.classes c
    ), '[]'::jsonb),
    'salas', coalesce((
      select jsonb_agg(jsonb_build_object('nome', s.nome, 'tipo', s.tipo, 'capacidade', s.capacidade, 'activa', s.activa,
                                          'campus', coalesce(ps.name, ''))
                       order by s.nome)
      from public.salas s left join public.physical_stores ps on ps.id = s.escola_id
    ), '[]'::jsonb)
  );
$$;
revoke all on function private.escola_academico_json() from public, anon, authenticated;
