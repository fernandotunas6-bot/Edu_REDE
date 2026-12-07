-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A escola do KanGest no site (modo escola; sinc/escola.rs; docs/GESTAO-ESCOLAR.md §8). Os anos lectivos, as turmas,
-- os alunos (com o encarregado), as matrículas e as facturas das propinas seguem para o site, que os mostra no painel
-- dos alunos, dos encarregados e dos professores. O KanGest manda: no site ficam só de leitura.
--
-- O que o site respondeu a cada registo, com a versão (o registo como foi, em texto): um registo que mude volta a
-- seguir. Os estados: feita, espera (falta outro registo no site; um minuto depois), recusada (um dia depois),
-- nao_manda (este posto não manda na escola do site; a escola pára uma hora) e erro (cada vez mais tarde).
CREATE TABLE escola_enviados (
    tipo TEXT NOT NULL,                            -- ano, turma, aluno, matricula, cobranca
    id INTEGER NOT NULL,                           -- o id local (a cobrança: o id do documento)
    versao TEXT NOT NULL,
    estado TEXT NOT NULL,
    erro TEXT NOT NULL DEFAULT '',
    tentativas INTEGER NOT NULL DEFAULT 0,
    proximo_em INTEGER NOT NULL DEFAULT 0,
    em TEXT NOT NULL,
    PRIMARY KEY (tipo, id)
);
CREATE INDEX idx_escola_enviados_estado ON escola_enviados(estado, proximo_em);
