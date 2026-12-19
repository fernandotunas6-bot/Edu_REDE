-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- As pré-inscrições do site no KanGest (modo escola; sinc/escola.rs; docs/GESTAO-ESCOLAR.md §9). Com este KanGest a
-- mandar na escola do site, as pré-inscrições que os encarregados fazem no site chegam com cada sincronização (as
-- novidades, como as encomendas da loja), e a secretaria matricula a partir delas em Escola → Pré-inscrições do site.
--
-- É uma cópia: muda-se no site (o estado, a nota interna), e uma que o site apaga sai também daqui. Os dados todos,
-- como vieram, ficam em `dados` (JSON); as colunas à parte são as que a lista mostra e procura.
CREATE TABLE escola_pre_inscricoes_site (
    id TEXT PRIMARY KEY,                           -- o id no site
    numero TEXT NOT NULL,                          -- PI-2026-00001
    estado TEXT NOT NULL,                          -- pendente, contactada, aceite, recusada, desistiu, convertida
    criada_em TEXT NOT NULL DEFAULT '',
    actualizada_em TEXT NOT NULL DEFAULT '',
    aluno_nome TEXT NOT NULL DEFAULT '',
    classe TEXT NOT NULL DEFAULT '',
    encarregado_nome TEXT NOT NULL DEFAULT '',
    encarregado_telefone TEXT NOT NULL DEFAULT '',
    dados TEXT NOT NULL DEFAULT '{}',
    recebida_em TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX idx_pre_inscricoes_site_numero ON escola_pre_inscricoes_site(numero);
CREATE INDEX idx_pre_inscricoes_site_estado ON escola_pre_inscricoes_site(estado, criada_em);

-- O aluno que veio de uma pré-inscrição: o número dela segue para o site com a ficha, e a pré-inscrição passa lá a
-- «Já é aluno».
ALTER TABLE alunos ADD COLUMN pre_inscricao TEXT;
CREATE INDEX idx_alunos_pre_inscricao ON alunos(pre_inscricao) WHERE pre_inscricao IS NOT NULL;
