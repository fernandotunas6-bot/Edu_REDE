-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- Os cursos do ensino médio, as regras de avaliação de cada classe e o exame de recurso do site no KanGest (modo
-- escola; sinc/escola.rs `aplicar_academico`; docs/GESTAO-ESCOLAR.md §19).
--
-- Os cursos: os do site chegam com a sincronização (`do_site = 1`: mudam-se lá); o KanGest pode ter os seus enquanto
-- o site não tiver o mesmo nome. Uma turma do II ciclo diz o seu curso, e o curso vai ao site com a turma.
CREATE TABLE escola_cursos (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL UNIQUE COLLATE NOCASE,
    sigla TEXT NOT NULL DEFAULT '',
    -- geral (10.ª à 12.ª), técnico ou magistério (até à 13.ª)
    tipo TEXT NOT NULL DEFAULT 'geral' CHECK (tipo IN ('geral', 'tecnico', 'magisterio')),
    -- a última classe do curso: a 12.ª ou a 13.ª
    classe_final INTEGER NOT NULL DEFAULT 12 CHECK (classe_final IN (12, 13)),
    coordenacao TEXT NOT NULL DEFAULT '',
    vagas INTEGER CHECK (vagas IS NULL OR vagas >= 0),
    activo INTEGER NOT NULL DEFAULT 1,
    ordem INTEGER NOT NULL DEFAULT 0,
    do_site INTEGER NOT NULL DEFAULT 0,
    actualizado TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
ALTER TABLE turmas ADD COLUMN curso_id INTEGER REFERENCES escola_cursos(id) ON DELETE SET NULL;
CREATE INDEX idx_turmas_curso ON turmas(curso_id);

-- As regras de avaliação de cada classe, como o site as tem (a fotografia `academico` das novidades). Com elas, as
-- pautas, os boletins e os resultados do KanGest fazem as contas do site; uma turma de uma classe que o site não tem
-- (ou um KanGest que não está ligado) fica com as da configuração da escola, como sempre.
CREATE TABLE escola_regras_do_site (
    classe TEXT PRIMARY KEY COLLATE NOCASE,
    ordem INTEGER,
    ciclo TEXT NOT NULL DEFAULT '',
    escala REAL NOT NULL DEFAULT 20,
    positiva REAL NOT NULL DEFAULT 10,
    peso_mac REAL NOT NULL DEFAULT 1,
    peso_npp REAL NOT NULL DEFAULT 1,
    peso_npt REAL NOT NULL DEFAULT 1,
    -- as casas decimais da MT (0 a 2)
    casas_mt INTEGER NOT NULL DEFAULT 2,
    -- a MFD às unidades (1) ou com uma casa (0); a CF faz-se sempre com a MFD exacta
    mfd_inteira INTEGER NOT NULL DEFAULT 1,
    -- % do exame na CF (o da classe, ou o da escola no site)
    peso_exame REAL NOT NULL DEFAULT 40,
    max_negativas INTEGER NOT NULL DEFAULT 2,
    -- uma negativa numa disciplina nuclear reprova
    nuclear_reprova INTEGER NOT NULL DEFAULT 1,
    -- faltas injustificadas numa disciplina que reprovam (0: sem limite)
    faltas_limite INTEGER NOT NULL DEFAULT 0,
    -- até quantas negativas se vai a recurso (0: a classe não tem recurso)
    recurso_max INTEGER NOT NULL DEFAULT 2,
    -- a nota do recurso é a CF (1), ou entra no lugar do exame (0)
    recurso_cf INTEGER NOT NULL DEFAULT 0,
    actualizado TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX idx_regras_do_site_ordem ON escola_regras_do_site(ordem);

-- O recurso lançado no site (Notas e pautas › Recurso): muda-se lá. Os lançados aqui ficam como estão.
ALTER TABLE exames ADD COLUMN recurso_do_site INTEGER NOT NULL DEFAULT 0;
