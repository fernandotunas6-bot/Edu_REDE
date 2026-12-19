-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A escola da demonstração (docs/GESTAO-ESCOLAR.md §12): corre depois das migrações, na base PGlite que a demonstração
-- abre no navegador para a conta da administração (app/web/demo/escola/base.js), e em
-- scripts/pglite/demonstracao.mjs, que a testa com as migrações reais.
--
-- Tudo passa pelas regras da base de dados: o ano anterior (2025/2026) tem as notas dos três trimestres, os exames e
-- os recursos, e cada turma foi fechada com escola_fechar_turma (as regras angolanas do motor de avaliação: transita ou
-- não transita, as negativas, as disciplinas nucleares). O ano corrente (2026/2027) sai daí: quem transitou sobe de
-- classe, quem não transitou repete, os finalistas concluem, e entram alunos novos. As matrículas fazem-se com
-- escola_matricular (as taxas e as propinas), os recibos com escola_registar_pagamento e as multas com
-- escola_aplicar_multas. Os nomes, os telefones e os emails são inventados (os emails em demonstracao.invalid).
--
-- As datas contam a partir de hoje (current_date): o que venceu, o que se pagou e as aulas dos últimos dias.

-- Uma escolha da lista, um inteiro entre a e b, um telefone angolano e um texto sem acentos (para os emails).
create function pg_temp.um(lista text[]) returns text language sql volatile as $$
  select lista[1 + floor(random() * array_length(lista, 1))::int]
$$;
create function pg_temp.entre(a int, b int) returns int language sql volatile as $$
  select a + floor(random() * (b - a + 1))::int
$$;
create function pg_temp.telefone() returns text language sql volatile as $$
  select '+244 9' || pg_temp.um(array['23', '24', '25', '26', '27', '29', '31', '33', '35', '37', '41', '45', '46', '48'])
    || ' ' || lpad(pg_temp.entre(0, 999)::text, 3, '0') || ' ' || lpad(pg_temp.entre(0, 999)::text, 3, '0')
$$;
create function pg_temp.simples(t text) returns text language sql immutable as $$
  select lower(translate(t, 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ ', 'aaaaeeiooouc aaaaeeiooouc.'))
$$;
-- Uma nota na escala (0 a `maxima`) à volta da aptidão do aluno (0 a 1).
create function pg_temp.nota(aptidao numeric, maxima int, espalha numeric default 0.24) returns numeric language sql volatile as $$
  select round(maxima * least(1, greatest(0.05, aptidao + (random()::numeric - 0.5) * espalha)))
$$;

do $demo$
declare
  v_admin constant uuid := '00000000-0000-4000-8000-000000009010';
  v_antes uuid;
  v_ano uuid;
  v_hoje constant date := current_date;
  homens constant text[] := array['João', 'Pedro', 'Manuel', 'António', 'José', 'Domingos', 'Francisco', 'Paulo', 'Afonso',
    'Mateus', 'Lucas', 'Daniel', 'Samuel', 'Isaac', 'Elias', 'Moisés', 'Abel', 'Bernardo', 'Carlos', 'Edson', 'Hélder',
    'Jacinto', 'Kelson', 'Nelson', 'Osvaldo', 'Rui', 'Sérgio', 'Tomás', 'Valdemar', 'Wilson', 'Adão', 'Benedito', 'Celestino',
    'Ezequiel', 'Fernando', 'Gaspar', 'Henrique', 'Joaquim', 'Leonel', 'Miguel'];
  mulheres constant text[] := array['Ana', 'Maria', 'Joana', 'Teresa', 'Isabel', 'Esperança', 'Graça', 'Luísa', 'Marta', 'Rosa',
    'Beatriz', 'Catarina', 'Débora', 'Elisa', 'Fátima', 'Helena', 'Inês', 'Josefa', 'Laura', 'Mariana', 'Nádia', 'Olga',
    'Paula', 'Rebeca', 'Sara', 'Telma', 'Vanda', 'Yolanda', 'Zélia', 'Neusa', 'Albertina', 'Celeste', 'Delfina', 'Eunice',
    'Filomena', 'Gertrudes', 'Lurdes', 'Madalena', 'Rute', 'Suzana'];
  apelidos constant text[] := array['Kiala', 'Chissola', 'Sapalo', 'Mateus', 'Domingos', 'Chilala', 'Sacatepe', 'Kapinga',
    'Cassoma', 'Chipenda', 'Ngola', 'Tchiyevo', 'Kalandula', 'Sambo', 'Muhongo', 'Katchiungo', 'Chitumba', 'Cahala', 'Lussati',
    'Ngueve', 'Kassoma', 'Mbala', 'Tchinhama', 'Ekuikui', 'Chimbili', 'Kanjanje', 'Cachiungo', 'Satchilombo', 'Ndala',
    'Vihemba', 'Epalanga', 'Chilombo', 'Cangombe', 'Sangueve', 'Utondossi', 'Ndumbu', 'Kambala', 'Chikoti', 'Lumbo', 'Wandi'];
  bairros constant text[] := array['Bairro Académico', 'Bairro São João', 'Bairro Benfica', 'Bairro Kilombo', 'Bairro Cacilhas',
    'Bairro Fátima', 'Bairro Santo António', 'Bairro Comandante Nzaji', 'Cidade Baixa', 'Bairro Calomanda', 'Bairro Bomba Alta',
    'Bairro Capango'];
  profissoes constant text[] := array['Professor(a)', 'Enfermeiro(a)', 'Comerciante', 'Funcionário(a) público(a)', 'Motorista',
    'Agricultor(a)', 'Contabilista', 'Engenheiro(a)', 'Pastor(a)', 'Mecânico(a)', 'Médico(a)', 'Técnico(a) de informática'];
  v_seq int := 0;
  v_n int;
  v_id uuid;
  v_aluno uuid;
  v_enc uuid;
  v_sexo text;
  v_nome text;
  v_ap2 text;
  v_res jsonb;
  v_valor numeric;
  v_lag int;
  v_metodo text;
  v_data date;
  r record;
  d record;
  t record;
  s record;
begin
  perform setseed(0.2027);

  -- -------------------------------------------------------------------------------------------------------------
  -- A administração do colégio: a conta com que a demonstração abre o painel (todas as áreas da escola)
  -- -------------------------------------------------------------------------------------------------------------
  insert into auth.users (id, email, email_confirmed_at) values (v_admin, 'administracao@demonstracao.invalid', now());
  update public.profiles set role = 'admin', name = 'Helena Sacatepe', email = 'administracao@demonstracao.invalid',
    permissions = jsonb_build_object('escola_direccao', true, 'escola_secretaria', true, 'escola_pedagogico', true,
      'escola_tesouraria', true, 'manage_settings', true)
  where id = v_admin;
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.email', 'administracao@demonstracao.invalid', true);

  update public.escola_configuracoes set
    nome_da_escola = 'Colégio Adventista do Huambo', multa_tolerancia_dias = 5, pre_inscricoes_abertas = true,
    pre_inscricoes_texto = 'Pré-inscrições abertas para 2027/2028: a secretaria contacta cada família.',
    oferta_mostrar_precos = true
  where id;

  -- -------------------------------------------------------------------------------------------------------------
  -- Disciplinas dos cursos, cursos do ensino médio e plano curricular
  -- -------------------------------------------------------------------------------------------------------------
  insert into public.disciplinas (nome, sigla) values
    ('Economia', 'ECO'), ('Introdução ao Direito', 'DIR'), ('Contabilidade', 'CONT'),
    ('Técnicas de Programação', 'PROG'), ('Redes de Computadores', 'REDES');

  insert into public.cursos (nome, sigla, tipo, classe_final, descricao, saidas, vagas, ordem) values
    ('Ciências Físicas e Biológicas', 'CFB', 'geral', 12,
     'Física, Química, Biologia e Matemática para quem segue as ciências e a saúde.',
     'Medicina, Enfermagem, Engenharias, Agronomia, Veterinária', 80, 1),
    ('Ciências Económicas e Jurídicas', 'CEJ', 'geral', 12,
     'Economia, Direito e Contabilidade, com a Matemática e as línguas.',
     'Economia, Gestão, Direito, Contabilidade, Relações Internacionais', 40, 2),
    ('Informática', 'INF', 'tecnico', 13,
     'Curso técnico-profissional: programação, redes e manutenção, com estágio na 13.ª classe.',
     'Técnico(a) de informática, programador(a), administração de redes; Engenharia Informática', 70, 3);

  create temp table _plano (grupo text, sigla text, carga int, exame boolean default false, nuclear boolean default false, ordem int) on commit drop;
  insert into _plano (grupo, sigla, carga, nuclear, ordem) values
    ('ini', 'LP', 6, true, 1), ('ini', 'MAT', 6, true, 2), ('ini', 'EM', 3, false, 3), ('ini', 'EMP', 3, false, 4),
    ('ini', 'EF', 2, false, 5), ('ini', 'EMUS', 2, false, 6), ('ini', 'ER', 1, false, 7),
    ('p14', 'LP', 7, true, 1), ('p14', 'MAT', 7, true, 2), ('p14', 'EM', 4, false, 3), ('p14', 'EMC', 1, false, 4),
    ('p14', 'EMP', 2, false, 5), ('p14', 'EF', 2, false, 6), ('p14', 'EMUS', 1, false, 7), ('p14', 'ER', 1, false, 8),
    ('p56', 'LP', 6, true, 1), ('p56', 'MAT', 6, true, 2), ('p56', 'CN', 3, false, 3), ('p56', 'HIST', 2, false, 4),
    ('p56', 'GEO', 2, false, 5), ('p56', 'EMC', 1, false, 6), ('p56', 'EMP', 1, false, 7), ('p56', 'EF', 2, false, 8),
    ('p56', 'EMUS', 1, false, 9), ('p56', 'ER', 1, false, 10),
    ('i', 'LP', 4, true, 1), ('i', 'MAT', 4, true, 2), ('i', 'ING', 3, false, 3), ('i', 'FRA', 2, false, 4),
    ('i', 'BIO', 2, false, 5), ('i', 'FIS', 2, false, 6), ('i', 'QUIM', 2, false, 7), ('i', 'GEO', 2, false, 8),
    ('i', 'HIST', 2, false, 9), ('i', 'EVP', 1, false, 10), ('i', 'EF', 2, false, 11), ('i', 'ER', 1, false, 12),
    ('i', 'TIC', 1, false, 13),
    ('CFB', 'LP', 3, true, 1), ('CFB', 'MAT', 5, true, 2), ('CFB', 'FIS', 4, false, 3), ('CFB', 'QUIM', 4, false, 4),
    ('CFB', 'BIO', 4, false, 5), ('CFB', 'ING', 2, false, 6), ('CFB', 'EF', 2, false, 7), ('CFB', 'EMPR', 1, false, 8),
    ('CFB', 'ER', 1, false, 9),
    ('CEJ', 'LP', 4, true, 1), ('CEJ', 'MAT', 4, true, 2), ('CEJ', 'ECO', 4, false, 3), ('CEJ', 'DIR', 3, false, 4),
    ('CEJ', 'CONT', 3, false, 5), ('CEJ', 'GEO', 2, false, 6), ('CEJ', 'HIST', 2, false, 7), ('CEJ', 'ING', 2, false, 8),
    ('CEJ', 'EF', 2, false, 9), ('CEJ', 'ER', 1, false, 10),
    ('INF', 'LP', 3, true, 1), ('INF', 'MAT', 4, true, 2), ('INF', 'PROG', 5, false, 3), ('INF', 'REDES', 3, false, 4),
    ('INF', 'TIC', 3, false, 5), ('INF', 'FIS', 2, false, 6), ('INF', 'ING', 3, false, 7), ('INF', 'EMPR', 2, false, 8),
    ('INF', 'EF', 2, false, 9), ('INF', 'ER', 1, false, 10),
    ('INF13', 'PROG', 8, true, 1), ('INF13', 'REDES', 6, true, 2), ('INF13', 'TIC', 4, false, 3), ('INF13', 'EMPR', 3, false, 4),
    ('INF13', 'LP', 2, false, 5), ('INF13', 'ING', 2, false, 6), ('INF13', 'ER', 1, false, 7);

  -- as classes de exame: 6.ª, 9.ª, 12.ª (e a 13.ª do curso técnico)
  insert into public.plano_curricular (classe_id, curso_id, disciplina_id, carga_semanal, com_exame, nuclear, ordem)
  select c.id, cu.id, di.id, p.carga,
         (c.ordem = 6 and p.sigla in ('LP', 'MAT', 'CN')) or (c.ordem = 9 and p.sigla in ('LP', 'MAT', 'ING'))
           or (c.ordem = 12 and p.grupo = 'CFB' and p.sigla in ('LP', 'MAT', 'FIS', 'QUIM', 'BIO'))
           or (c.ordem = 12 and p.grupo = 'CEJ' and p.sigla in ('LP', 'MAT', 'ECO', 'DIR'))
           or (c.ordem = 13 and p.sigla in ('PROG', 'REDES')),
         p.nuclear, p.ordem
  from public.classes c
  join _plano p on p.grupo = case
      when c.ordem = 0 then 'ini' when c.ordem between 1 and 4 then 'p14' when c.ordem between 5 and 6 then 'p56'
      when c.ordem between 7 and 9 then 'i' end
    or (c.ordem between 10 and 12 and p.grupo in ('CFB', 'CEJ', 'INF'))
    or (c.ordem = 13 and p.grupo = 'INF13')
  left join public.cursos cu on cu.sigla = case when p.grupo = 'INF13' then 'INF' else p.grupo end
  join public.disciplinas di on di.sigla = p.sigla;
  -- a 13.ª só existe no curso técnico
  update public.classes set na_oferta = true;

  -- -------------------------------------------------------------------------------------------------------------
  -- Professores (com as disciplinas que dão) e salas
  -- -------------------------------------------------------------------------------------------------------------
  create temp table _prof (id uuid, nome text, siglas text[], titular int, carga_maxima int, habilitacoes text) on commit drop;
  insert into _prof (nome, siglas, titular, carga_maxima, habilitacoes) values
    ('Esperança Kalandula', '{LP,MAT,EM,EMP}', 0, 25, 'Licenciatura em Ensino Primário'),
    ('Joana Cachiungo', '{LP,MAT,EM,EMC,EMP}', 1, 25, 'Licenciatura em Ensino Primário'),
    ('Fátima Ngueve', '{LP,MAT,EM,EMC,EMP}', 2, 25, 'Bacharelato em Ensino Primário'),
    ('Rosa Ekuikui', '{LP,MAT,EM,EMC,EMP}', 3, 25, 'Licenciatura em Ensino Primário'),
    ('Teresa Chimbili', '{LP,MAT,EM,EMC,EMP}', 4, 25, 'Licenciatura em Pedagogia'),
    ('Celestino Ndala', '{LP,MAT,CN,HIST,GEO,EMC,EMP}', 5, 25, 'Licenciatura em Ensino Primário'),
    ('Madalena Satchilombo', '{LP,MAT,CN,HIST,GEO,EMC,EMP}', 6, 25, 'Licenciatura em Pedagogia'),
    ('Abel Cassoma', '{EF}', null, 30, 'Licenciatura em Educação Física e Desporto'),
    ('Kelson Sambo', '{EF}', null, 30, 'Licenciatura em Educação Física e Desporto'),
    ('Rebeca Ngola', '{EMUS}', null, 12, 'Curso médio de Música'),
    ('Pr. Elias Chipenda', '{ER}', null, 30, 'Licenciatura em Teologia'),
    ('Domingos Sapalo', '{LP}', null, 28, 'Licenciatura em Língua Portuguesa'),
    ('Luísa Epalanga', '{LP}', null, 28, 'Licenciatura em Língua Portuguesa'),
    ('Marta Chissola', '{MAT}', null, 24, 'Licenciatura em Matemática'),
    ('Hélder Kambala', '{MAT}', null, 24, 'Licenciatura em Matemática'),
    ('Isabel Wandi', '{MAT}', null, 24, 'Licenciatura em Ensino da Matemática'),
    ('Nelson Utondossi', '{ING}', null, 24, 'Licenciatura em Língua Inglesa'),
    ('Paula Cangombe', '{ING}', null, 24, 'Licenciatura em Língua Inglesa'),
    ('Olga Lumbo', '{FRA}', null, 16, 'Licenciatura em Língua Francesa'),
    ('Ezequiel Chikoti', '{BIO}', null, 24, 'Licenciatura em Biologia'),
    ('Gaspar Sangueve', '{FIS}', null, 22, 'Licenciatura em Física'),
    ('Benedito Cahala', '{FIS}', null, 24, 'Licenciatura em Ensino da Física'),
    ('Delfina Ndumbu', '{QUIM}', null, 24, 'Licenciatura em Química'),
    ('Leonel Chilombo', '{HIST,GEO}', null, 24, 'Licenciatura em História'),
    ('Gertrudes Kanjanje', '{HIST,GEO}', null, 24, 'Licenciatura em Geografia'),
    ('Celeste Tchinhama', '{EVP,TIC}', null, 24, 'Licenciatura em Informática Educativa'),
    ('Osvaldo Katchiungo', '{PROG,TIC}', null, 24, 'Licenciatura em Engenharia Informática'),
    ('Wilson Mbala', '{REDES,TIC}', null, 24, 'Licenciatura em Engenharia de Telecomunicações'),
    ('Filomena Kassoma', '{ECO,CONT,EMPR}', null, 24, 'Licenciatura em Economia'),
    ('Adão Ngueve', '{DIR,ECO,CONT}', null, 24, 'Licenciatura em Direito');
  for r in select * from _prof loop
    insert into public.professores (nome, telefone, email, habilitacoes, carga_maxima)
    values (r.nome, pg_temp.telefone(), pg_temp.simples(replace(r.nome, 'Pr. ', '')) || '@demonstracao.invalid', r.habilitacoes, r.carga_maxima)
    returning id into v_id;
    update _prof set id = v_id where nome = r.nome;
  end loop;
  update public.cursos cu set coordenador_id = (select id from _prof where nome = case cu.sigla
    when 'CFB' then 'Ezequiel Chikoti' when 'CEJ' then 'Filomena Kassoma' else 'Osvaldo Katchiungo' end);

  for v_n in 1..16 loop
    insert into public.salas (nome, tipo, capacidade, observacoes)
    values ('Sala ' || v_n, 'sala', case when v_n <= 7 then 35 when v_n = 16 then 30 else 40 end,
            case when v_n in (9, 10) then 'Com projector' else '' end);
  end loop;
  insert into public.salas (nome, tipo, capacidade, observacoes) values
    ('Laboratório de Ciências', 'laboratorio', 30, 'Física, Química e Biologia'),
    ('Sala de Informática', 'informatica', 30, '30 computadores ligados à rede'),
    ('Biblioteca', 'biblioteca', 40, ''), ('Ginásio', 'ginasio', 80, 'Também o recinto desportivo');

  -- -------------------------------------------------------------------------------------------------------------
  -- Os anos lectivos e os preços
  -- -------------------------------------------------------------------------------------------------------------
  insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2025/2026', '2025-09-01', '2026-07-31', false) returning id into v_antes;
  insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id into v_ano;
  update public.trimestres tr set inicio = x.i, fim = x.f
  from (values (v_antes, 1, date '2025-09-01', date '2025-12-05'), (v_antes, 2, date '2026-01-06', date '2026-04-03'),
               (v_antes, 3, date '2026-04-13', date '2026-07-17'), (v_ano, 1, date '2026-09-01', date '2026-12-04'),
               (v_ano, 2, date '2027-01-05', date '2027-04-02'), (v_ano, 3, date '2027-04-12', date '2027-07-16')) x(a, n, i, f)
  where tr.ano_lectivo_id = x.a and tr.numero = x.n;

  insert into public.precos (ano_lectivo_id, classe_id, propina, taxa_matricula, taxa_confirmacao)
  select a.id, c.id,
         case when c.ordem <= 6 then 22000 when c.ordem <= 9 then 27000 when c.ordem <= 12 then 32000 else 35000 end
           * case when a.id = v_antes then 0.9 else 1 end,
         15000, 10000
  from public.anos_lectivos a cross join public.classes c;

  -- -------------------------------------------------------------------------------------------------------------
  -- 2025/2026: as turmas, os alunos (com os encarregados) e as matrículas
  -- -------------------------------------------------------------------------------------------------------------
  create temp table _turma (id uuid, ano uuid, ordem int, curso text, nome text, turno text, alunos int) on commit drop;
  insert into _turma (ano, ordem, curso, nome, turno, alunos) values
    (v_antes, 0, null, 'A', 'manha', 22), (v_antes, 1, null, 'A', 'manha', 26), (v_antes, 2, null, 'A', 'manha', 28),
    (v_antes, 3, null, 'A', 'manha', 27), (v_antes, 4, null, 'A', 'manha', 29), (v_antes, 5, null, 'A', 'manha', 30),
    (v_antes, 6, null, 'A', 'manha', 31), (v_antes, 7, null, 'A', 'tarde', 32), (v_antes, 7, null, 'B', 'tarde', 30),
    (v_antes, 8, null, 'A', 'tarde', 34), (v_antes, 9, null, 'A', 'tarde', 34),
    (v_antes, 10, 'CFB', 'A', 'tarde', 30), (v_antes, 10, 'CEJ', 'A', 'tarde', 22), (v_antes, 10, 'INF', 'A', 'tarde', 28),
    (v_antes, 11, 'CFB', 'A', 'tarde', 26), (v_antes, 11, 'CEJ', 'A', 'tarde', 18), (v_antes, 11, 'INF', 'A', 'tarde', 24),
    (v_antes, 12, 'CFB', 'A', 'tarde', 24), (v_antes, 12, 'CEJ', 'A', 'tarde', 16), (v_antes, 12, 'INF', 'A', 'tarde', 22),
    (v_antes, 13, 'INF', 'A', 'tarde', 17);

  create temp table _aluno (id uuid, aptidao numeric, classe int, curso text) on commit drop;

  for t in select * from _turma where ano = v_antes order by ordem, curso nulls first, nome loop
    insert into public.turmas (ano_lectivo_id, classe_id, curso_id, nome, turno, capacidade)
    values (v_antes, (select id from public.classes where ordem = t.ordem), (select id from public.cursos where sigla = t.curso),
            t.nome, t.turno, case when t.ordem <= 6 then 35 else 40 end)
    returning id into v_id;
    update _turma set id = v_id where ano = v_antes and ordem = t.ordem and curso is not distinct from t.curso and nome = t.nome;
    for v_n in 1..t.alunos loop
      v_seq := v_seq + 1;
      v_sexo := case when random() < 0.52 then 'F' else 'M' end;
      v_ap2 := pg_temp.um(apelidos);
      v_nome := case v_sexo when 'F' then pg_temp.um(mulheres) else pg_temp.um(homens) end || ' ' || pg_temp.um(apelidos) || ' ' || v_ap2;
      insert into public.alunos (numero_processo, nome, sexo, data_nascimento, naturalidade, provincia, municipio, morada, telefone, documento)
      values ((2025 - least(t.ordem, pg_temp.entre(0, t.ordem)))::text || '/' || lpad(v_seq::text, 5, '0'), v_nome, v_sexo,
              make_date(2019 - t.ordem, 1, 1) + pg_temp.entre(0, 364) - case when random() < 0.08 then 365 else 0 end,
              pg_temp.um(array['Huambo', 'Huambo', 'Huambo', 'Caála', 'Bailundo', 'Luanda', 'Benguela', 'Kuito']),
              'Huambo', pg_temp.um(array['Huambo', 'Huambo', 'Huambo', 'Caála']), pg_temp.um(bairros) || ', casa n.º ' || pg_temp.entre(1, 480),
              case when t.ordem >= 10 then pg_temp.telefone() else '' end,
              case when t.ordem >= 7 then lpad(pg_temp.entre(0, 999999999)::text, 9, '0') || 'HO' || lpad(pg_temp.entre(0, 999)::text, 3, '0') else '' end)
      returning id into v_aluno;
      insert into _aluno values (v_aluno, round((0.34 + 0.58 * (random() + random()) / 2)::numeric, 3), t.ordem, t.curso);
      -- o encarregado (quase sempre a mãe ou o pai); alguns sem encarregado na ficha
      if v_seq % 97 <> 0 then
        insert into public.encarregados (nome, telefone, telefone_alternativo, email, profissao, morada)
        values (case when random() < 0.62 then pg_temp.um(mulheres) else pg_temp.um(homens) end || ' ' || v_ap2,
                pg_temp.telefone(), case when random() < 0.3 then pg_temp.telefone() else '' end,
                case when random() < 0.45 then pg_temp.simples(split_part(v_nome, ' ', 1)) || '.' || pg_temp.simples(v_ap2) || v_seq || '@demonstracao.invalid' else '' end,
                pg_temp.um(profissoes), '')
        returning id into v_enc;
        insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal)
        values (v_aluno, v_enc, pg_temp.um(array['mae', 'mae', 'pai', 'pai', 'avo', 'tio', 'tutor']), true);
      end if;
      insert into public.matriculas (aluno_id, ano_lectivo_id, turma_id, tipo, data, criado_por)
      values (v_aluno, v_antes, v_id, case when t.ordem = 0 or random() < 0.1 then 'matricula' else 'confirmacao' end,
              date '2025-08-25' + pg_temp.entre(0, 10), v_admin);
    end loop;
  end loop;

  -- Quem dá cada disciplina: o professor titular nas classes do primário, e o especialista menos ocupado nas outras.
  create temp table _carga (professor uuid, ano uuid, tempos int) on commit drop;
  insert into _carga select p.id, a.id, 0 from _prof p cross join (values (v_antes), (v_ano)) a(id);

  -- -------------------------------------------------------------------------------------------------------------
  -- 2025/2026: atribuições, notas dos três trimestres, exames, recursos e o fecho de cada turma
  -- -------------------------------------------------------------------------------------------------------------
  for t in select tu.*, c.ordem as classe_ordem from _turma tu join public.turmas x on x.id = tu.id join public.classes c on c.id = x.classe_id where tu.ano = v_antes loop
    for d in select pc.disciplina_id, di.sigla, pc.carga_semanal from public.turmas x2 join public.plano_curricular pc on pc.classe_id = x2.classe_id and (pc.curso_id is null or pc.curso_id = x2.curso_id) join public.disciplinas di on di.id = pc.disciplina_id where x2.id = t.id loop
      select p.id into v_id from _prof p join _carga k on k.professor = p.id and k.ano = v_antes
      where d.sigla = any (p.siglas) and (p.titular is null or p.titular = t.classe_ordem and t.classe_ordem <= 6)
      order by (p.titular is not null) desc, k.tempos, p.nome limit 1;
      if v_id is not null then
        insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values (t.id, d.disciplina_id, v_id);
        update _carga set tempos = tempos + d.carga_semanal where professor = v_id and ano = v_antes;
      end if;
    end loop;
    update public.turmas set director_id = (
      select a.professor_id from public.atribuicoes a join public.disciplinas di on di.id = a.disciplina_id
      where a.turma_id = t.id order by di.sigla in ('LP', 'MAT') desc, di.sigla limit 1)
    where id = t.id;
  end loop;

  insert into public.notas (matricula_id, disciplina_id, trimestre, mac, npp, npt, lancado_por)
  select m.id, dt.disciplina_id, tri.n,
         pg_temp.nota(al.aptidao, c.nota_maxima), pg_temp.nota(al.aptidao, c.nota_maxima), pg_temp.nota(al.aptidao, c.nota_maxima), v_admin
  from public.matriculas m
  join _aluno al on al.id = m.aluno_id
  join public.turmas tu on tu.id = m.turma_id
  join public.classes c on c.id = tu.classe_id
  cross join lateral private.escola_disciplinas_da_turma(tu.id) dt
  cross join generate_series(1, 3) tri(n)
  where m.ano_lectivo_id = v_antes;

  insert into public.exames (matricula_id, disciplina_id, nota, lancado_por)
  select m.id, dt.disciplina_id, pg_temp.nota(al.aptidao, c.nota_maxima, 0.3), v_admin
  from public.matriculas m
  join _aluno al on al.id = m.aluno_id
  join public.turmas tu on tu.id = m.turma_id
  join public.classes c on c.id = tu.classe_id
  cross join lateral private.escola_disciplinas_da_turma(tu.id) dt
  where m.ano_lectivo_id = v_antes and dt.com_exame;

  update public.trimestres set estado = 'fechado', notas_publicadas = true where ano_lectivo_id = v_antes;

  -- o recurso: a maior parte de quem foi a recurso fez o exame (e quase todos passaram)
  for r in select m.id, private.escola_resultado(m.id, false) as res, c.nota_maxima, c.nota_minima
           from public.matriculas m join public.turmas tu on tu.id = m.turma_id join public.classes c on c.id = tu.classe_id
           where m.ano_lectivo_id = v_antes loop
    if jsonb_typeof(r.res -> 'recurso') = 'array' and random() < 0.85 then
      insert into public.recursos (matricula_id, disciplina_id, nota, lancado_por)
      select r.id, x.value::uuid,
             case when random() < 0.8 then r.nota_minima + pg_temp.entre(0, (r.nota_maxima / 4)::int) else greatest(0, r.nota_minima - pg_temp.entre(1, 3)) end,
             v_admin
      from jsonb_array_elements_text(r.res -> 'recurso') x;
    end if;
  end loop;

  for t in select id from _turma where ano = v_antes loop
    perform public.escola_fechar_turma(t.id);
  end loop;

  -- -------------------------------------------------------------------------------------------------------------
  -- 2026/2027: quem transitou sobe, quem não transitou repete, os finalistas concluem, e entram alunos novos
  -- -------------------------------------------------------------------------------------------------------------
  create temp table _destino (aluno uuid, ordem int, curso text, tipo text) on commit drop;
  insert into _destino
  select m.aluno_id,
         case when m.resultado = 'transita' then c.ordem + 1 else c.ordem end,
         case when m.resultado = 'transita' and c.ordem = 9
                then (array['CFB', 'CFB', 'INF', 'INF', 'CEJ'])[1 + floor(random() * 5)::int]
              else cu.sigla end,
         'confirmacao'
  from public.matriculas m
  join public.turmas tu on tu.id = m.turma_id
  join public.classes c on c.id = tu.classe_id
  left join public.cursos cu on cu.id = tu.curso_id
  where m.ano_lectivo_id = v_antes;
  -- os finalistas que transitaram concluíram; uns poucos saíram da escola (transferidos)
  update public.alunos a set estado = 'concluido' from _destino de
  where de.aluno = a.id and ((de.ordem = 13 and de.curso in ('CFB', 'CEJ')) or de.ordem = 14);
  delete from _destino de where (de.ordem = 13 and de.curso in ('CFB', 'CEJ')) or de.ordem = 14;
  update public.alunos a set estado = 'transferido', observacoes = 'Mudou de província com a família.'
  from (select aluno from _destino order by random() limit 9) x where x.aluno = a.id;
  delete from _destino de using public.alunos a where a.id = de.aluno and a.estado = 'transferido';

  -- os alunos novos: a Iniciação inteira e alguns em cada classe (mais no início do II ciclo)
  for r in select o.ordem, o.curso, o.n from (values (0, null::text, 24), (1, null, 3), (3, null, 2), (5, null, 3), (7, null, 6),
             (8, null, 2), (10, 'CFB', 8), (10, 'CEJ', 9), (10, 'INF', 8), (11, 'INF', 2)) o(ordem, curso, n) loop
    for v_n in 1..r.n loop
      v_seq := v_seq + 1;
      v_sexo := case when random() < 0.52 then 'F' else 'M' end;
      v_ap2 := pg_temp.um(apelidos);
      v_nome := case v_sexo when 'F' then pg_temp.um(mulheres) else pg_temp.um(homens) end || ' ' || pg_temp.um(apelidos) || ' ' || v_ap2;
      insert into public.alunos (numero_processo, nome, sexo, data_nascimento, naturalidade, provincia, municipio, morada, telefone)
      values ('2026/' || lpad(v_seq::text, 5, '0'), v_nome, v_sexo, make_date(2020 - r.ordem, 1, 1) + pg_temp.entre(0, 364),
              pg_temp.um(array['Huambo', 'Huambo', 'Caála', 'Luanda', 'Benguela']), 'Huambo', 'Huambo',
              pg_temp.um(bairros) || ', casa n.º ' || pg_temp.entre(1, 480), case when r.ordem >= 10 then pg_temp.telefone() else '' end)
      returning id into v_aluno;
      insert into _aluno values (v_aluno, round((0.34 + 0.58 * (random() + random()) / 2)::numeric, 3), r.ordem, r.curso);
      insert into public.encarregados (nome, telefone, email, profissao)
      values (case when random() < 0.62 then pg_temp.um(mulheres) else pg_temp.um(homens) end || ' ' || v_ap2, pg_temp.telefone(),
              case when random() < 0.5 then pg_temp.simples(split_part(v_nome, ' ', 1)) || '.' || pg_temp.simples(v_ap2) || v_seq || '@demonstracao.invalid' else '' end,
              pg_temp.um(profissoes))
      returning id into v_enc;
      insert into public.aluno_encarregados (aluno_id, encarregado_id, parentesco, principal)
      values (v_aluno, v_enc, pg_temp.um(array['mae', 'pai', 'mae']), true);
      insert into _destino values (v_aluno, r.ordem, r.curso, case when r.ordem = 0 then 'matricula' else pg_temp.um(array['matricula', 'transferencia']) end);
    end loop;
  end loop;

  -- as turmas do ano: uma por classe e curso, duas quando são mais de 36 alunos; o primário de manhã, o resto à tarde
  for r in select de.ordem, de.curso, count(*) as n from _destino de group by de.ordem, de.curso order by de.ordem, de.curso nulls first loop
    for v_n in 1..ceil(r.n / 36.0)::int loop
      insert into public.turmas (ano_lectivo_id, classe_id, curso_id, nome, turno, capacidade)
      values (v_ano, (select id from public.classes where ordem = r.ordem), (select id from public.cursos where sigla = r.curso),
              chr(64 + v_n), case when r.ordem <= 6 then 'manha' else 'tarde' end, case when r.ordem <= 6 then 35 else 40 end)
      returning id into v_id;
      insert into _turma (id, ano, ordem, curso, nome, turno, alunos) values (v_id, v_ano, r.ordem, r.curso, chr(64 + v_n),
        case when r.ordem <= 6 then 'manha' else 'tarde' end, 0);
    end loop;
  end loop;
  -- as salas: as do primário (de manhã) e as das outras (à tarde), pela ordem
  update public.turmas tu set sala_id = sa.id
  from (select tu2.id, row_number() over (partition by tu2.turno order by c.ordem, cu.sigla nulls first, tu2.nome) as n
        from public.turmas tu2 join public.classes c on c.id = tu2.classe_id left join public.cursos cu on cu.id = tu2.curso_id
        where tu2.ano_lectivo_id = v_ano) x
  join public.salas sa on sa.nome = 'Sala ' || x.n
  where tu.id = x.id;

  -- as matrículas (com as taxas e as propinas): repartidas pelas turmas da classe, por ordem alfabética
  for r in select de.*, a.nome from _destino de join public.alunos a on a.id = de.aluno order by de.ordem, de.curso, a.nome loop
    select tu.id into v_id from public.turmas tu join public.classes c on c.id = tu.classe_id left join public.cursos cu on cu.id = tu.curso_id
    where tu.ano_lectivo_id = v_ano and c.ordem = r.ordem and cu.sigla is not distinct from r.curso
    order by (select count(*) from public.matriculas m where m.turma_id = tu.id), tu.nome limit 1;
    v_n := pg_temp.entre(1, 100);
    perform public.escola_matricular(r.aluno, v_id, r.tipo,
      case when v_n <= 3 then 50 when v_n <= 9 then 10 else 0 end,
      case when v_n <= 3 then 'Bolsa de mérito' when v_n <= 9 then 'Irmãos na escola' else '' end,
      date '2026-08-24' + pg_temp.entre(0, 12));
  end loop;

  -- três alunos aceites nas pré-inscrições, ainda por matricular
  for v_n in 1..3 loop
    v_seq := v_seq + 1;
    insert into public.alunos (numero_processo, nome, sexo, data_nascimento, provincia, municipio)
    values ('2026/' || lpad(v_seq::text, 5, '0'),
            (array['Neusa Kapinga Lussati', 'Isaac Tchiyevo Ngola', 'Suzana Chitumba Cahala'])[v_n],
            (array['F', 'M', 'F'])[v_n], make_date(2014, 3, 1) + v_n * 40, 'Huambo', 'Huambo');
  end loop;

  -- -------------------------------------------------------------------------------------------------------------
  -- 2026/2027: atribuições, directores de turma e horários
  -- -------------------------------------------------------------------------------------------------------------
  for t in select tu.*, c.ordem as classe_ordem, cu.sigla as curso_sigla from _turma tu join public.turmas x on x.id = tu.id
           join public.classes c on c.id = x.classe_id left join public.cursos cu on cu.id = x.curso_id
           where tu.ano = v_ano order by c.ordem, tu.curso, tu.nome loop
    for d in select pc.disciplina_id, di.sigla, pc.carga_semanal from public.turmas x2 join public.plano_curricular pc on pc.classe_id = x2.classe_id and (pc.curso_id is null or pc.curso_id = x2.curso_id) join public.disciplinas di on di.id = pc.disciplina_id where x2.id = t.id loop
      -- duas disciplinas ainda sem professor (o Francês da 9.ª e o Empreendedorismo da 13.ª)
      continue when (t.classe_ordem = 9 and d.sigla = 'FRA') or (t.classe_ordem = 13 and d.sigla = 'EMPR');
      select p.id into v_id from _prof p join _carga k on k.professor = p.id and k.ano = v_ano
      where d.sigla = any (p.siglas) and (p.titular is null or p.titular = t.classe_ordem and t.classe_ordem <= 6)
      order by (p.titular is not null) desc, k.tempos, p.nome limit 1;
      if v_id is not null then
        insert into public.atribuicoes (turma_id, disciplina_id, professor_id) values (t.id, d.disciplina_id, v_id);
        update _carga set tempos = tempos + d.carga_semanal where professor = v_id and ano = v_ano;
      end if;
    end loop;
    if t.classe_ordem <> 13 then
      update public.turmas set director_id = (
        select a.professor_id from public.atribuicoes a join public.disciplinas di on di.id = a.disciplina_id
        where a.turma_id = t.id order by di.sigla in ('LP', 'MAT') desc, di.sigla limit 1)
      where id = t.id;
    end if;
  end loop;

  -- o horário: seis tempos de manhã ou à tarde, de segunda a sexta; as ciências no laboratório e a informática na sala
  -- de informática. Um tempo que choca (a turma, o professor ou a sala já ocupados) fica por marcar. Duas turmas ainda
  -- sem horário (a 10.ª CEJ e a 13.ª).
  for t in select x.id, x.turno from public.turmas x join public.classes c on c.id = x.classe_id left join public.cursos cu on cu.id = x.curso_id
           where x.ano_lectivo_id = v_ano and not (c.ordem = 13 or (c.ordem = 10 and cu.sigla = 'CEJ'))
           order by c.ordem desc, cu.sigla, x.nome loop
    for d in select pc.disciplina_id, di.sigla, pc.carga_semanal from public.turmas x2 join public.plano_curricular pc on pc.classe_id = x2.classe_id and (pc.curso_id is null or pc.curso_id = x2.curso_id) join public.disciplinas di on di.id = pc.disciplina_id where x2.id = t.id
             order by pc.carga_semanal desc, random() loop
      v_n := 0;
      for s in select k, (k / 6) + 1 as dia, (k % 6) + 1 as tempo from generate_series(0, 29) k order by random() loop
        exit when v_n >= d.carga_semanal;
        -- primeiro um tempo por dia; só depois, se faltar, dois no mesmo dia
        continue when exists (select 1 from public.horarios h where h.turma_id = t.id and h.disciplina_id = d.disciplina_id and h.dia_semana = s.dia)
                  and d.carga_semanal <= 5;
        begin
          insert into public.horarios (turma_id, disciplina_id, dia_semana, inicio, fim, sala_id)
          values (t.id, d.disciplina_id, s.dia,
                  (case t.turno when 'manha' then time '07:30' else time '13:00' end) + (s.tempo - 1) * interval '50 minutes' + case when s.tempo > 3 then interval '10 minutes' else interval '0' end,
                  (case t.turno when 'manha' then time '08:15' else time '13:45' end) + (s.tempo - 1) * interval '50 minutes' + case when s.tempo > 3 then interval '10 minutes' else interval '0' end,
                  case when d.sigla in ('BIO', 'FIS', 'QUIM') and t.turno = 'tarde' then (select id from public.salas where nome = 'Laboratório de Ciências')
                       when d.sigla in ('TIC', 'PROG', 'REDES') then (select id from public.salas where nome = 'Sala de Informática')
                       when d.sigla = 'EF' then (select id from public.salas where nome = 'Ginásio') end);
          v_n := v_n + 1;
        exception when others then
          null;
        end;
      end loop;
    end loop;
  end loop;

  -- -------------------------------------------------------------------------------------------------------------
  -- 2026/2027: os recibos (a maioria em dia, alguns atrasados), as multas
  -- -------------------------------------------------------------------------------------------------------------
  for r in select m.aluno_id, m.id as matricula from public.matriculas m where m.ano_lectivo_id = v_ano loop
    v_n := pg_temp.entre(1, 100);
    v_lag := case when v_n <= 60 then 0 when v_n <= 82 then 1 when v_n <= 93 then 2 else 3 end;
    for d in select c.id, c.valor - c.valor_pago as divida, c.vencimento, c.tipo from public.cobrancas c
             where c.matricula_id = r.matricula and c.estado in ('por_pagar', 'parcial')
               and (c.tipo <> 'propina' or c.vencimento <= (v_hoje - make_interval(months => v_lag))::date
                    or (v_lag = 0 and v_n <= 15 and c.vencimento <= (v_hoje + interval '1 month')::date))
             order by c.vencimento, c.tipo loop
      v_metodo := pg_temp.um(array['numerario', 'numerario', 'multicaixa', 'multicaixa', 'transferencia', 'tpa']);
      v_valor := case when v_lag = 3 and d.tipo = 'propina' then round(d.divida / 2) else d.divida end;
      continue when v_valor <= 0;
      v_res := public.escola_registar_pagamento(r.aluno_id, v_valor, v_metodo,
        case v_metodo when 'multicaixa' then 'MCX' || pg_temp.entre(10000000, 99999999) when 'transferencia' then 'TRF' || pg_temp.entre(10000000, 99999999) else '' end,
        array[d.id], null, '', 'site');
      v_data := least(v_hoje, d.vencimento - pg_temp.entre(0, 9));
      update public.pagamentos_escolares set recebido_em = v_data + time '08:00' + pg_temp.entre(0, 540) * interval '1 minute'
      where recibo = (select max(p.recibo) from public.pagamentos_escolares p where p.aluno_id = r.aluno_id);
    end loop;
  end loop;
  perform private.escola_aplicar_multas(v_hoje);

  -- -------------------------------------------------------------------------------------------------------------
  -- 2026/2027: as notas do 1.º trimestre (fechado e publicado) e o MAC do 2.º em parte das disciplinas
  -- -------------------------------------------------------------------------------------------------------------
  insert into public.notas (matricula_id, disciplina_id, trimestre, mac, npp, npt, lancado_por)
  select m.id, dt.disciplina_id, 1,
         pg_temp.nota(al.aptidao, c.nota_maxima), pg_temp.nota(al.aptidao, c.nota_maxima), pg_temp.nota(al.aptidao, c.nota_maxima), v_admin
  from public.matriculas m
  join _aluno al on al.id = m.aluno_id
  join public.turmas tu on tu.id = m.turma_id
  join public.classes c on c.id = tu.classe_id
  cross join lateral private.escola_disciplinas_da_turma(tu.id) dt
  where m.ano_lectivo_id = v_ano;
  perform public.escola_trimestre(v_ano, 1, 'fechado', true);

  insert into public.notas (matricula_id, disciplina_id, trimestre, mac, lancado_por)
  select m.id, dt.disciplina_id, 2, pg_temp.nota(al.aptidao, c.nota_maxima), v_admin
  from public.matriculas m
  join _aluno al on al.id = m.aluno_id
  join public.turmas tu on tu.id = m.turma_id
  join public.classes c on c.id = tu.classe_id
  cross join lateral private.escola_disciplinas_da_turma(tu.id) dt
  where m.ano_lectivo_id = v_ano and ((hashtext(tu.id::text || dt.disciplina_id::text) & 1) = 0);

  -- -------------------------------------------------------------------------------------------------------------
  -- 2026/2027: as aulas dos últimos dias (sumários e faltas) nas turmas com horário, e dois pedidos de justificação
  -- -------------------------------------------------------------------------------------------------------------
  for d in select dia::date as data from generate_series(greatest(v_hoje - 8, date '2026-09-01'), v_hoje - 1, interval '1 day') dia
           where extract(isodow from dia) between 1 and 5 and dia::date <= date '2027-07-16' loop
    insert into public.aulas (turma_id, disciplina_id, data, tempo, sumario, professor_id, registado_por)
    select h.turma_id, h.disciplina_id, d.data,
           row_number() over (partition by h.turma_id order by h.inicio),
           di.nome || ': ' || pg_temp.um(array['revisão da aula anterior e exercícios', 'correcção do trabalho de casa',
             'introdução de um tema novo', 'trabalho em grupo', 'ficha formativa', 'exercícios de aplicação', 'leitura e discussão']),
           a.professor_id, v_admin
    from public.horarios h
    join public.turmas tu on tu.id = h.turma_id
    join public.disciplinas di on di.id = h.disciplina_id
    left join public.atribuicoes a on a.turma_id = h.turma_id and a.disciplina_id = h.disciplina_id
    where tu.ano_lectivo_id = v_ano and h.dia_semana = extract(isodow from d.data)
    on conflict do nothing;
  end loop;
  insert into public.presencas (aula_id, matricula_id, estado)
  select au.id, m.id, case when random() < 0.035 then 'falta' when random() < 0.03 then 'atraso' else 'presente' end
  from public.aulas au
  join public.matriculas m on m.turma_id = au.turma_id and m.estado = 'activa';
  -- dois encarregados pediram a justificação de uma falta: esperam pelo director de turma
  insert into public.escola_justificacoes (aula_id, matricula_id, texto, pedido_em)
  select p.aula_id, p.matricula_id, x.texto, now() - interval '20 hours'
  from (select p.aula_id, p.matricula_id, row_number() over (order by au.data desc, p.matricula_id) as n
        from public.presencas p join public.aulas au on au.id = p.aula_id where p.estado = 'falta') p
  join (values (1, 'Esteve com febre e foi ao centro de saúde.'), (3, 'Foi ao registo civil tratar do bilhete de identidade.')) x(n, texto)
    on x.n = p.n;

  -- os avisos das propinas (a vencer e em atraso) e das faltas de ontem
  perform public.escola_gerar_avisos('propinas');
  begin
    perform private.escola_gerar_avisos_faltas(v_hoje - 1);
  exception when others then
    null;
  end;

  -- -------------------------------------------------------------------------------------------------------------
  -- Pré-inscrições do site (para 2027/2028) e os postos do KanGest
  -- -------------------------------------------------------------------------------------------------------------
  insert into public.escola_pre_inscricoes (numero, ano_lectivo_id, classe_id, curso_id, tipo, aluno_nome, data_nascimento, sexo,
    escola_anterior, encarregado_nome, encarregado_telefone, encarregado_email, parentesco, observacoes, consentimento_em,
    estado, nota_interna, created)
  select 'PI-2026-' || lpad(x.n::text, 5, '0'), v_ano, (select id from public.classes where ordem = x.classe),
         (select id from public.cursos where sigla = x.curso), x.tipo, x.aluno, x.nasc, x.sexo, x.anterior, x.enc,
         pg_temp.telefone(), x.email, x.parentesco, x.obs, now() - x.dias * interval '1 day', x.estado, x.nota,
         now() - x.dias * interval '1 day'
  from (values
    (1, 0, null, 'novo', 'Gabriel Kassoma Ndala', date '2021-05-14', 'M', '', 'Esperança Ndala', 'esperanca.ndala@demonstracao.invalid', 'mae', '', 1, 'pendente', ''),
    (2, 7, null, 'transferencia', 'Mariana Chipenda Wandi', date '2014-02-03', 'F', 'Escola Primária n.º 12 do Huambo', 'Paulo Wandi', '', 'pai', 'Tem irmã na 9.ª classe.', 2, 'pendente', ''),
    (3, 10, 'INF', 'transferencia', 'Edson Lumbo Sapalo', date '2011-09-21', 'M', 'Liceu do Bailundo', 'Graça Sapalo', 'graca.sapalo@demonstracao.invalid', 'mae', '', 3, 'pendente', ''),
    (4, 1, null, 'novo', 'Laura Epalanga Kiala', date '2020-07-30', 'F', 'Jardim infantil Os Pequeninos', 'Joaquim Kiala', '', 'pai', '', 4, 'contactada', 'Vem à secretaria na segunda-feira com a cédula.'),
    (5, 10, 'CFB', 'transferencia', 'Daniel Chikoti Mbala', date '2011-01-12', 'M', 'Colégio Esperança', 'Rute Mbala', 'rute.mbala@demonstracao.invalid', 'mae', 'Quer seguir Medicina.', 6, 'pendente', ''),
    (6, 5, null, 'transferencia', 'Sara Ngola Cangombe', date '2016-11-02', 'F', 'Escola Primária da Caála', 'Celeste Cangombe', '', 'mae', '', 8, 'aceite', 'Aceite: falta a matrícula.'),
    (7, 3, null, 'novo', 'Moisés Utondossi Kambala', date '2018-04-18', 'M', '', 'Leonel Kambala', '', 'pai', '', 12, 'recusada', 'Sem vaga na 3.ª classe; fica em lista de espera.'),
    (8, 10, 'CEJ', 'novo', 'Beatriz Sangueve Chilombo', date '2010-12-09', 'F', 'Escola do I Ciclo n.º 4', 'Fernando Chilombo', 'fernando.chilombo@demonstracao.invalid', 'pai', '', 0, 'pendente', '')
  ) x(n, classe, curso, tipo, aluno, nasc, sexo, anterior, enc, email, parentesco, obs, dias, estado, nota);

  insert into public.kangest_postos (nome, estado, emparelhado_em, ultima_sinc, versao_programa, criado_por, estado_em)
  values ('Secretaria', 'activo', now() - interval '60 days', now() - interval '14 minutes', '1.4.14', v_admin, now() - interval '14 minutes'),
         ('Tesouraria', 'activo', now() - interval '45 days', now() - interval '3 hours', '1.4.14', v_admin, now() - interval '3 hours');
end $demo$;
