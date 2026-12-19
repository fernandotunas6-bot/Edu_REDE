-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- As salas da escola que vêm do site (modo escola; na fotografia académica: sinc/escola.rs `aplicar_academico`;
-- docs/GESTAO-ESCOLAR.md §20). Mudam-se no painel do site (Gestão escolar › Salas); aqui o formulário da turma e o
-- do horário propõem-nas, com os lugares. A sala da turma continua a ser o texto `turmas.sala`, que vai ao site com
-- a turma: lá fica ligada à sala do mesmo nome.
CREATE TABLE escola_salas (
    nome TEXT NOT NULL COLLATE NOCASE,
    -- o campus (o nome da escola física no site), vazio numa escola só
    campus TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
    tipo TEXT NOT NULL DEFAULT 'sala'
        CHECK (tipo IN ('sala', 'laboratorio', 'informatica', 'biblioteca', 'ginasio', 'auditorio', 'oficina', 'outra')),
    capacidade INTEGER NOT NULL DEFAULT 40 CHECK (capacidade BETWEEN 1 AND 300),
    activa INTEGER NOT NULL DEFAULT 1,
    actualizado TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    PRIMARY KEY (nome, campus)
);
