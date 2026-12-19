-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- O motor de avaliação (docs/GESTAO-ESCOLAR.md §4 e §18): as regras com que cada classe faz as contas, escolhidas no
-- painel (Gestão escolar › Regras de avaliação), as mesmas no site, nos boletins, nas pautas e no KanGest.
--
-- Cada classe tem, além da escala, da positiva, dos pesos de MAC, NPP e NPT e das negativas que transitam:
-- - `casas_mt`: as casas decimais da média do trimestre (0, 1 ou 2; por omissão 2, como até aqui);
-- - `mfd_inteira`: a MFD arredondada às unidades (por omissão, como até aqui) ou a uma casa;
-- - `peso_exame`: o peso do exame na classificação final desta classe (vazio: o da escola, nas definições);
-- - `nuclear_reprova`: uma negativa numa disciplina nuclear não deixa transitar (por omissão, sim);
-- - `faltas_limite`: a partir de quantas faltas injustificadas numa disciplina o aluno não transita (0: sem limite);
-- - `recurso_max` e `recurso_modo`: o exame de recurso. Quem acaba o ano com 1 a `recurso_max` negativas (sem faltas a
--   mais) pode fazer recurso a essas disciplinas. A nota do recurso entra no lugar do exame (`exame`; numa disciplina
--   sem exame é a classificação final) ou é a classificação final (`cf`). Fica a melhor das duas classificações.
--   `recurso_max` 0: a classe não tem recurso.
--
-- As contas:
--   MT  = (MAC × pMAC + NPP × pNPP + NPT × pNPT) / (pMAC + pNPP + pNPT), com `casas_mt` casas
--   MFD = (MT1 + MT2 + MT3) / 3, às unidades ou a uma casa
--   CF  = MFD (sem exame) ou MFD × (1 − pExame) + Exame × pExame, às unidades (com a MFD exacta, como até aqui)
--   Transita: sem faltas a mais, sem negativa numa nuclear (se a classe o pede) e com até `max_negativas` negativas.
--
-- Os recursos lançam-se no painel (Notas e pautas › Recurso) depois de fechado o 3.º trimestre, mesmo com o ano da
-- turma fechado (o resultado da matrícula refaz-se). Seguem para o KanGest com as notas e os exames.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. As regras de cada classe
-- ---------------------------------------------------------------------------------------------------------------
alter table public.classes
  add column if not exists casas_mt smallint not null default 2 check (casas_mt between 0 and 2),
  add column if not exists mfd_inteira boolean not null default true,
  add column if not exists peso_exame numeric(4,3) check (peso_exame between 0 and 1),
  add column if not exists nuclear_reprova boolean not null default true,
  add column if not exists faltas_limite smallint not null default 0 check (faltas_limite between 0 and 200),
  add column if not exists recurso_max smallint not null default 2 check (recurso_max between 0 and 10),
  add column if not exists recurso_modo text not null default 'exame' check (recurso_modo in ('exame', 'cf'));

comment on column public.classes.peso_exame is 'O peso do exame nesta classe (0 a 1); vazio: o da escola (escola_configuracoes.peso_exame).';
comment on column public.classes.faltas_limite is 'Faltas injustificadas numa disciplina a partir das quais o aluno não transita; 0: sem limite.';
comment on column public.classes.recurso_max is 'Até quantas negativas o aluno pode fazer exame de recurso; 0: a classe não tem recurso.';

-- As regras de uma classe, como o painel, os boletins, as pautas e o KanGest as lêem.
create or replace function private.escola_regras_json(p_classe uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'escala', c.nota_maxima, 'positiva', c.nota_minima,
    'pesos', jsonb_build_object('mac', c.peso_mac, 'npp', c.peso_npp, 'npt', c.peso_npt),
    'casas_mt', c.casas_mt, 'mfd_inteira', c.mfd_inteira,
    'peso_exame', coalesce(c.peso_exame, cfg.peso_exame), 'peso_exame_da_escola', c.peso_exame is null,
    'max_negativas', c.max_negativas, 'nuclear_reprova', c.nuclear_reprova,
    'faltas_limite', c.faltas_limite, 'recurso_max', c.recurso_max, 'recurso_modo', c.recurso_modo)
  from public.classes c cross join public.escola_configuracoes cfg
  where c.id = p_classe and cfg.id;
$$;
revoke all on function private.escola_regras_json(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Os exames de recurso
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.recursos (
  matricula_id uuid not null references public.matriculas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  nota numeric(4,2) not null check (nota >= 0),
  lancado_por uuid references public.profiles (id) on delete set null,
  updated timestamptz not null default now(),
  primary key (matricula_id, disciplina_id)
);
comment on table public.recursos is 'O exame de recurso de cada aluno e disciplina. Escreve-se só por escola_lancar_recursos.';
create index if not exists recursos_disciplina_idx on public.recursos (disciplina_id);
create index if not exists recursos_lancado_por_idx on public.recursos (lancado_por);

alter table public.recursos enable row level security;
revoke all on table public.recursos from anon, authenticated;
grant select on public.recursos to authenticated;
drop policy if exists recursos_ler on public.recursos;
create policy recursos_ler on public.recursos for select to authenticated
  using (private.escola_nota_visivel(matricula_id, 3));

-- o recurso segue para o KanGest com as notas e os exames (20261206200000_kangest_notas_e_faltas)
drop trigger if exists recursos_kangest_pedagogico on public.recursos;
create trigger recursos_kangest_pedagogico after insert or update or delete on public.recursos
  for each row execute function private.escola_pedagogico_mudou_gatilho();

-- ---------------------------------------------------------------------------------------------------------------
-- 3. As contas
-- ---------------------------------------------------------------------------------------------------------------
-- A média do trimestre com os pesos e as casas da classe; nula enquanto faltar uma componente com peso.
create or replace function private.escola_mt(p_classe uuid, p_mac numeric, p_npp numeric, p_npt numeric)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (c.peso_mac > 0 and p_mac is null) or (c.peso_npp > 0 and p_npp is null) or (c.peso_npt > 0 and p_npt is null) then null
    else round(
      (c.peso_mac * coalesce(p_mac, 0) + c.peso_npp * coalesce(p_npp, 0) + c.peso_npt * coalesce(p_npt, 0))
      / (c.peso_mac + c.peso_npp + c.peso_npt), c.casas_mt::int)
  end
  from public.classes c where c.id = p_classe;
$$;

-- As notas de uma matrícula, disciplina a disciplina, com as regras da classe. Além do que já tinha: a classificação
-- antes do recurso (`cf_antes`), o recurso, as faltas injustificadas e se passaram do limite.
drop function if exists private.escola_notas_da_matricula(uuid, boolean);
create function private.escola_notas_da_matricula(p_matricula uuid, p_so_publicadas boolean)
returns table (
  disciplina_id uuid, disciplina text, ordem int, com_exame boolean, nuclear boolean,
  mt1 numeric, mt2 numeric, mt3 numeric, mfd numeric, exame numeric, cf numeric, aprovado boolean,
  cf_antes numeric, recurso numeric, faltas int, faltas_a_mais boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select m.id, m.ano_lectivo_id, m.turma_id, t.classe_id
    from public.matriculas m join public.turmas t on t.id = m.turma_id
    where m.id = p_matricula
  ),
  c as (
    select c.*, coalesce(c.peso_exame, (select cfg.peso_exame from public.escola_configuracoes cfg where cfg.id)) as p_exame
    from public.classes c join m on c.id = m.classe_id
  ),
  pub as (
    select tr.numero from public.trimestres tr join m on tr.ano_lectivo_id = m.ano_lectivo_id
    where not p_so_publicadas or tr.notas_publicadas
  ),
  d as (select * from private.escola_disciplinas_da_turma((select turma_id from m))),
  n as (
    select d.disciplina_id, d.disciplina, d.ordem, d.com_exame, d.nuclear,
      max(case when x.trimestre = 1 then private.escola_mt(c.id, x.mac, x.npp, x.npt) end) as mt1,
      max(case when x.trimestre = 2 then private.escola_mt(c.id, x.mac, x.npp, x.npt) end) as mt2,
      max(case when x.trimestre = 3 then private.escola_mt(c.id, x.mac, x.npp, x.npt) end) as mt3,
      (select e.nota from public.exames e
        where e.matricula_id = p_matricula and e.disciplina_id = d.disciplina_id and exists (select 1 from pub where pub.numero = 3)) as exame,
      (select r.nota from public.recursos r
        where r.matricula_id = p_matricula and r.disciplina_id = d.disciplina_id and exists (select 1 from pub where pub.numero = 3)) as recurso,
      (select count(*)::int from public.presencas p join public.aulas a on a.id = p.aula_id
        where p.matricula_id = p_matricula and a.disciplina_id = d.disciplina_id and p.estado = 'falta') as faltas
    from d
    cross join c
    left join public.notas x on x.matricula_id = p_matricula and x.disciplina_id = d.disciplina_id
      and x.trimestre in (select numero from pub)
    group by d.disciplina_id, d.disciplina, d.ordem, d.com_exame, d.nuclear
  ),
  f as (
    select n.*,
      case when n.mt1 is not null and n.mt2 is not null and n.mt3 is not null then (n.mt1 + n.mt2 + n.mt3) / 3 end as mfd_exacta
    from n
  ),
  g as (
    select f.*,
      case
        when f.mfd_exacta is null then null
        when not f.com_exame then round(f.mfd_exacta, 0)
        when f.exame is null then null
        else round(f.mfd_exacta * (1 - c.p_exame) + f.exame * c.p_exame, 0)
      end as cf_sem,
      case
        when f.recurso is null or f.mfd_exacta is null then null
        when not f.com_exame or c.recurso_modo = 'cf' then round(f.recurso, 0)
        else round(f.mfd_exacta * (1 - c.p_exame) + f.recurso * c.p_exame, 0)
      end as cf_rec
    from f cross join c
  ),
  h as (
    select g.*,
      case when g.cf_rec is null then g.cf_sem when g.cf_sem is null then g.cf_rec else greatest(g.cf_sem, g.cf_rec) end as cf_final
    from g
  )
  select h.disciplina_id, h.disciplina, h.ordem, h.com_exame, h.nuclear, h.mt1, h.mt2, h.mt3,
    round(h.mfd_exacta, case when c.mfd_inteira then 0 else 1 end) as mfd,
    h.exame,
    h.cf_final as cf,
    case when h.cf_final is null then null else h.cf_final >= c.nota_minima end as aprovado,
    h.cf_sem as cf_antes,
    h.recurso,
    h.faltas,
    c.faltas_limite > 0 and h.faltas >= c.faltas_limite as faltas_a_mais
  from h cross join c
  order by h.ordem, h.disciplina;
$$;
revoke all on function private.escola_notas_da_matricula(uuid, boolean) from public, anon, authenticated;

-- A situação no fim do ano: «transita», «nao_transita», «incompleto» (falta alguma CF) ou «sem_disciplinas»; o motivo
-- de não transitar (faltas, nuclear, negativas) e, se o aluno pode ir a recurso, as disciplinas dele.
create or replace function private.escola_resultado(p_matricula uuid, p_so_publicadas boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with n as (select * from private.escola_notas_da_matricula(p_matricula, p_so_publicadas)),
  c as (
    select c.max_negativas, c.nuclear_reprova, c.recurso_max, c.nota_minima from public.matriculas m
    join public.turmas t on t.id = m.turma_id join public.classes c on c.id = t.classe_id
    where m.id = p_matricula
  ),
  k as (
    select count(*) as total,
      count(*) filter (where n.cf is null) as por_lancar,
      count(*) filter (where n.faltas_a_mais) as por_faltas,
      count(*) filter (where n.aprovado = false) as negativas,
      count(*) filter (where n.aprovado = false and n.nuclear) as nucleares,
      count(*) filter (where n.cf_antes is null) as antes_por_lancar,
      count(*) filter (where n.cf_antes < (select nota_minima from c)) as negativas_antes
    from n
  )
  select jsonb_build_object(
    'situacao', case
      when k.total = 0 then 'sem_disciplinas'
      when k.por_lancar > 0 then 'incompleto'
      when k.por_faltas > 0 then 'nao_transita'
      when c.nuclear_reprova and k.nucleares > 0 then 'nao_transita'
      when k.negativas > c.max_negativas then 'nao_transita'
      else 'transita'
    end,
    'motivo', case
      when k.total = 0 or k.por_lancar > 0 then null
      when k.por_faltas > 0 then 'faltas'
      when c.nuclear_reprova and k.nucleares > 0 then 'nuclear'
      when k.negativas > c.max_negativas then 'negativas'
    end,
    'negativas', k.negativas,
    'media', (select round(avg(n.cf), 1) from n where n.cf is not null),
    'recurso', case
      when c.recurso_max > 0 and k.total > 0 and k.antes_por_lancar = 0 and k.por_faltas = 0
           and k.negativas_antes between 1 and c.recurso_max
      then (select coalesce(jsonb_agg(n.disciplina_id order by n.ordem, n.disciplina), '[]'::jsonb) from n
             where n.cf_antes < c.nota_minima)
    end
  )
  from k cross join c;
$$;
revoke all on function private.escola_resultado(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Lançar os recursos
-- ---------------------------------------------------------------------------------------------------------------
-- p_notas: [{ matricula_id, nota }]; nota vazia apaga. Só depois de fechado o 3.º trimestre, e só a quem pode ir a
-- recurso a esta disciplina (escola_resultado). Uma matrícula já concluída (o ano da turma fechado) refaz o resultado.
create or replace function public.escola_lancar_recursos(p_turma uuid, p_disciplina uuid, p_notas jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turma public.turmas%rowtype;
  v_classe public.classes%rowtype;
  v_tri public.trimestres%rowtype;
  e jsonb;
  v_n int := 0;
  v_mat uuid;
  v_estado text;
  v_nome text;
  v_nota numeric;
  v_res jsonb;
begin
  if not (private.escola_tem(array['escola_pedagogico']) or private.escola_da_disciplina(p_turma, p_disciplina)) then
    raise exception 'Sem permissão: só o professor desta disciplina nesta turma ou a área pedagógica.' using errcode = '42501';
  end if;
  select * into v_turma from public.turmas where id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;
  if not exists (select 1 from private.escola_disciplinas_da_turma(p_turma) d where d.disciplina_id = p_disciplina) then
    raise exception 'Esta disciplina não é desta turma.';
  end if;
  select * into v_classe from public.classes where id = v_turma.classe_id;
  if v_classe.recurso_max = 0 then
    raise exception 'A % não tem exame de recurso (Regras de avaliação).', v_classe.nome;
  end if;
  select * into v_tri from public.trimestres where ano_lectivo_id = v_turma.ano_lectivo_id and numero = 3;
  if v_tri.estado is distinct from 'fechado' then
    raise exception 'O recurso lança-se depois de fechado o 3.º trimestre.';
  end if;
  if p_notas is null or jsonb_typeof(p_notas) <> 'array' then raise exception 'Lista de notas inválida.'; end if;

  for e in select value from jsonb_array_elements(p_notas) loop
    begin
      v_mat := (e ->> 'matricula_id')::uuid;
    exception when others then
      raise exception 'Matrícula inválida na lista de recursos.';
    end;
    select m.estado, a.nome into v_estado, v_nome
      from public.matriculas m join public.alunos a on a.id = m.aluno_id
     where m.id = v_mat and m.turma_id = p_turma and m.estado in ('activa', 'concluida');
    if not found then
      raise exception 'Há um aluno na lista que não pertence a esta turma.';
    end if;
    v_nota := private.escola_nota(e -> 'nota', v_classe.nota_maxima);
    if v_nota is null then
      delete from public.recursos where matricula_id = v_mat and disciplina_id = p_disciplina;
    else
      v_res := private.escola_resultado(v_mat, false);
      if jsonb_typeof(v_res -> 'recurso') is distinct from 'array' or not ((v_res -> 'recurso') ? p_disciplina::text) then
        raise exception '% não pode ir a recurso a esta disciplina: só quem acaba o ano com 1 a % negativas, sem faltas a mais, e às disciplinas negativas.',
          v_nome, v_classe.recurso_max;
      end if;
      insert into public.recursos (matricula_id, disciplina_id, nota, lancado_por, updated)
      values (v_mat, p_disciplina, v_nota, auth.uid(), now())
      on conflict (matricula_id, disciplina_id) do update set nota = excluded.nota, lancado_por = excluded.lancado_por, updated = now();
    end if;
    if v_estado = 'concluida' then
      update public.matriculas set resultado = private.escola_resultado(v_mat, false) ->> 'situacao' where id = v_mat;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.escola_lancar_recursos(uuid, uuid, jsonb) from public, anon;
grant execute on function public.escola_lancar_recursos(uuid, uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. O boletim e a pauta, com as regras, o recurso e as faltas
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_boletim(p_matricula uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
  v_equipa boolean;
begin
  select m.id, m.aluno_id, m.turma_id, m.ano_lectivo_id, m.estado, m.resultado,
         a.nome as aluno, a.numero_processo, t.nome as turma, t.turno, c.nome as classe,
         c.nota_maxima, c.nota_minima, c.id as classe_id, y.nome as ano, cu.nome as curso
  into v
  from public.matriculas m
  join public.alunos a on a.id = m.aluno_id
  join public.turmas t on t.id = m.turma_id
  join public.classes c on c.id = t.classe_id
  join public.anos_lectivos y on y.id = m.ano_lectivo_id
  left join public.cursos cu on cu.id = t.curso_id
  where m.id = p_matricula;
  if not found then raise exception 'Matrícula não encontrada.'; end if;

  v_equipa := private.escola_tem(array['escola_secretaria','escola_pedagogico','escola_direccao'])
           or private.escola_professor_da_turma(v.turma_id);
  if not v_equipa and not private.escola_aluno_meu(v.aluno_id) then
    raise exception 'Sem permissão para ver este boletim.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'matricula_id', v.id,
    'aluno', jsonb_build_object('id', v.aluno_id, 'nome', v.aluno, 'numero_processo', v.numero_processo),
    'turma', jsonb_build_object('id', v.turma_id, 'nome', v.turma, 'turno', v.turno, 'classe', v.classe, 'curso', v.curso),
    'ano_lectivo', v.ano,
    'estado', v.estado,
    'escala', jsonb_build_object('maxima', v.nota_maxima, 'minima', v.nota_minima),
    'regras', private.escola_regras_json(v.classe_id),
    'trimestres_publicados', coalesce((
      select jsonb_agg(tr.numero order by tr.numero) from public.trimestres tr
      where tr.ano_lectivo_id = v.ano_lectivo_id and (v_equipa or tr.notas_publicadas)
    ), '[]'::jsonb),
    'disciplinas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'disciplina_id', n.disciplina_id, 'disciplina', n.disciplina, 'com_exame', n.com_exame,
        'mt1', n.mt1, 'mt2', n.mt2, 'mt3', n.mt3, 'mfd', n.mfd, 'exame', n.exame, 'cf', n.cf, 'aprovado', n.aprovado,
        'recurso', n.recurso, 'faltas', n.faltas, 'faltas_a_mais', n.faltas_a_mais
      ) order by n.ordem, n.disciplina)
      from private.escola_notas_da_matricula(p_matricula, not v_equipa) n
    ), '[]'::jsonb),
    'faltas', (
      select jsonb_build_object(
        'injustificadas', count(*) filter (where p.estado = 'falta'),
        'justificadas', count(*) filter (where p.estado = 'falta_justificada'),
        'atrasos', count(*) filter (where p.estado = 'atraso'))
      from public.presencas p where p.matricula_id = p_matricula
    ),
    'resultado', coalesce(
      case when v.resultado is not null then jsonb_build_object('situacao', v.resultado) end,
      private.escola_resultado(p_matricula, not v_equipa))
  );
end $$;

create or replace function public.escola_pauta(p_turma uuid, p_trimestre int default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_turma record;
begin
  if not (private.escola_tem(array['escola_secretaria','escola_pedagogico','escola_direccao'])
          or private.escola_professor_da_turma(p_turma)) then
    raise exception 'Sem permissão para ver esta pauta.' using errcode = '42501';
  end if;
  if p_trimestre is not null and p_trimestre not between 1 and 3 then raise exception 'Trimestre inválido.'; end if;
  select t.id, t.nome, t.turno, c.id as classe_id, c.nome as classe, c.nota_maxima, c.nota_minima, y.nome as ano
  into v_turma
  from public.turmas t join public.classes c on c.id = t.classe_id join public.anos_lectivos y on y.id = t.ano_lectivo_id
  where t.id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;

  return jsonb_build_object(
    'turma', jsonb_build_object('id', v_turma.id, 'nome', v_turma.nome, 'turno', v_turma.turno, 'classe', v_turma.classe,
                                'ano_lectivo', v_turma.ano),
    'trimestre', p_trimestre,
    'escala', jsonb_build_object('maxima', v_turma.nota_maxima, 'minima', v_turma.nota_minima),
    'regras', private.escola_regras_json(v_turma.classe_id),
    'disciplinas', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.disciplina_id, 'nome', d.disciplina, 'com_exame', d.com_exame)
                       order by d.ordem, d.disciplina)
      from private.escola_disciplinas_da_turma(p_turma) d
    ), '[]'::jsonb),
    'alunos', coalesce((
      select jsonb_agg(linha order by (linha ->> 'numero')::int)
      from (
        select jsonb_build_object(
          'numero', row_number() over (order by a.nome, a.numero_processo),
          'matricula_id', m.id,
          'aluno_id', a.id,
          'nome', a.nome,
          'numero_processo', a.numero_processo,
          'notas', coalesce((
            select jsonb_object_agg(n.disciplina_id::text,
              case when p_trimestre is null then
                jsonb_build_object('mfd', n.mfd, 'exame', n.exame, 'cf', n.cf, 'aprovado', n.aprovado, 'cf_antes', n.cf_antes,
                                 'recurso', n.recurso, 'faltas', n.faltas, 'faltas_a_mais', n.faltas_a_mais)
              else
                jsonb_build_object(
                  'mac', x.mac, 'npp', x.npp, 'npt', x.npt,
                  'mt', case p_trimestre when 1 then n.mt1 when 2 then n.mt2 else n.mt3 end)
              end)
            from private.escola_notas_da_matricula(m.id, false) n
            left join public.notas x on p_trimestre is not null and x.matricula_id = m.id
              and x.disciplina_id = n.disciplina_id and x.trimestre = p_trimestre
          ), '{}'::jsonb),
          'resultado', case when p_trimestre is null then
            coalesce(case when m.resultado is not null then jsonb_build_object('situacao', m.resultado) end,
                     private.escola_resultado(m.id, false))
          end
        ) as linha
        from public.matriculas m join public.alunos a on a.id = m.aluno_id
        where m.turma_id = p_turma and m.estado <> 'anulada'
      ) l
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. O recurso no KanGest (com as notas e os exames de cada matrícula)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_pedagogico_da_matricula_json(p_matricula uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select m.id, m.kangest_id, t.classe_id, t.curso_id
      from public.matriculas m join public.turmas t on t.id = m.turma_id
     where m.id = p_matricula
  ),
  faltas as (
    select d.nome as disciplina, a.data,
           case when bool_or(p.estado = 'falta') then 'INJUSTIFICADA' else 'JUSTIFICADA' end as tipo,
           count(*)::int as tempos,
           coalesce(left(string_agg(distinct nullif(btrim(p.justificacao), ''), '; '), 300), '') as motivo
      from public.presencas p
      join public.aulas a on a.id = p.aula_id
      join public.disciplinas d on d.id = a.disciplina_id
     where p.matricula_id = p_matricula and p.estado in ('falta', 'falta_justificada')
     group by d.nome, a.data
  ),
  usadas as (
    select n.disciplina_id from public.notas n where n.matricula_id = p_matricula
    union select e.disciplina_id from public.exames e where e.matricula_id = p_matricula
    union select r.disciplina_id from public.recursos r where r.matricula_id = p_matricula
    union select a.disciplina_id from public.presencas p join public.aulas a on a.id = p.aula_id
           where p.matricula_id = p_matricula and p.estado in ('falta', 'falta_justificada')
  )
  select jsonb_build_object(
    'matricula', m.kangest_id,
    'disciplinas', coalesce((
      select jsonb_agg(jsonb_build_object('nome', d.nome, 'sigla', d.sigla,
                                          'com_exame', coalesce(pc.com_exame, false), 'nuclear', coalesce(pc.nuclear, false))
                       order by d.nome)
        from usadas u join public.disciplinas d on d.id = u.disciplina_id
        left join lateral (
          select pc.com_exame, pc.nuclear from public.plano_curricular pc
           where pc.classe_id = m.classe_id and pc.disciplina_id = d.id and (pc.curso_id is null or pc.curso_id = m.curso_id)
           order by pc.curso_id nulls last limit 1
        ) pc on true), '[]'::jsonb),
    'notas', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', d.nome, 'trimestre', n.trimestre, 'mac', n.mac, 'npp', n.npp, 'npt', n.npt)
                       order by d.nome, n.trimestre)
        from public.notas n join public.disciplinas d on d.id = n.disciplina_id
       where n.matricula_id = p_matricula and (n.mac is not null or n.npp is not null or n.npt is not null)), '[]'::jsonb),
    'exames', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', d.nome, 'nota', e.nota) order by d.nome)
        from public.exames e join public.disciplinas d on d.id = e.disciplina_id
       where e.matricula_id = p_matricula), '[]'::jsonb),
    'recursos', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', d.nome, 'nota', r.nota) order by d.nome)
        from public.recursos r join public.disciplinas d on d.id = r.disciplina_id
       where r.matricula_id = p_matricula), '[]'::jsonb),
    'faltas', coalesce((
      select jsonb_agg(jsonb_build_object('disciplina', f.disciplina, 'data', f.data, 'tipo', f.tipo, 'tempos', f.tempos, 'motivo', f.motivo)
                       order by f.data, f.disciplina)
        from faltas f), '[]'::jsonb))
  from m;
$$;
revoke all on function private.escola_pedagogico_da_matricula_json(uuid) from public, anon, authenticated;
