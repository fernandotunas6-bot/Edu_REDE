-- Gestão Escolar (Edu_REDE), fase 1: alunos e matrículas, propinas e tesouraria, turmas, disciplinas e professores,
-- notas, pautas e presenças. O mapa completo está em docs/GESTAO-ESCOLAR.md.
--
-- O que já existia fica e muda de papel:
--   physical_stores  (as lojas)        → as escolas / campus (turmas.escola_id, alunos.escola_id)
--   profiles         (as contas)       → as contas de alunos, encarregados, professores e equipa
--   staff_members    (os funcionários) → a ficha de funcionário de um professor (professores.staff_member_id)
--   security_audit_log                 → regista os pagamentos, as anulações e as notas mudadas depois de publicadas
--
-- Quem faz o quê:
--   admin                                 tudo
--   gestor com «escola_secretaria»        alunos, encarregados, matrículas, turmas, contas
--   gestor com «escola_tesouraria»        preços, cobranças, pagamentos e recibos, multas
--   gestor com «escola_pedagogico»        classes, cursos, disciplinas, plano curricular, professores, horários, notas
--   gestor com «escola_direccao»          vê tudo; abre, fecha e publica trimestres; isenções; fecho do ano
--   professor  (professores.profile_id)   as suas turmas: notas, sumários e faltas das disciplinas que dá
--   aluno      (alunos.profile_id)        os seus dados, notas publicadas, faltas, propinas e recibos
--   encarregado (encarregados.profile_id) o mesmo, para cada educando
--
-- As tabelas de referência (classes, disciplinas…) escrevem-se directamente, com as políticas abaixo. As de movimento
-- (matrículas, cobranças, pagamentos, notas, aulas e presenças) só pelas funções escola_*: o site não as escreve.
--
-- Avaliação (configurável por classe; ver docs/GESTAO-ESCOLAR.md, «Avaliação»):
--   MT  (média do trimestre) = média ponderada de MAC, NPP e NPT com os pesos da classe (por omissão 1, 1, 1)
--   MFD (média final da disciplina) = média das três MT, arredondada às unidades
--   CF  (classificação final) = MFD, ou, nas disciplinas com exame, MFD × (1 − peso) + exame × peso (peso 0,4)
--   aprovado = CF ≥ nota mínima da classe (5 em 10 no primário, 10 em 20 a partir da 7.ª)
--   transita = nenhuma negativa numa disciplina nuclear e no máximo «max_negativas» negativas
--
-- Reverter: drop das tabelas e funções escola_* abaixo e da tarefa «escola-multas» do cron; permission_keys() volta à
-- versão de 20261202230000.

-- ---------------------------------------------------------------------------------------------------------------
-- 0. Permissões novas
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.permission_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['manage_catalog','manage_orders','manage_settings','manage_users','manage_payments',
               'confirm_payments','view_reports','manage_marketing','manage_church_registry','manage_colporteurs',
               'manage_production','manage_staff','manage_finance','edit_reports','manage_store_stock',
               'view_store_dashboard','kangest_caixa','kangest_gestor','colportagem_missao',
               'escola_secretaria','escola_tesouraria','escola_pedagogico','escola_direccao'];
$$;

-- Verdadeiro se a conta tem pelo menos uma das permissões (o admin tem todas).
create or replace function private.escola_tem(p_keys text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from unnest(p_keys) k where private.has_permission(k));
$$;

create or replace function private.escola_exigir(p_keys text[])
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.escola_tem(p_keys) then
    raise exception 'Sem permissão para esta operação da escola.' using errcode = '42501';
  end if;
end $$;

-- Alguém da equipa da escola (lê a informação escolar toda).
create or replace function private.escola_equipa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.escola_tem(array['escola_secretaria','escola_tesouraria','escola_pedagogico','escola_direccao']);
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Configuração, numeração e anos lectivos
-- ---------------------------------------------------------------------------------------------------------------
create table public.escola_configuracoes (
  id boolean primary key default true check (id),
  nome_da_escola text not null default 'Colégio Adventista' check (length(btrim(nome_da_escola)) between 3 and 160),
  dia_de_vencimento smallint not null default 10 check (dia_de_vencimento between 1 and 28),
  multa_percentagem numeric(5,2) not null default 10 check (multa_percentagem between 0 and 100),
  multa_tolerancia_dias smallint not null default 0 check (multa_tolerancia_dias between 0 and 60),
  peso_exame numeric(4,3) not null default 0.4 check (peso_exame between 0 and 1),
  updated timestamptz not null default now()
);
comment on table public.escola_configuracoes is
  'Uma linha: o nome da escola, o dia de vencimento das propinas, a multa por atraso e o peso do exame na nota final.';
insert into public.escola_configuracoes default values;

-- Os números seguidos (processo do aluno, recibo), por série e por ano.
create table private.escola_contadores (
  serie text primary key,
  valor bigint not null default 0
);

create or replace function private.escola_proximo(p_serie text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into private.escola_contadores as c (serie, valor) values (p_serie, 1)
  on conflict (serie) do update set valor = c.valor + 1
  returning valor;
$$;

create table public.anos_lectivos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (nome ~ '^[0-9]{4}(/[0-9]{4})?$'),
  inicio date not null,
  fim date not null,
  activo boolean not null default false,
  created timestamptz not null default now(),
  constraint anos_lectivos_datas check (fim > inicio and fim <= inicio + 550)
);
comment on table public.anos_lectivos is 'Os anos lectivos (ex.: 2026/2027). Um só está activo: é o que o painel mostra por omissão.';
create unique index anos_lectivos_um_activo on public.anos_lectivos (activo) where activo;

create table public.trimestres (
  id uuid primary key default gen_random_uuid(),
  ano_lectivo_id uuid not null references public.anos_lectivos (id) on delete cascade,
  numero smallint not null check (numero between 1 and 3),
  inicio date,
  fim date,
  estado text not null default 'aberto' check (estado in ('aberto', 'fechado')),
  notas_publicadas boolean not null default false,
  unique (ano_lectivo_id, numero),
  constraint trimestres_datas check (fim is null or inicio is null or fim >= inicio)
);
comment on table public.trimestres is
  'Os três trimestres de cada ano. Fechado: ninguém lança notas. Publicado: alunos e encarregados vêem as notas.';

-- Cada ano novo nasce com os três trimestres.
create or replace function private.anos_lectivos_trimestres()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.trimestres (ano_lectivo_id, numero) select new.id, n from generate_series(1, 3) n
  on conflict do nothing;
  return new;
end $$;
create trigger anos_lectivos_trimestres after insert on public.anos_lectivos
  for each row execute function private.anos_lectivos_trimestres();

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Classes, cursos, disciplinas e plano curricular
-- ---------------------------------------------------------------------------------------------------------------
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(btrim(nome)) between 2 and 60),
  ordem smallint not null unique check (ordem between 0 and 20),
  ciclo text not null check (ciclo in ('pre_escolar', 'primario', 'i_ciclo', 'ii_ciclo')),
  nota_maxima smallint not null default 20 check (nota_maxima in (10, 20)),
  nota_minima numeric(4,2) not null default 10,
  peso_mac numeric(4,2) not null default 1 check (peso_mac >= 0),
  peso_npp numeric(4,2) not null default 1 check (peso_npp >= 0),
  peso_npt numeric(4,2) not null default 1 check (peso_npt >= 0),
  max_negativas smallint not null default 2 check (max_negativas between 0 and 20),
  constraint classes_nota_minima check (nota_minima > 0 and nota_minima <= nota_maxima),
  constraint classes_pesos check (peso_mac + peso_npp + peso_npt > 0)
);
comment on table public.classes is
  'As classes (Iniciação à 13.ª), com a escala das notas, os pesos de MAC/NPP/NPT e quantas negativas deixam transitar.';

insert into public.classes (nome, ordem, ciclo, nota_maxima, nota_minima, max_negativas) values
  ('Iniciação', 0, 'primario', 10, 5, 2),
  ('1.ª Classe', 1, 'primario', 10, 5, 2),
  ('2.ª Classe', 2, 'primario', 10, 5, 2),
  ('3.ª Classe', 3, 'primario', 10, 5, 2),
  ('4.ª Classe', 4, 'primario', 10, 5, 2),
  ('5.ª Classe', 5, 'primario', 10, 5, 2),
  ('6.ª Classe', 6, 'primario', 10, 5, 0),
  ('7.ª Classe', 7, 'i_ciclo', 20, 10, 2),
  ('8.ª Classe', 8, 'i_ciclo', 20, 10, 2),
  ('9.ª Classe', 9, 'i_ciclo', 20, 10, 0),
  ('10.ª Classe', 10, 'ii_ciclo', 20, 10, 2),
  ('11.ª Classe', 11, 'ii_ciclo', 20, 10, 2),
  ('12.ª Classe', 12, 'ii_ciclo', 20, 10, 0),
  ('13.ª Classe', 13, 'ii_ciclo', 20, 10, 0);

create table public.cursos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(btrim(nome)) between 3 and 120),
  sigla text not null default '' check (length(sigla) <= 12),
  activo boolean not null default true
);
comment on table public.cursos is 'Os cursos do II ciclo (ex.: Ciências Físicas e Biológicas). As classes até à 9.ª não têm curso.';

create table public.disciplinas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(btrim(nome)) between 2 and 80),
  sigla text not null default '' check (length(sigla) <= 12),
  activa boolean not null default true
);

insert into public.disciplinas (nome, sigla) values
  ('Língua Portuguesa', 'LP'),
  ('Matemática', 'MAT'),
  ('Estudo do Meio', 'EM'),
  ('Ciências da Natureza', 'CN'),
  ('História', 'HIST'),
  ('Geografia', 'GEO'),
  ('Educação Moral e Cívica', 'EMC'),
  ('Educação Manual e Plástica', 'EMP'),
  ('Educação Visual e Plástica', 'EVP'),
  ('Educação Musical', 'EMUS'),
  ('Educação Física', 'EF'),
  ('Língua Inglesa', 'ING'),
  ('Língua Francesa', 'FRA'),
  ('Física', 'FIS'),
  ('Química', 'QUIM'),
  ('Biologia', 'BIO'),
  ('Educação Religiosa', 'ER'),
  ('Empreendedorismo', 'EMPR'),
  ('Informática', 'TIC');

create table public.plano_curricular (
  id uuid primary key default gen_random_uuid(),
  classe_id uuid not null references public.classes (id) on delete cascade,
  curso_id uuid references public.cursos (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  carga_semanal smallint not null default 0 check (carga_semanal between 0 and 20),
  com_exame boolean not null default false,
  nuclear boolean not null default false,
  ordem smallint not null default 0 check (ordem between 0 and 99)
);
comment on table public.plano_curricular is
  'As disciplinas de cada classe (e curso). com_exame: a CF junta o exame. nuclear: uma negativa aqui não deixa transitar.';
create unique index plano_curricular_unico on public.plano_curricular
  (classe_id, coalesce(curso_id, '00000000-0000-0000-0000-000000000000'::uuid), disciplina_id);
create index plano_curricular_disciplina_idx on public.plano_curricular (disciplina_id);
create index plano_curricular_curso_idx on public.plano_curricular (curso_id);

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Professores, turmas, atribuições e horários
-- ---------------------------------------------------------------------------------------------------------------
create table public.professores (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  staff_member_id uuid unique references public.staff_members (id) on delete set null,
  nome text not null check (length(btrim(nome)) between 3 and 120),
  telefone text not null default '' check (telefone = '' or telefone ~ '^\+244 [0-9]{3} [0-9]{3} [0-9]{3}$'),
  email text not null default '' check (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  habilitacoes text not null default '' check (length(habilitacoes) <= 300),
  activo boolean not null default true,
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);
comment on table public.professores is 'Os professores. Com conta (profile_id), entram no painel e lançam notas e faltas das suas turmas.';

create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  ano_lectivo_id uuid not null references public.anos_lectivos (id) on delete restrict,
  escola_id text references public.physical_stores (id) on delete restrict,
  classe_id uuid not null references public.classes (id) on delete restrict,
  curso_id uuid references public.cursos (id) on delete restrict,
  nome text not null check (length(btrim(nome)) between 1 and 40),
  turno text not null default 'manha' check (turno in ('manha', 'tarde', 'noite')),
  sala text not null default '' check (length(sala) <= 40),
  capacidade smallint not null default 40 check (capacidade between 1 and 120),
  director_id uuid references public.professores (id) on delete set null,
  created timestamptz not null default now()
);
comment on table public.turmas is 'As turmas de cada ano lectivo. escola_id é a escola/campus (uma das physical_stores).';
create unique index turmas_nome_unico on public.turmas
  (ano_lectivo_id, coalesce(escola_id, ''), classe_id, coalesce(curso_id, '00000000-0000-0000-0000-000000000000'::uuid), nome);
create index turmas_classe_idx on public.turmas (classe_id);
create index turmas_curso_idx on public.turmas (curso_id);
create index turmas_escola_idx on public.turmas (escola_id);
create index turmas_director_idx on public.turmas (director_id);

create table public.atribuicoes (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  professor_id uuid not null references public.professores (id) on delete restrict,
  unique (turma_id, disciplina_id)
);
comment on table public.atribuicoes is 'Quem dá cada disciplina em cada turma.';
create index atribuicoes_professor_idx on public.atribuicoes (professor_id);
create index atribuicoes_disciplina_idx on public.atribuicoes (disciplina_id);

create table public.horarios (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  dia_semana smallint not null check (dia_semana between 1 and 6),
  inicio time not null,
  fim time not null,
  sala text not null default '' check (length(sala) <= 40),
  constraint horarios_horas check (fim > inicio)
);
comment on table public.horarios is 'O horário semanal de cada turma (1 = segunda-feira … 6 = sábado).';
create index horarios_turma_idx on public.horarios (turma_id, dia_semana);
create index horarios_disciplina_idx on public.horarios (disciplina_id);

-- Uma turma não tem duas aulas ao mesmo tempo, e um professor não está em duas turmas ao mesmo tempo.
create or replace function private.horarios_sem_sobreposicao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prof uuid;
  v_outra text;
begin
  if exists (
    select 1 from public.horarios h
    where h.turma_id = new.turma_id and h.dia_semana = new.dia_semana and h.id <> new.id
      and h.inicio < new.fim and new.inicio < h.fim
  ) then
    raise exception 'A turma já tem uma aula nesse dia a essa hora.' using errcode = '23P01';
  end if;

  select a.professor_id into v_prof from public.atribuicoes a
  where a.turma_id = new.turma_id and a.disciplina_id = new.disciplina_id;
  if v_prof is not null then
    select t.nome into v_outra
    from public.horarios h
    join public.atribuicoes a on a.turma_id = h.turma_id and a.disciplina_id = h.disciplina_id
    join public.turmas t on t.id = h.turma_id
    where a.professor_id = v_prof and h.id <> new.id and h.dia_semana = new.dia_semana
      and h.inicio < new.fim and new.inicio < h.fim
      and t.ano_lectivo_id = (select ano_lectivo_id from public.turmas where id = new.turma_id)
    limit 1;
    if v_outra is not null then
      raise exception 'O professor já tem aula na turma % a essa hora.', v_outra using errcode = '23P01';
    end if;
  end if;
  return new;
end $$;
create trigger horarios_sem_sobreposicao before insert or update on public.horarios
  for each row execute function private.horarios_sem_sobreposicao();

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Alunos e encarregados
-- ---------------------------------------------------------------------------------------------------------------
create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  numero_processo text not null default '' unique,
  profile_id uuid unique references public.profiles (id) on delete set null,
  escola_id text references public.physical_stores (id) on delete set null,
  nome text not null check (length(btrim(nome)) between 3 and 120),
  data_nascimento date check (data_nascimento > '1900-01-01'),
  sexo text check (sexo in ('M', 'F')),
  documento text not null default '' check (length(documento) <= 30),
  naturalidade text not null default '' check (length(naturalidade) <= 80),
  provincia text not null default '' check (length(provincia) <= 60),
  municipio text not null default '' check (length(municipio) <= 80),
  morada text not null default '' check (length(morada) <= 300),
  telefone text not null default '' check (telefone = '' or telefone ~ '^\+244 [0-9]{3} [0-9]{3} [0-9]{3}$'),
  email text not null default '' check (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  necessidades_especiais text not null default '' check (length(necessidades_especiais) <= 1000),
  observacoes text not null default '' check (length(observacoes) <= 2000),
  estado text not null default 'activo' check (estado in ('activo', 'suspenso', 'transferido', 'desistente', 'concluido')),
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  constraint alunos_numero_processo check (numero_processo ~ '^[0-9A-Za-z/-]{1,20}$')
);
comment on table public.alunos is 'A ficha de cada aluno. O número de processo é dado ao criar (ANO/00001) se não vier preenchido.';
create index alunos_escola_idx on public.alunos (escola_id);
create index alunos_nome_idx on public.alunos (lower(nome));

create or replace function private.alunos_antes_de_gravar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and btrim(coalesce(new.numero_processo, '')) = '' then
    new.numero_processo := to_char(current_date, 'YYYY') || '/'
      || lpad(private.escola_proximo('aluno-' || to_char(current_date, 'YYYY'))::text, 5, '0');
  end if;
  new.nome := btrim(new.nome);
  new.updated := now();
  return new;
end $$;
create trigger alunos_antes_de_gravar before insert or update on public.alunos
  for each row execute function private.alunos_antes_de_gravar();

create table public.encarregados (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  nome text not null check (length(btrim(nome)) between 3 and 120),
  telefone text not null check (telefone ~ '^\+244 [0-9]{3} [0-9]{3} [0-9]{3}$'),
  telefone_alternativo text not null default '' check (telefone_alternativo = '' or telefone_alternativo ~ '^\+244 [0-9]{3} [0-9]{3} [0-9]{3}$'),
  email text not null default '' check (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  documento text not null default '' check (length(documento) <= 30),
  profissao text not null default '' check (length(profissao) <= 80),
  morada text not null default '' check (length(morada) <= 300),
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);
comment on table public.encarregados is 'Os encarregados de educação. Com conta (profile_id), vêem notas, faltas e propinas dos educandos.';

create table public.aluno_encarregados (
  aluno_id uuid not null references public.alunos (id) on delete cascade,
  encarregado_id uuid not null references public.encarregados (id) on delete cascade,
  parentesco text not null default 'encarregado'
    check (parentesco in ('pai', 'mae', 'tutor', 'avo', 'tio', 'irmao', 'encarregado', 'outro')),
  principal boolean not null default false,
  primary key (aluno_id, encarregado_id)
);
create unique index aluno_encarregados_um_principal on public.aluno_encarregados (aluno_id) where principal;
create index aluno_encarregados_encarregado_idx on public.aluno_encarregados (encarregado_id);

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Matrículas, preços, cobranças e pagamentos
-- ---------------------------------------------------------------------------------------------------------------
create table public.precos (
  id uuid primary key default gen_random_uuid(),
  ano_lectivo_id uuid not null references public.anos_lectivos (id) on delete cascade,
  classe_id uuid not null references public.classes (id) on delete cascade,
  propina numeric(12,2) not null check (propina >= 0),
  taxa_matricula numeric(12,2) not null default 0 check (taxa_matricula >= 0),
  taxa_confirmacao numeric(12,2) not null default 0 check (taxa_confirmacao >= 0),
  unique (ano_lectivo_id, classe_id)
);
comment on table public.precos is 'A propina mensal e as taxas de matrícula e de confirmação de cada classe, por ano lectivo (em Kz).';
create index precos_classe_idx on public.precos (classe_id);

create table public.matriculas (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos (id) on delete restrict,
  ano_lectivo_id uuid not null references public.anos_lectivos (id) on delete restrict,
  turma_id uuid not null references public.turmas (id) on delete restrict,
  tipo text not null default 'matricula' check (tipo in ('matricula', 'confirmacao', 'transferencia')),
  estado text not null default 'activa' check (estado in ('activa', 'anulada', 'concluida')),
  desconto_percentagem numeric(5,2) not null default 0 check (desconto_percentagem between 0 and 100),
  motivo_desconto text not null default '' check (length(motivo_desconto) <= 200),
  data date not null default current_date,
  resultado text check (resultado in ('transita', 'nao_transita')),
  anulada_em timestamptz,
  motivo_anulacao text not null default '' check (length(motivo_anulacao) <= 300),
  criado_por uuid references public.profiles (id) on delete set null,
  created timestamptz not null default now()
);
comment on table public.matriculas is 'Uma matrícula por aluno e ano lectivo. Escreve-se só por escola_matricular / escola_anular_matricula / escola_mudar_turma.';
create unique index matriculas_uma_por_ano on public.matriculas (aluno_id, ano_lectivo_id) where estado <> 'anulada';
create index matriculas_turma_idx on public.matriculas (turma_id, estado);
create index matriculas_ano_idx on public.matriculas (ano_lectivo_id);
create index matriculas_criado_por_idx on public.matriculas (criado_por);

create table public.cobrancas (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos (id) on delete restrict,
  matricula_id uuid references public.matriculas (id) on delete restrict,
  tipo text not null check (tipo in ('matricula', 'confirmacao', 'propina', 'multa', 'uniforme', 'material', 'exame', 'outro')),
  mes date check (mes is null or extract(day from mes) = 1),
  descricao text not null check (length(btrim(descricao)) between 1 and 200),
  valor numeric(12,2) not null check (valor >= 0),
  valor_pago numeric(12,2) not null default 0,
  vencimento date not null,
  estado text not null default 'por_pagar' check (estado in ('por_pagar', 'parcial', 'paga', 'anulada', 'isenta')),
  motivo text not null default '' check (length(motivo) <= 300),
  multa_de uuid unique references public.cobrancas (id) on delete restrict,
  created timestamptz not null default now(),
  constraint cobrancas_pago check (valor_pago >= 0 and valor_pago <= valor)
);
comment on table public.cobrancas is
  'O que cada aluno deve: taxas, propinas mensais, multas e outros. O estado segue o valor pago (gatilho cobrancas_estado).';
create unique index cobrancas_propina_unica on public.cobrancas (matricula_id, mes) where tipo = 'propina' and estado <> 'anulada';
create index cobrancas_aluno_idx on public.cobrancas (aluno_id, estado, vencimento);
create index cobrancas_matricula_idx on public.cobrancas (matricula_id);
create index cobrancas_vencidas_idx on public.cobrancas (vencimento) where estado in ('por_pagar', 'parcial');

create or replace function private.cobrancas_estado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado not in ('anulada', 'isenta') then
    new.estado := case
      when new.valor = 0 then 'isenta'
      when new.valor_pago >= new.valor then 'paga'
      when new.valor_pago > 0 then 'parcial'
      else 'por_pagar'
    end;
  end if;
  return new;
end $$;
create trigger cobrancas_estado before insert or update on public.cobrancas
  for each row execute function private.cobrancas_estado();

create table public.pagamentos_escolares (
  id uuid primary key default gen_random_uuid(),
  recibo text not null unique,
  aluno_id uuid not null references public.alunos (id) on delete restrict,
  valor numeric(12,2) not null check (valor > 0),
  metodo text not null check (metodo in ('numerario', 'transferencia', 'multicaixa', 'tpa', 'deposito', 'outro')),
  referencia text not null default '' check (length(referencia) <= 80),
  escola_id text references public.physical_stores (id) on delete set null,
  origem text not null default 'site' check (origem in ('site', 'kangest')),
  observacoes text not null default '' check (length(observacoes) <= 500),
  recebido_por uuid references public.profiles (id) on delete set null,
  recebido_em timestamptz not null default now(),
  anulado boolean not null default false,
  anulado_em timestamptz,
  anulado_por uuid references public.profiles (id) on delete set null,
  motivo_anulacao text not null default '' check (length(motivo_anulacao) <= 300)
);
comment on table public.pagamentos_escolares is 'Os recibos da tesouraria (REC-ANO-000001). Anular não apaga: o recibo fica, marcado como anulado.';
create index pagamentos_escolares_aluno_idx on public.pagamentos_escolares (aluno_id, recebido_em desc);
create index pagamentos_escolares_dia_idx on public.pagamentos_escolares (recebido_em);
create index pagamentos_escolares_escola_idx on public.pagamentos_escolares (escola_id);
create index pagamentos_escolares_recebido_por_idx on public.pagamentos_escolares (recebido_por);
create index pagamentos_escolares_anulado_por_idx on public.pagamentos_escolares (anulado_por);

create table public.pagamento_cobrancas (
  pagamento_id uuid not null references public.pagamentos_escolares (id) on delete cascade,
  cobranca_id uuid not null references public.cobrancas (id) on delete restrict,
  valor numeric(12,2) not null check (valor > 0),
  primary key (pagamento_id, cobranca_id)
);
create index pagamento_cobrancas_cobranca_idx on public.pagamento_cobrancas (cobranca_id);

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Notas, exames, aulas e presenças
-- ---------------------------------------------------------------------------------------------------------------
create table public.notas (
  id uuid primary key default gen_random_uuid(),
  matricula_id uuid not null references public.matriculas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  trimestre smallint not null check (trimestre between 1 and 3),
  mac numeric(4,2) check (mac >= 0),
  npp numeric(4,2) check (npp >= 0),
  npt numeric(4,2) check (npt >= 0),
  observacao text not null default '' check (length(observacao) <= 300),
  lancado_por uuid references public.profiles (id) on delete set null,
  updated timestamptz not null default now(),
  unique (matricula_id, disciplina_id, trimestre)
);
comment on table public.notas is 'MAC, NPP e NPT de cada aluno, disciplina e trimestre. Escreve-se só por escola_lancar_notas.';
create index notas_disciplina_idx on public.notas (disciplina_id);
create index notas_lancado_por_idx on public.notas (lancado_por);

create table public.exames (
  matricula_id uuid not null references public.matriculas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  nota numeric(4,2) not null check (nota >= 0),
  lancado_por uuid references public.profiles (id) on delete set null,
  updated timestamptz not null default now(),
  primary key (matricula_id, disciplina_id)
);
create index exames_disciplina_idx on public.exames (disciplina_id);
create index exames_lancado_por_idx on public.exames (lancado_por);

create table public.aulas (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  disciplina_id uuid not null references public.disciplinas (id) on delete restrict,
  data date not null,
  tempo smallint not null default 1 check (tempo between 1 and 12),
  sumario text not null default '' check (length(sumario) <= 2000),
  professor_id uuid references public.professores (id) on delete set null,
  registado_por uuid references public.profiles (id) on delete set null,
  created timestamptz not null default now(),
  unique (turma_id, data, tempo)
);
comment on table public.aulas is 'O livro de ponto: cada aula dada, com o sumário. As faltas ficam em presencas.';
create index aulas_disciplina_idx on public.aulas (disciplina_id);
create index aulas_professor_idx on public.aulas (professor_id);
create index aulas_registado_por_idx on public.aulas (registado_por);

create table public.presencas (
  aula_id uuid not null references public.aulas (id) on delete cascade,
  matricula_id uuid not null references public.matriculas (id) on delete cascade,
  estado text not null default 'presente' check (estado in ('presente', 'falta', 'falta_justificada', 'atraso')),
  justificacao text not null default '' check (length(justificacao) <= 300),
  primary key (aula_id, matricula_id)
);
create index presencas_matricula_idx on public.presencas (matricula_id, estado);

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Quem vê o quê (funções das políticas)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.escola_professor()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.professores p where auth.uid() is not null and p.profile_id = auth.uid() and p.activo;
$$;

create or replace function private.escola_professor_da_turma(p_turma uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.turmas t where t.id = p_turma and t.director_id = private.escola_professor())
      or exists (select 1 from public.atribuicoes a where a.turma_id = p_turma and a.professor_id = private.escola_professor());
$$;

create or replace function private.escola_director_da_turma(p_turma uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.turmas t where t.id = p_turma and t.director_id = private.escola_professor());
$$;

create or replace function private.escola_da_disciplina(p_turma uuid, p_disciplina uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.atribuicoes a
    where a.turma_id = p_turma and a.disciplina_id = p_disciplina and a.professor_id = private.escola_professor()
  );
$$;

-- O aluno é a própria conta, ou um educando da conta.
create or replace function private.escola_aluno_meu(p_aluno uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.alunos a where a.id = p_aluno and a.profile_id = auth.uid())
    or exists (
      select 1 from public.aluno_encarregados ae join public.encarregados e on e.id = ae.encarregado_id
      where ae.aluno_id = p_aluno and e.profile_id = auth.uid()
    )
  );
$$;

create or replace function private.escola_professor_ve_aluno(p_aluno uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.matriculas m
    where m.aluno_id = p_aluno and m.estado = 'activa' and private.escola_professor_da_turma(m.turma_id)
  );
$$;

create or replace function private.escola_turma_visivel(p_turma uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.escola_equipa()
      or private.escola_professor_da_turma(p_turma)
      or exists (
        select 1 from public.matriculas m
        where m.turma_id = p_turma and m.estado <> 'anulada' and private.escola_aluno_meu(m.aluno_id)
      );
$$;

create or replace function private.escola_matricula_visivel(p_matricula uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.matriculas m
    where m.id = p_matricula
      and (private.escola_equipa() or private.escola_professor_da_turma(m.turma_id) or private.escola_aluno_meu(m.aluno_id))
  );
$$;

-- As notas de um trimestre: a equipa pedagógica e os professores da turma sempre; o aluno e o encarregado só publicadas.
create or replace function private.escola_nota_visivel(p_matricula uuid, p_trimestre int)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.matriculas m
    left join public.trimestres tr on tr.ano_lectivo_id = m.ano_lectivo_id and tr.numero = p_trimestre
    where m.id = p_matricula and (
      private.escola_tem(array['escola_secretaria','escola_pedagogico','escola_direccao'])
      or private.escola_professor_da_turma(m.turma_id)
      or (coalesce(tr.notas_publicadas, false) and private.escola_aluno_meu(m.aluno_id))
    )
  );
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 8. Privilégios e políticas
-- ---------------------------------------------------------------------------------------------------------------
revoke all on table public.escola_configuracoes, public.anos_lectivos, public.trimestres, public.classes, public.cursos,
  public.disciplinas, public.plano_curricular, public.professores, public.turmas, public.atribuicoes, public.horarios,
  public.alunos, public.encarregados, public.aluno_encarregados, public.precos, public.matriculas, public.cobrancas,
  public.pagamentos_escolares, public.pagamento_cobrancas, public.notas, public.exames, public.aulas, public.presencas
  from anon, authenticated;
revoke all on table private.escola_contadores from public, anon, authenticated;

-- Leitura (as políticas filtram as linhas)
grant select on public.escola_configuracoes, public.anos_lectivos, public.trimestres, public.classes, public.cursos,
  public.disciplinas, public.plano_curricular, public.professores, public.turmas, public.atribuicoes, public.horarios,
  public.alunos, public.encarregados, public.aluno_encarregados, public.precos, public.matriculas, public.cobrancas,
  public.pagamentos_escolares, public.pagamento_cobrancas, public.notas, public.exames, public.aulas, public.presencas
  to authenticated;
-- O site público mostra a oferta da escola (classes, cursos, disciplinas e anos lectivos).
grant select on public.anos_lectivos, public.classes, public.cursos, public.disciplinas to anon;
-- Escrita directa só nas tabelas de referência (as políticas dizem quem)
grant update on public.escola_configuracoes to authenticated;
grant insert, update, delete on public.anos_lectivos, public.classes, public.cursos, public.disciplinas,
  public.plano_curricular, public.professores, public.turmas, public.atribuicoes, public.horarios, public.alunos,
  public.encarregados, public.aluno_encarregados, public.precos
  to authenticated;
grant update (inicio, fim) on public.trimestres to authenticated;

alter table public.escola_configuracoes enable row level security;
alter table public.anos_lectivos enable row level security;
alter table public.trimestres enable row level security;
alter table public.classes enable row level security;
alter table public.cursos enable row level security;
alter table public.disciplinas enable row level security;
alter table public.plano_curricular enable row level security;
alter table public.professores enable row level security;
alter table public.turmas enable row level security;
alter table public.atribuicoes enable row level security;
alter table public.horarios enable row level security;
alter table public.alunos enable row level security;
alter table public.encarregados enable row level security;
alter table public.aluno_encarregados enable row level security;
alter table public.precos enable row level security;
alter table public.matriculas enable row level security;
alter table public.cobrancas enable row level security;
alter table public.pagamentos_escolares enable row level security;
alter table public.pagamento_cobrancas enable row level security;
alter table public.notas enable row level security;
alter table public.exames enable row level security;
alter table public.aulas enable row level security;
alter table public.presencas enable row level security;

-- Configuração: todas as contas lêem; a direcção muda.
create policy escola_configuracoes_ler on public.escola_configuracoes for select to authenticated using (true);
create policy escola_configuracoes_mudar on public.escola_configuracoes for update to authenticated
  using ((select private.escola_tem(array['escola_direccao']))) with check ((select private.escola_tem(array['escola_direccao'])));

-- Referência pública: todos lêem.
create policy anos_lectivos_ler on public.anos_lectivos for select to anon, authenticated using (true);
create policy classes_ler on public.classes for select to anon, authenticated using (true);
create policy cursos_ler on public.cursos for select to anon, authenticated using (true);
create policy disciplinas_ler on public.disciplinas for select to anon, authenticated using (true);
create policy plano_curricular_ler on public.plano_curricular for select to authenticated using (true);
create policy trimestres_ler on public.trimestres for select to authenticated using (true);
create policy precos_ler on public.precos for select to authenticated using (true);

-- Anos lectivos e trimestres: a direcção.
create policy anos_lectivos_inserir on public.anos_lectivos for insert to authenticated
  with check ((select private.escola_tem(array['escola_direccao'])));
create policy anos_lectivos_mudar on public.anos_lectivos for update to authenticated
  using ((select private.escola_tem(array['escola_direccao']))) with check ((select private.escola_tem(array['escola_direccao'])));
create policy anos_lectivos_apagar on public.anos_lectivos for delete to authenticated
  using ((select private.escola_tem(array['escola_direccao'])));
create policy trimestres_datas on public.trimestres for update to authenticated
  using ((select private.escola_tem(array['escola_direccao','escola_pedagogico'])))
  with check ((select private.escola_tem(array['escola_direccao','escola_pedagogico'])));

-- Plano de estudos: a área pedagógica.
create policy classes_gerir on public.classes for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));
create policy cursos_gerir on public.cursos for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));
create policy disciplinas_gerir on public.disciplinas for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));
create policy plano_curricular_gerir on public.plano_curricular for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));

-- Preços: a tesouraria e a direcção.
create policy precos_gerir on public.precos for all to authenticated
  using ((select private.escola_tem(array['escola_tesouraria','escola_direccao'])))
  with check ((select private.escola_tem(array['escola_tesouraria','escola_direccao'])));

-- Professores: a equipa lê todos; o professor lê a sua ficha; a área pedagógica gere.
create policy professores_ler on public.professores for select to authenticated
  using ((select private.escola_equipa()) or profile_id = (select auth.uid()));
create policy professores_gerir on public.professores for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));

-- Turmas, atribuições e horários: quem tem a ver com a turma lê; secretaria e pedagógico gerem.
create policy turmas_ler on public.turmas for select to authenticated using (private.escola_turma_visivel(id));
create policy turmas_gerir on public.turmas for all to authenticated
  using ((select private.escola_tem(array['escola_secretaria','escola_pedagogico'])))
  with check ((select private.escola_tem(array['escola_secretaria','escola_pedagogico'])));
create policy atribuicoes_ler on public.atribuicoes for select to authenticated using (private.escola_turma_visivel(turma_id));
create policy atribuicoes_gerir on public.atribuicoes for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));
create policy horarios_ler on public.horarios for select to authenticated using (private.escola_turma_visivel(turma_id));
create policy horarios_gerir on public.horarios for all to authenticated
  using ((select private.escola_tem(array['escola_pedagogico']))) with check ((select private.escola_tem(array['escola_pedagogico'])));

-- Alunos e encarregados: a equipa; o próprio e os encarregados; os professores dos alunos das suas turmas.
create policy alunos_ler on public.alunos for select to authenticated
  using ((select private.escola_equipa()) or private.escola_aluno_meu(id) or private.escola_professor_ve_aluno(id));
create policy alunos_gerir on public.alunos for all to authenticated
  using ((select private.escola_tem(array['escola_secretaria']))) with check ((select private.escola_tem(array['escola_secretaria'])));
create policy encarregados_ler on public.encarregados for select to authenticated
  using (
    (select private.escola_equipa()) or profile_id = (select auth.uid())
    or exists (select 1 from public.aluno_encarregados ae where ae.encarregado_id = id and private.escola_professor_ve_aluno(ae.aluno_id))
  );
create policy encarregados_gerir on public.encarregados for all to authenticated
  using ((select private.escola_tem(array['escola_secretaria']))) with check ((select private.escola_tem(array['escola_secretaria'])));
create policy aluno_encarregados_ler on public.aluno_encarregados for select to authenticated
  using ((select private.escola_equipa()) or private.escola_aluno_meu(aluno_id) or private.escola_professor_ve_aluno(aluno_id));
create policy aluno_encarregados_gerir on public.aluno_encarregados for all to authenticated
  using ((select private.escola_tem(array['escola_secretaria']))) with check ((select private.escola_tem(array['escola_secretaria'])));

-- Movimento: só leitura (escreve-se pelas funções escola_*).
create policy matriculas_ler on public.matriculas for select to authenticated
  using ((select private.escola_equipa()) or private.escola_professor_da_turma(turma_id) or private.escola_aluno_meu(aluno_id));
create policy cobrancas_ler on public.cobrancas for select to authenticated
  using ((select private.escola_tem(array['escola_secretaria','escola_tesouraria','escola_direccao'])) or private.escola_aluno_meu(aluno_id));
create policy pagamentos_escolares_ler on public.pagamentos_escolares for select to authenticated
  using ((select private.escola_tem(array['escola_secretaria','escola_tesouraria','escola_direccao'])) or private.escola_aluno_meu(aluno_id));
create policy pagamento_cobrancas_ler on public.pagamento_cobrancas for select to authenticated
  using (
    (select private.escola_tem(array['escola_secretaria','escola_tesouraria','escola_direccao']))
    or exists (select 1 from public.pagamentos_escolares p where p.id = pagamento_id and private.escola_aluno_meu(p.aluno_id))
  );
create policy notas_ler on public.notas for select to authenticated
  using (private.escola_nota_visivel(matricula_id, trimestre));
create policy exames_ler on public.exames for select to authenticated
  using (private.escola_nota_visivel(matricula_id, 3));
create policy aulas_ler on public.aulas for select to authenticated using (private.escola_turma_visivel(turma_id));
create policy presencas_ler on public.presencas for select to authenticated
  using (private.escola_matricula_visivel(matricula_id));

-- ---------------------------------------------------------------------------------------------------------------
-- 9. Cálculo das notas
-- ---------------------------------------------------------------------------------------------------------------

-- Uma nota que veio do site: vazio é «por lançar»; fora de 0..máximo ou com mais de duas casas decimais é recusada.
create or replace function private.escola_nota(p_valor jsonb, p_maxima int)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v numeric;
begin
  if p_valor is null or jsonb_typeof(p_valor) = 'null' or btrim(p_valor #>> '{}') = '' then
    return null;
  end if;
  begin
    v := (p_valor #>> '{}')::numeric;
  exception when others then
    raise exception 'Nota inválida: «%».', p_valor #>> '{}';
  end;
  if v < 0 or v > p_maxima or v <> round(v, 2) then
    raise exception 'A nota % está fora da escala (0 a %).', v, p_maxima;
  end if;
  return v;
end $$;

-- A média do trimestre com os pesos da classe; nula enquanto faltar uma componente com peso.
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
      / (c.peso_mac + c.peso_npp + c.peso_npt), 2)
  end
  from public.classes c where c.id = p_classe;
$$;

-- As disciplinas de uma turma: as do plano da classe (e do curso) e as que têm professor atribuído.
create or replace function private.escola_disciplinas_da_turma(p_turma uuid)
returns table (disciplina_id uuid, disciplina text, ordem int, com_exame boolean, nuclear boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with t as (select * from public.turmas where id = p_turma),
  ids as (
    select pc.disciplina_id from public.plano_curricular pc, t
    where pc.classe_id = t.classe_id and (pc.curso_id is null or pc.curso_id = t.curso_id)
    union
    select a.disciplina_id from public.atribuicoes a where a.turma_id = p_turma
  )
  select d.id, d.nome, coalesce(p.ordem, 999)::int, coalesce(p.com_exame, false), coalesce(p.nuclear, false)
  from ids
  join public.disciplinas d on d.id = ids.disciplina_id
  left join lateral (
    select pc.ordem, pc.com_exame, pc.nuclear from public.plano_curricular pc, t
    where pc.classe_id = t.classe_id and pc.disciplina_id = d.id and (pc.curso_id is null or pc.curso_id = t.curso_id)
    order by pc.curso_id nulls last
    limit 1
  ) p on true
  order by 3, 2;
$$;

-- As notas de uma matrícula, disciplina a disciplina. p_so_publicadas: só os trimestres publicados (vista do aluno).
create or replace function private.escola_notas_da_matricula(p_matricula uuid, p_so_publicadas boolean)
returns table (
  disciplina_id uuid, disciplina text, ordem int, com_exame boolean, nuclear boolean,
  mt1 numeric, mt2 numeric, mt3 numeric, mfd numeric, exame numeric, cf numeric, aprovado boolean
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
  c as (select c.* from public.classes c join m on c.id = m.classe_id),
  cfg as (select peso_exame from public.escola_configuracoes where id),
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
        where e.matricula_id = p_matricula and e.disciplina_id = d.disciplina_id and exists (select 1 from pub where pub.numero = 3)) as exame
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
  )
  select f.disciplina_id, f.disciplina, f.ordem, f.com_exame, f.nuclear, f.mt1, f.mt2, f.mt3,
    round(f.mfd_exacta, 0) as mfd,
    f.exame,
    case
      when f.mfd_exacta is null then null
      when not f.com_exame then round(f.mfd_exacta, 0)
      when f.exame is null then null
      else round(f.mfd_exacta * (1 - cfg.peso_exame) + f.exame * cfg.peso_exame, 0)
    end as cf,
    case
      when f.mfd_exacta is null then null
      when not f.com_exame then round(f.mfd_exacta, 0) >= c.nota_minima
      when f.exame is null then null
      else round(f.mfd_exacta * (1 - cfg.peso_exame) + f.exame * cfg.peso_exame, 0) >= c.nota_minima
    end as aprovado
  from f cross join c cross join cfg
  order by f.ordem, f.disciplina;
$$;

-- A situação no fim do ano: «transita», «nao_transita», «incompleto» (falta alguma CF) ou «sem_disciplinas».
create or replace function private.escola_resultado(p_matricula uuid, p_so_publicadas boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with n as (select * from private.escola_notas_da_matricula(p_matricula, p_so_publicadas)),
  c as (
    select c.max_negativas from public.matriculas m
    join public.turmas t on t.id = m.turma_id join public.classes c on c.id = t.classe_id
    where m.id = p_matricula
  )
  select jsonb_build_object(
    'situacao', case
      when (select count(*) from n) = 0 then 'sem_disciplinas'
      when exists (select 1 from n where n.cf is null) then 'incompleto'
      when exists (select 1 from n where not n.aprovado and n.nuclear)
        or (select count(*) from n where not n.aprovado) > (select max_negativas from c) then 'nao_transita'
      else 'transita'
    end,
    'negativas', (select count(*) from n where n.aprovado = false),
    'media', (select round(avg(n.cf), 1) from n where n.cf is not null)
  );
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 10. Secretaria: matrículas e contas
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_matricular(
  p_aluno uuid,
  p_turma uuid,
  p_tipo text default 'matricula',
  p_desconto numeric default 0,
  p_motivo_desconto text default '',
  p_data date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aluno public.alunos%rowtype;
  v_turma public.turmas%rowtype;
  v_ano public.anos_lectivos%rowtype;
  v_preco public.precos%rowtype;
  v_cfg public.escola_configuracoes%rowtype;
  v_classe text;
  v_ocupados int;
  v_id uuid;
  v_mes date;
  v_taxa numeric;
  v_data date := coalesce(p_data, current_date);
  v_meses constant text[] := array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto',
                                    'setembro','outubro','novembro','dezembro'];
begin
  perform private.escola_exigir(array['escola_secretaria']);
  if p_tipo is null or p_tipo not in ('matricula', 'confirmacao', 'transferencia') then
    raise exception 'Tipo de matrícula inválido.';
  end if;
  if p_desconto is null or p_desconto < 0 or p_desconto > 100 then
    raise exception 'O desconto vai de 0 a 100%%.';
  end if;
  if p_desconto > 0 and btrim(coalesce(p_motivo_desconto, '')) = '' then
    raise exception 'Diga o motivo do desconto (bolsa, irmãos, filho de funcionário…).';
  end if;

  select * into v_aluno from public.alunos where id = p_aluno for update;
  if not found then raise exception 'Aluno não encontrado.'; end if;
  if v_aluno.estado = 'concluido' then
    raise exception '% já concluiu os estudos: não se matricula de novo.', v_aluno.nome;
  end if;

  select * into v_turma from public.turmas where id = p_turma for update;
  if not found then raise exception 'Turma não encontrada.'; end if;
  select * into v_ano from public.anos_lectivos where id = v_turma.ano_lectivo_id;
  if v_data > v_ano.fim then
    raise exception 'O ano lectivo % já terminou.', v_ano.nome;
  end if;

  if exists (
    select 1 from public.matriculas m
    where m.aluno_id = p_aluno and m.ano_lectivo_id = v_ano.id and m.estado <> 'anulada'
  ) then
    raise exception '% já está matriculado(a) em %.', v_aluno.nome, v_ano.nome;
  end if;

  select count(*) into v_ocupados from public.matriculas m where m.turma_id = p_turma and m.estado = 'activa';
  if v_ocupados >= v_turma.capacidade then
    raise exception 'A turma % está cheia (% lugares).', v_turma.nome, v_turma.capacidade;
  end if;

  select * into v_preco from public.precos where ano_lectivo_id = v_ano.id and classe_id = v_turma.classe_id;
  if not found then
    select nome into v_classe from public.classes where id = v_turma.classe_id;
    raise exception 'Falta a tabela de preços da % para %: preencha-a em Tesouraria → Preços.', v_classe, v_ano.nome;
  end if;
  select * into v_cfg from public.escola_configuracoes where id;

  insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id, tipo, desconto_percentagem, motivo_desconto, data, criado_por)
  values (p_aluno, v_ano.id, p_turma, p_tipo, p_desconto, btrim(coalesce(p_motivo_desconto, '')), v_data, auth.uid())
  returning id into v_id;

  -- A taxa: a confirmação (quem continua) ou a matrícula (quem entra, também por transferência). Sem desconto.
  v_taxa := case p_tipo when 'confirmacao' then v_preco.taxa_confirmacao else v_preco.taxa_matricula end;
  if v_taxa > 0 then
    insert into public.cobrancas (aluno_id, matricula_id, tipo, descricao, valor, vencimento)
    values (p_aluno, v_id, case p_tipo when 'confirmacao' then 'confirmacao' else 'matricula' end,
            case p_tipo when 'confirmacao' then 'Confirmação de matrícula ' else 'Matrícula ' end || v_ano.nome,
            v_taxa, v_data);
  end if;

  -- As propinas: do mês da matrícula (ou do início do ano) ao último mês do ano, com o desconto.
  v_mes := date_trunc('month', greatest(v_data, v_ano.inicio))::date;
  while v_mes <= date_trunc('month', v_ano.fim)::date loop
    insert into public.cobrancas (aluno_id, matricula_id, tipo, mes, descricao, valor, vencimento)
    values (p_aluno, v_id, 'propina', v_mes,
            'Propina de ' || v_meses[extract(month from v_mes)::int] || ' de ' || extract(year from v_mes)::int,
            round(v_preco.propina * (100 - p_desconto) / 100, 2),
            greatest(v_mes + (v_cfg.dia_de_vencimento - 1), v_data));
    v_mes := (v_mes + interval '1 month')::date;
  end loop;

  update public.alunos set estado = 'activo' where id = p_aluno and estado <> 'activo';

  perform private.audit_write('matriculas', v_id::text, 'insert',
    'Matrícula de ' || v_aluno.nome || ' (' || v_aluno.numero_processo || ') na turma ' || v_turma.nome || ', ' || v_ano.nome,
    jsonb_build_object('tipo', p_tipo, 'desconto', p_desconto, 'turma', p_turma), false);
  return v_id;
end $$;

-- Anular: a matrícula e as cobranças ainda sem nenhum pagamento. As que têm pagamentos ficam (a tesouraria resolve).
create or replace function public.escola_anular_matricula(p_matricula uuid, p_motivo text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.matriculas%rowtype;
  v_n int;
begin
  perform private.escola_exigir(array['escola_secretaria']);
  if length(btrim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Diga o motivo da anulação.';
  end if;
  select * into v_m from public.matriculas where id = p_matricula for update;
  if not found then raise exception 'Matrícula não encontrada.'; end if;
  if v_m.estado <> 'activa' then raise exception 'Só se anula uma matrícula activa.'; end if;

  update public.matriculas set estado = 'anulada', anulada_em = now(), motivo_anulacao = left(btrim(p_motivo), 300)
  where id = p_matricula;
  update public.cobrancas set estado = 'anulada', motivo = left('Matrícula anulada: ' || btrim(p_motivo), 300)
  where matricula_id = p_matricula and estado = 'por_pagar' and valor_pago = 0;
  get diagnostics v_n = row_count;

  perform private.audit_write('matriculas', p_matricula::text, 'update', 'Matrícula anulada: ' || left(btrim(p_motivo), 200),
    jsonb_build_object('cobrancas_anuladas', v_n), false);
  return v_n;
end $$;

-- Mudar de turma no mesmo ano e na mesma classe (outra classe: anular e matricular de novo).
create or replace function public.escola_mudar_turma(p_matricula uuid, p_turma uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.matriculas%rowtype;
  v_de public.turmas%rowtype;
  v_para public.turmas%rowtype;
begin
  perform private.escola_exigir(array['escola_secretaria']);
  select * into v_m from public.matriculas where id = p_matricula for update;
  if not found or v_m.estado <> 'activa' then raise exception 'Matrícula activa não encontrada.'; end if;
  select * into v_de from public.turmas where id = v_m.turma_id;
  select * into v_para from public.turmas where id = p_turma for update;
  if not found then raise exception 'Turma não encontrada.'; end if;
  if v_para.id = v_de.id then return; end if;
  if v_para.ano_lectivo_id <> v_de.ano_lectivo_id or v_para.classe_id <> v_de.classe_id
     or v_para.curso_id is distinct from v_de.curso_id then
    raise exception 'Só se muda para uma turma do mesmo ano, classe e curso.';
  end if;
  if (select count(*) from public.matriculas m where m.turma_id = p_turma and m.estado = 'activa') >= v_para.capacidade then
    raise exception 'A turma % está cheia (% lugares).', v_para.nome, v_para.capacidade;
  end if;
  update public.matriculas set turma_id = p_turma where id = p_matricula;
  perform private.audit_write('matriculas', p_matricula::text, 'update',
    'Mudou da turma ' || v_de.nome || ' para a ' || v_para.nome, jsonb_build_object('de', v_de.id, 'para', v_para.id), false);
end $$;

-- Ligar (ou desligar, com p_email vazio) a conta do site a um aluno, encarregado ou professor.
create or replace function public.escola_ligar_conta(p_tipo text, p_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if p_tipo = 'professor' then
    perform private.escola_exigir(array['escola_pedagogico','escola_secretaria']);
  elsif p_tipo in ('aluno', 'encarregado') then
    perform private.escola_exigir(array['escola_secretaria']);
  else
    raise exception 'Tipo inválido: aluno, encarregado ou professor.';
  end if;

  if v_email <> '' then
    select p.id into v_profile from public.profiles p where lower(p.email) = v_email;
    if v_profile is null then
      raise exception 'Ainda não há conta com o email %: a pessoa cria-a no site e depois liga-se aqui.', v_email;
    end if;
  end if;

  begin
    if p_tipo = 'aluno' then
      update public.alunos set profile_id = v_profile where id = p_id;
    elsif p_tipo = 'encarregado' then
      update public.encarregados set profile_id = v_profile, updated = now() where id = p_id;
    else
      update public.professores set profile_id = v_profile, updated = now() where id = p_id;
    end if;
  exception when unique_violation then
    raise exception 'Esta conta já está ligada a outro %.', p_tipo;
  end;
  if not found then raise exception 'Ficha não encontrada.'; end if;

  perform private.audit_write(case p_tipo when 'aluno' then 'alunos' when 'encarregado' then 'encarregados' else 'professores' end,
    p_id::text, 'update', case when v_profile is null then 'Conta do site desligada' else 'Conta do site ligada: ' || v_email end,
    jsonb_build_object('profile_id', v_profile), false);
  return v_profile;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 11. Tesouraria
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_registar_pagamento(
  p_aluno uuid,
  p_valor numeric,
  p_metodo text,
  p_referencia text default '',
  p_cobrancas uuid[] default null,
  p_escola text default null,
  p_observacoes text default '',
  p_origem text default 'site'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aluno public.alunos%rowtype;
  v_ref text := btrim(coalesce(p_referencia, ''));
  v_resta numeric := p_valor;
  v_divida numeric;
  v_id uuid;
  v_recibo text;
  v_ano text := to_char(current_date, 'YYYY');
  v_parte numeric;
  v_aplicado jsonb := '[]'::jsonb;
  v_outro text;
  r record;
begin
  perform private.escola_exigir(array['escola_tesouraria']);
  if p_valor is null or p_valor <= 0 or p_valor <> round(p_valor, 2) then
    raise exception 'O valor tem de ser maior do que zero, com no máximo duas casas decimais.';
  end if;
  if p_metodo is null or p_metodo not in ('numerario', 'transferencia', 'multicaixa', 'tpa', 'deposito', 'outro') then
    raise exception 'Forma de pagamento inválida.';
  end if;
  if p_origem not in ('site', 'kangest') then raise exception 'Origem inválida.'; end if;
  if p_metodo in ('transferencia', 'deposito', 'multicaixa') and v_ref = '' then
    raise exception 'Indique a referência do comprovativo.';
  end if;
  if v_ref <> '' then
    select p.recibo into v_outro from public.pagamentos_escolares p
    where not p.anulado and p.metodo = p_metodo and lower(p.referencia) = lower(v_ref) limit 1;
    if v_outro is not null then
      raise exception 'A referência % já foi usada no recibo %.', v_ref, v_outro;
    end if;
  end if;

  select * into v_aluno from public.alunos where id = p_aluno for update;
  if not found then raise exception 'Aluno não encontrado.'; end if;

  if p_cobrancas is not null and exists (
    select 1 from unnest(p_cobrancas) c(id)
    where not exists (
      select 1 from public.cobrancas x where x.id = c.id and x.aluno_id = p_aluno and x.estado in ('por_pagar', 'parcial')
    )
  ) then
    raise exception 'Há cobranças escolhidas que não são deste aluno ou já não estão em dívida.';
  end if;

  select coalesce(sum(c.valor - c.valor_pago), 0) into v_divida
  from public.cobrancas c
  where c.aluno_id = p_aluno and c.estado in ('por_pagar', 'parcial') and (p_cobrancas is null or c.id = any (p_cobrancas));
  if v_divida = 0 then
    raise exception '% não tem nada em dívida.', v_aluno.nome;
  end if;
  if p_valor > v_divida then
    raise exception 'O valor (% Kz) é maior do que a dívida escolhida (% Kz).', p_valor, v_divida;
  end if;

  v_recibo := 'REC-' || v_ano || '-' || lpad(private.escola_proximo('recibo-' || v_ano)::text, 6, '0');
  insert into public.pagamentos_escolares (recibo, aluno_id, valor, metodo, referencia, escola_id, origem, observacoes, recebido_por)
  values (v_recibo, p_aluno, p_valor, p_metodo, v_ref, coalesce(p_escola, v_aluno.escola_id), p_origem,
          left(btrim(coalesce(p_observacoes, '')), 500), auth.uid())
  returning id into v_id;

  -- Paga primeiro o que venceu primeiro.
  for r in
    select c.id, c.descricao, c.valor - c.valor_pago as falta
    from public.cobrancas c
    where c.aluno_id = p_aluno and c.estado in ('por_pagar', 'parcial') and (p_cobrancas is null or c.id = any (p_cobrancas))
    order by c.vencimento, c.created, c.id
    for update
  loop
    exit when v_resta <= 0;
    v_parte := least(v_resta, r.falta);
    insert into public.pagamento_cobrancas (pagamento_id, cobranca_id, valor) values (v_id, r.id, v_parte);
    update public.cobrancas set valor_pago = valor_pago + v_parte where id = r.id;
    v_resta := v_resta - v_parte;
    v_aplicado := v_aplicado || jsonb_build_object('cobranca_id', r.id, 'descricao', r.descricao, 'valor', v_parte);
  end loop;

  perform private.audit_write('pagamentos_escolares', v_id::text, 'insert',
    'Recibo ' || v_recibo || ': ' || p_valor || ' Kz de ' || v_aluno.nome || ' (' || p_metodo || ')',
    jsonb_build_object('valor', p_valor, 'metodo', p_metodo, 'referencia', v_ref, 'aplicado', v_aplicado), false);

  return jsonb_build_object('id', v_id, 'recibo', v_recibo, 'valor', p_valor, 'aplicado', v_aplicado,
    'divida_restante', v_divida - p_valor);
end $$;

create or replace function public.escola_anular_pagamento(p_pagamento uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.pagamentos_escolares%rowtype;
begin
  perform private.escola_exigir(array['escola_tesouraria']);
  if length(btrim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Diga o motivo da anulação.';
  end if;
  select * into v_p from public.pagamentos_escolares where id = p_pagamento for update;
  if not found then raise exception 'Recibo não encontrado.'; end if;
  if v_p.anulado then raise exception 'O recibo % já está anulado.', v_p.recibo; end if;

  update public.cobrancas c set valor_pago = c.valor_pago - pc.valor
  from public.pagamento_cobrancas pc
  where pc.pagamento_id = p_pagamento and pc.cobranca_id = c.id;

  update public.pagamentos_escolares
  set anulado = true, anulado_em = now(), anulado_por = auth.uid(), motivo_anulacao = left(btrim(p_motivo), 300)
  where id = p_pagamento;

  perform private.audit_write('pagamentos_escolares', p_pagamento::text, 'update',
    'Recibo ' || v_p.recibo || ' anulado (' || v_p.valor || ' Kz): ' || left(btrim(p_motivo), 200),
    jsonb_build_object('valor', v_p.valor), true);
end $$;

-- Uniforme, material, exame ou outra cobrança fora das propinas.
create or replace function public.escola_lancar_cobranca(
  p_aluno uuid,
  p_tipo text,
  p_descricao text,
  p_valor numeric,
  p_vencimento date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_m uuid;
begin
  perform private.escola_exigir(array['escola_tesouraria']);
  if p_tipo is null or p_tipo not in ('uniforme', 'material', 'exame', 'outro') then
    raise exception 'Tipo inválido: uniforme, material, exame ou outro.';
  end if;
  if p_valor is null or p_valor <= 0 or p_valor <> round(p_valor, 2) then
    raise exception 'O valor tem de ser maior do que zero, com no máximo duas casas decimais.';
  end if;
  if not exists (select 1 from public.alunos where id = p_aluno) then raise exception 'Aluno não encontrado.'; end if;
  select m.id into v_m from public.matriculas m
  join public.anos_lectivos y on y.id = m.ano_lectivo_id
  where m.aluno_id = p_aluno and m.estado = 'activa' order by y.inicio desc limit 1;

  insert into public.cobrancas (aluno_id, matricula_id, tipo, descricao, valor, vencimento)
  values (p_aluno, v_m, p_tipo, left(btrim(p_descricao), 200), p_valor, coalesce(p_vencimento, current_date))
  returning id into v_id;
  return v_id;
end $$;

-- Isentar (perdoar) uma cobrança ainda sem pagamentos: a direcção, com motivo.
create or replace function public.escola_isentar_cobranca(p_cobranca uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.cobrancas%rowtype;
begin
  perform private.escola_exigir(array['escola_direccao']);
  if length(btrim(coalesce(p_motivo, ''))) < 5 then raise exception 'Diga o motivo da isenção.'; end if;
  select * into v_c from public.cobrancas where id = p_cobranca for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if v_c.estado <> 'por_pagar' or v_c.valor_pago > 0 then
    raise exception 'Só se isenta uma cobrança por pagar e sem pagamentos.';
  end if;
  update public.cobrancas set estado = 'isenta', motivo = left(btrim(p_motivo), 300) where id = p_cobranca;
  perform private.audit_write('cobrancas', p_cobranca::text, 'update',
    'Isenção: ' || v_c.descricao || ' (' || v_c.valor || ' Kz): ' || left(btrim(p_motivo), 200),
    jsonb_build_object('valor', v_c.valor), true);
end $$;

-- A multa por atraso: uma por propina vencida e ainda por pagar (o agendador corre-a todos os dias).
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
    and c.vencimento + v_cfg.multa_tolerancia_dias < p_data
    and round(c.valor * v_cfg.multa_percentagem / 100, 2) > 0
    and not exists (select 1 from public.cobrancas m where m.multa_de = c.id)
  on conflict (multa_de) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function private.escola_aplicar_multas(date) from public, anon, authenticated;

create or replace function public.escola_aplicar_multas(p_data date default current_date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.escola_exigir(array['escola_tesouraria']);
  return private.escola_aplicar_multas(coalesce(p_data, current_date));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 12. Pedagógico: notas, exames, trimestres, aulas e faltas
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.escola_lancar_notas(p_turma uuid, p_disciplina uuid, p_trimestre int, p_notas jsonb)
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
begin
  if not (private.escola_tem(array['escola_pedagogico']) or private.escola_da_disciplina(p_turma, p_disciplina)) then
    raise exception 'Sem permissão: só o professor desta disciplina nesta turma ou a área pedagógica.' using errcode = '42501';
  end if;
  select * into v_turma from public.turmas where id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;
  if not exists (select 1 from private.escola_disciplinas_da_turma(p_turma) d where d.disciplina_id = p_disciplina) then
    raise exception 'Esta disciplina não faz parte da turma.';
  end if;
  select * into v_classe from public.classes where id = v_turma.classe_id;
  select * into v_tri from public.trimestres where ano_lectivo_id = v_turma.ano_lectivo_id and numero = p_trimestre;
  if not found then raise exception 'Trimestre inválido.'; end if;
  if v_tri.estado <> 'aberto' then
    raise exception 'O %.º trimestre está fechado: peça à direcção para o reabrir.', p_trimestre;
  end if;
  if p_notas is null or jsonb_typeof(p_notas) <> 'array' then raise exception 'Lista de notas inválida.'; end if;

  for e in select value from jsonb_array_elements(p_notas) loop
    begin
      v_mat := (e ->> 'matricula_id')::uuid;
    exception when others then
      raise exception 'Matrícula inválida na lista de notas.';
    end;
    if not exists (select 1 from public.matriculas m where m.id = v_mat and m.turma_id = p_turma and m.estado = 'activa') then
      raise exception 'Há um aluno na lista que não pertence a esta turma.';
    end if;
    insert into public.notas (matricula_id, disciplina_id, trimestre, mac, npp, npt, observacao, lancado_por, updated)
    values (v_mat, p_disciplina, p_trimestre,
            private.escola_nota(e -> 'mac', v_classe.nota_maxima),
            private.escola_nota(e -> 'npp', v_classe.nota_maxima),
            private.escola_nota(e -> 'npt', v_classe.nota_maxima),
            left(btrim(coalesce(e ->> 'observacao', '')), 300), auth.uid(), now())
    on conflict (matricula_id, disciplina_id, trimestre) do update set
      mac = excluded.mac, npp = excluded.npp, npt = excluded.npt, observacao = excluded.observacao,
      lancado_por = excluded.lancado_por, updated = now();
    v_n := v_n + 1;
  end loop;

  if v_tri.notas_publicadas and v_n > 0 then
    perform private.audit_write('notas', p_turma::text, 'update',
      'Notas do ' || p_trimestre || '.º trimestre mudadas depois de publicadas (turma ' || v_turma.nome || ')',
      jsonb_build_object('disciplina', p_disciplina, 'alunos', v_n), true);
  end if;
  return v_n;
end $$;

create or replace function public.escola_lancar_exames(p_turma uuid, p_disciplina uuid, p_notas jsonb)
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
  v_nota numeric;
begin
  if not (private.escola_tem(array['escola_pedagogico']) or private.escola_da_disciplina(p_turma, p_disciplina)) then
    raise exception 'Sem permissão: só o professor desta disciplina nesta turma ou a área pedagógica.' using errcode = '42501';
  end if;
  select * into v_turma from public.turmas where id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;
  if not exists (
    select 1 from private.escola_disciplinas_da_turma(p_turma) d where d.disciplina_id = p_disciplina and d.com_exame
  ) then
    raise exception 'Esta disciplina não tem exame nesta classe (Plano curricular).';
  end if;
  select * into v_classe from public.classes where id = v_turma.classe_id;
  select * into v_tri from public.trimestres where ano_lectivo_id = v_turma.ano_lectivo_id and numero = 3;
  if v_tri.estado <> 'aberto' then
    raise exception 'O 3.º trimestre está fechado: peça à direcção para o reabrir.';
  end if;
  if p_notas is null or jsonb_typeof(p_notas) <> 'array' then raise exception 'Lista de notas inválida.'; end if;

  for e in select value from jsonb_array_elements(p_notas) loop
    begin
      v_mat := (e ->> 'matricula_id')::uuid;
    exception when others then
      raise exception 'Matrícula inválida na lista de exames.';
    end;
    if not exists (select 1 from public.matriculas m where m.id = v_mat and m.turma_id = p_turma and m.estado = 'activa') then
      raise exception 'Há um aluno na lista que não pertence a esta turma.';
    end if;
    v_nota := private.escola_nota(e -> 'nota', v_classe.nota_maxima);
    if v_nota is null then
      delete from public.exames where matricula_id = v_mat and disciplina_id = p_disciplina;
    else
      insert into public.exames (matricula_id, disciplina_id, nota, lancado_por, updated)
      values (v_mat, p_disciplina, v_nota, auth.uid(), now())
      on conflict (matricula_id, disciplina_id) do update set nota = excluded.nota, lancado_por = excluded.lancado_por, updated = now();
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Abrir/fechar um trimestre e publicar (ou retirar) as notas aos alunos e encarregados.
create or replace function public.escola_trimestre(p_ano uuid, p_numero int, p_estado text default null, p_publicar boolean default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tri public.trimestres%rowtype;
begin
  perform private.escola_exigir(array['escola_direccao','escola_pedagogico']);
  if p_estado is not null and p_estado not in ('aberto', 'fechado') then raise exception 'Estado inválido.'; end if;
  select * into v_tri from public.trimestres where ano_lectivo_id = p_ano and numero = p_numero for update;
  if not found then raise exception 'Trimestre não encontrado.'; end if;
  update public.trimestres set
    estado = coalesce(p_estado, estado),
    notas_publicadas = coalesce(p_publicar, notas_publicadas)
  where id = v_tri.id;
  perform private.audit_write('trimestres', v_tri.id::text, 'update',
    p_numero || '.º trimestre: ' || coalesce(p_estado, v_tri.estado)
      || case when coalesce(p_publicar, v_tri.notas_publicadas) then ', notas publicadas' else ', notas por publicar' end,
    jsonb_build_object('estado', p_estado, 'publicar', p_publicar), false);
end $$;

-- O sumário e as faltas de uma aula. Sem lista: todos presentes. A lista só traz quem faltou ou chegou atrasado.
create or replace function public.escola_registar_aula(
  p_turma uuid,
  p_disciplina uuid,
  p_data date,
  p_tempo int,
  p_sumario text,
  p_presencas jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turma public.turmas%rowtype;
  v_ano public.anos_lectivos%rowtype;
  v_aula public.aulas%rowtype;
  v_prof uuid;
  v_disc text;
  e jsonb;
  v_mat uuid;
  v_estado text;
begin
  if not (private.escola_tem(array['escola_pedagogico']) or private.escola_da_disciplina(p_turma, p_disciplina)) then
    raise exception 'Sem permissão: só o professor desta disciplina nesta turma ou a área pedagógica.' using errcode = '42501';
  end if;
  select * into v_turma from public.turmas where id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;
  select * into v_ano from public.anos_lectivos where id = v_turma.ano_lectivo_id;
  if p_data is null or p_data < v_ano.inicio or p_data > v_ano.fim then
    raise exception 'A data tem de estar dentro do ano lectivo %.', v_ano.nome;
  end if;
  if p_data > current_date then raise exception 'Não se regista uma aula que ainda não aconteceu.'; end if;
  if p_tempo is null or p_tempo not between 1 and 12 then raise exception 'Tempo lectivo inválido (1 a 12).'; end if;
  if not exists (select 1 from private.escola_disciplinas_da_turma(p_turma) d where d.disciplina_id = p_disciplina) then
    raise exception 'Esta disciplina não faz parte da turma.';
  end if;

  select * into v_aula from public.aulas where turma_id = p_turma and data = p_data and tempo = p_tempo for update;
  if found and v_aula.disciplina_id <> p_disciplina then
    select nome into v_disc from public.disciplinas where id = v_aula.disciplina_id;
    raise exception 'Esse tempo já tem uma aula de %.', v_disc;
  end if;

  select a.professor_id into v_prof from public.atribuicoes a where a.turma_id = p_turma and a.disciplina_id = p_disciplina;
  insert into public.aulas (turma_id, disciplina_id, data, tempo, sumario, professor_id, registado_por)
  values (p_turma, p_disciplina, p_data, p_tempo, left(btrim(coalesce(p_sumario, '')), 2000),
          coalesce(private.escola_professor(), v_prof), auth.uid())
  on conflict (turma_id, data, tempo) do update set sumario = excluded.sumario, registado_por = excluded.registado_por
  returning * into v_aula;

  insert into public.presencas (aula_id, matricula_id, estado)
  select v_aula.id, m.id, 'presente' from public.matriculas m where m.turma_id = p_turma and m.estado = 'activa'
  on conflict do nothing;

  if p_presencas is not null and jsonb_typeof(p_presencas) = 'array' then
    for e in select value from jsonb_array_elements(p_presencas) loop
      begin
        v_mat := (e ->> 'matricula_id')::uuid;
      exception when others then
        raise exception 'Matrícula inválida na lista de presenças.';
      end;
      v_estado := coalesce(e ->> 'estado', 'presente');
      if v_estado not in ('presente', 'falta', 'atraso') then
        raise exception 'Estado de presença inválido: %.', v_estado;
      end if;
      update public.presencas set estado = v_estado
      where aula_id = v_aula.id and matricula_id = v_mat and estado <> 'falta_justificada';
      if not found and not exists (select 1 from public.presencas where aula_id = v_aula.id and matricula_id = v_mat) then
        raise exception 'Há um aluno na lista que não pertence a esta turma.';
      end if;
    end loop;
  end if;
  return v_aula.id;
end $$;

-- Justificar uma falta: a secretaria, a área pedagógica ou o director de turma.
create or replace function public.escola_justificar_falta(p_aula uuid, p_matricula uuid, p_justificacao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turma uuid;
begin
  select a.turma_id into v_turma from public.aulas a where a.id = p_aula;
  if v_turma is null then raise exception 'Aula não encontrada.'; end if;
  if not (private.escola_tem(array['escola_secretaria','escola_pedagogico']) or private.escola_director_da_turma(v_turma)) then
    raise exception 'Sem permissão: só a secretaria, a área pedagógica ou o director de turma.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_justificacao, ''))) < 3 then raise exception 'Escreva a justificação.'; end if;
  update public.presencas set estado = 'falta_justificada', justificacao = left(btrim(p_justificacao), 300)
  where aula_id = p_aula and matricula_id = p_matricula and estado in ('falta', 'falta_justificada');
  if not found then raise exception 'Este aluno não tem falta nesta aula.'; end if;
end $$;

-- Fecho do ano de uma turma: grava «transita» ou «nao_transita» em cada matrícula e dá-as por concluídas.
create or replace function public.escola_fechar_turma(p_turma uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_turma public.turmas%rowtype;
  v_res jsonb;
  v_falta int := 0;
  v_ok int := 0;
  r record;
begin
  perform private.escola_exigir(array['escola_direccao']);
  select * into v_turma from public.turmas where id = p_turma for update;
  if not found then raise exception 'Turma não encontrada.'; end if;
  if exists (select 1 from public.trimestres t where t.ano_lectivo_id = v_turma.ano_lectivo_id and t.numero = 3 and t.estado = 'aberto') then
    raise exception 'Feche primeiro o 3.º trimestre.';
  end if;
  for r in select m.id from public.matriculas m where m.turma_id = p_turma and m.estado = 'activa' loop
    v_res := private.escola_resultado(r.id, false);
    if v_res ->> 'situacao' not in ('transita', 'nao_transita') then
      v_falta := v_falta + 1;
    end if;
  end loop;
  if v_falta > 0 then
    raise exception 'Há % aluno(s) com notas por lançar: complete a pauta antes de fechar.', v_falta;
  end if;
  for r in select m.id from public.matriculas m where m.turma_id = p_turma and m.estado = 'activa' loop
    update public.matriculas set resultado = private.escola_resultado(r.id, false) ->> 'situacao', estado = 'concluida'
    where id = r.id;
    v_ok := v_ok + 1;
  end loop;
  perform private.audit_write('turmas', p_turma::text, 'update', 'Fecho do ano da turma ' || v_turma.nome,
    jsonb_build_object('alunos', v_ok), false);
  return jsonb_build_object('alunos', v_ok);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 13. Leitura: boletim, pauta, horário e a área de cada conta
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
         c.nota_maxima, c.nota_minima, y.nome as ano, cu.nome as curso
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
    'trimestres_publicados', coalesce((
      select jsonb_agg(tr.numero order by tr.numero) from public.trimestres tr
      where tr.ano_lectivo_id = v.ano_lectivo_id and (v_equipa or tr.notas_publicadas)
    ), '[]'::jsonb),
    'disciplinas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'disciplina_id', n.disciplina_id, 'disciplina', n.disciplina, 'com_exame', n.com_exame,
        'mt1', n.mt1, 'mt2', n.mt2, 'mt3', n.mt3, 'mfd', n.mfd, 'exame', n.exame, 'cf', n.cf, 'aprovado', n.aprovado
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

-- A pauta de uma turma: com p_trimestre, MAC/NPP/NPT/MT desse trimestre; sem ele, MFD, exame, CF e resultado.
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
  select t.id, t.nome, t.turno, c.nome as classe, c.nota_maxima, c.nota_minima, y.nome as ano
  into v_turma
  from public.turmas t join public.classes c on c.id = t.classe_id join public.anos_lectivos y on y.id = t.ano_lectivo_id
  where t.id = p_turma;
  if not found then raise exception 'Turma não encontrada.'; end if;

  return jsonb_build_object(
    'turma', jsonb_build_object('id', v_turma.id, 'nome', v_turma.nome, 'turno', v_turma.turno, 'classe', v_turma.classe,
                                'ano_lectivo', v_turma.ano),
    'trimestre', p_trimestre,
    'escala', jsonb_build_object('maxima', v_turma.nota_maxima, 'minima', v_turma.nota_minima),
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
                jsonb_build_object('mfd', n.mfd, 'exame', n.exame, 'cf', n.cf, 'aprovado', n.aprovado)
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

-- O horário de uma turma, com o nome do professor (que o aluno não lê na tabela professores).
create or replace function public.escola_horario(p_turma uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.escola_turma_visivel(p_turma) then
    raise exception 'Sem permissão para ver este horário.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'dia_semana', h.dia_semana, 'inicio', to_char(h.inicio, 'HH24:MI'), 'fim', to_char(h.fim, 'HH24:MI'),
      'sala', h.sala, 'disciplina', d.nome, 'professor', p.nome
    ) order by h.dia_semana, h.inicio)
    from public.horarios h
    join public.disciplinas d on d.id = h.disciplina_id
    left join public.atribuicoes a on a.turma_id = h.turma_id and a.disciplina_id = h.disciplina_id
    left join public.professores p on p.id = a.professor_id
    where h.turma_id = p_turma
  ), '[]'::jsonb);
end $$;

-- O que cada conta faz na escola: o painel abre a área certa (equipa, professor, aluno, encarregado).
create or replace function public.escola_minha_area()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with eu as (select auth.uid() as id),
  ano as (select y.* from public.anos_lectivos y where y.activo limit 1),
  matricula_actual as (
    select distinct on (m.aluno_id) m.aluno_id, m.id, t.id as turma_id, t.nome as turma, c.nome as classe, y.nome as ano
    from public.matriculas m
    join public.turmas t on t.id = m.turma_id
    join public.classes c on c.id = t.classe_id
    join public.anos_lectivos y on y.id = m.ano_lectivo_id
    where m.estado <> 'anulada'
    order by m.aluno_id, y.activo desc, y.inicio desc
  )
  select jsonb_build_object(
    'ano_lectivo', (select jsonb_build_object('id', ano.id, 'nome', ano.nome, 'inicio', ano.inicio, 'fim', ano.fim) from ano),
    'equipa', jsonb_build_object(
      'secretaria', private.escola_tem(array['escola_secretaria']),
      'tesouraria', private.escola_tem(array['escola_tesouraria']),
      'pedagogico', private.escola_tem(array['escola_pedagogico']),
      'direccao', private.escola_tem(array['escola_direccao'])),
    'professor', (
      select jsonb_build_object(
        'id', p.id, 'nome', p.nome,
        'aulas', coalesce((
          select jsonb_agg(jsonb_build_object(
            'turma_id', t.id, 'turma', t.nome, 'classe', c.nome, 'turno', t.turno,
            'disciplina_id', d.id, 'disciplina', d.nome
          ) order by c.ordem, t.nome, d.nome)
          from public.atribuicoes a
          join public.turmas t on t.id = a.turma_id
          join public.classes c on c.id = t.classe_id
          join public.disciplinas d on d.id = a.disciplina_id
          where a.professor_id = p.id and t.ano_lectivo_id = (select id from ano)
        ), '[]'::jsonb),
        'direccao_de_turma', coalesce((
          select jsonb_agg(jsonb_build_object('turma_id', t.id, 'turma', t.nome, 'classe', c.nome) order by c.ordem, t.nome)
          from public.turmas t join public.classes c on c.id = t.classe_id
          where t.director_id = p.id and t.ano_lectivo_id = (select id from ano)
        ), '[]'::jsonb))
      from public.professores p, eu where p.profile_id = eu.id and p.activo
    ),
    'aluno', (
      select jsonb_build_object('id', a.id, 'nome', a.nome, 'numero_processo', a.numero_processo,
        'matricula', (select to_jsonb(ma) - 'aluno_id' from matricula_actual ma where ma.aluno_id = a.id))
      from public.alunos a, eu where a.profile_id = eu.id
    ),
    'educandos', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'numero_processo', a.numero_processo,
        'parentesco', ae.parentesco,
        'matricula', (select to_jsonb(ma) - 'aluno_id' from matricula_actual ma where ma.aluno_id = a.id))
        order by a.nome)
      from public.encarregados e
      join public.aluno_encarregados ae on ae.encarregado_id = e.id
      join public.alunos a on a.id = ae.aluno_id, eu
      where e.profile_id = eu.id
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 14. Quem chama as funções
-- ---------------------------------------------------------------------------------------------------------------
revoke all on function
  private.escola_tem(text[]), private.escola_exigir(text[]), private.escola_equipa(), private.escola_proximo(text),
  private.anos_lectivos_trimestres(), private.horarios_sem_sobreposicao(), private.alunos_antes_de_gravar(),
  private.cobrancas_estado(), private.escola_professor(), private.escola_professor_da_turma(uuid),
  private.escola_director_da_turma(uuid), private.escola_da_disciplina(uuid, uuid), private.escola_aluno_meu(uuid),
  private.escola_professor_ve_aluno(uuid), private.escola_turma_visivel(uuid), private.escola_matricula_visivel(uuid),
  private.escola_nota_visivel(uuid, int), private.escola_nota(jsonb, int), private.escola_mt(uuid, numeric, numeric, numeric),
  private.escola_disciplinas_da_turma(uuid), private.escola_notas_da_matricula(uuid, boolean),
  private.escola_resultado(uuid, boolean)
  from public, anon;
-- As políticas correm com o papel de quem lê: estas precisam de execute para authenticated.
grant execute on function
  private.escola_tem(text[]), private.escola_equipa(), private.escola_professor(), private.escola_professor_da_turma(uuid),
  private.escola_aluno_meu(uuid), private.escola_professor_ve_aluno(uuid), private.escola_turma_visivel(uuid),
  private.escola_matricula_visivel(uuid), private.escola_nota_visivel(uuid, int)
  to authenticated;

revoke all on function
  public.escola_matricular(uuid, uuid, text, numeric, text, date), public.escola_anular_matricula(uuid, text),
  public.escola_mudar_turma(uuid, uuid), public.escola_ligar_conta(text, uuid, text),
  public.escola_registar_pagamento(uuid, numeric, text, text, uuid[], text, text, text),
  public.escola_anular_pagamento(uuid, text), public.escola_lancar_cobranca(uuid, text, text, numeric, date),
  public.escola_isentar_cobranca(uuid, text), public.escola_aplicar_multas(date),
  public.escola_lancar_notas(uuid, uuid, int, jsonb), public.escola_lancar_exames(uuid, uuid, jsonb),
  public.escola_trimestre(uuid, int, text, boolean), public.escola_registar_aula(uuid, uuid, date, int, text, jsonb),
  public.escola_justificar_falta(uuid, uuid, text), public.escola_fechar_turma(uuid), public.escola_boletim(uuid),
  public.escola_pauta(uuid, int), public.escola_horario(uuid), public.escola_minha_area()
  from public, anon;
grant execute on function
  public.escola_matricular(uuid, uuid, text, numeric, text, date), public.escola_anular_matricula(uuid, text),
  public.escola_mudar_turma(uuid, uuid), public.escola_ligar_conta(text, uuid, text),
  public.escola_registar_pagamento(uuid, numeric, text, text, uuid[], text, text, text),
  public.escola_anular_pagamento(uuid, text), public.escola_lancar_cobranca(uuid, text, text, numeric, date),
  public.escola_isentar_cobranca(uuid, text), public.escola_aplicar_multas(date),
  public.escola_lancar_notas(uuid, uuid, int, jsonb), public.escola_lancar_exames(uuid, uuid, jsonb),
  public.escola_trimestre(uuid, int, text, boolean), public.escola_registar_aula(uuid, uuid, date, int, text, jsonb),
  public.escola_justificar_falta(uuid, uuid, text), public.escola_fechar_turma(uuid), public.escola_boletim(uuid),
  public.escola_pauta(uuid, int), public.escola_horario(uuid), public.escola_minha_area()
  to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 15. Agendador: as multas todos os dias às 06:15 em Angola (05:15 UTC)
-- ---------------------------------------------------------------------------------------------------------------
select cron.schedule('escola-multas', '15 5 * * *', $$select private.escola_aplicar_multas(current_date)$$);
