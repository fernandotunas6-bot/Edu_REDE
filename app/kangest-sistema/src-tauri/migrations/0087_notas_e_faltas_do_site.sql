-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- As notas, os exames e as faltas do site no KanGest (modo escola; sinc/escola.rs; docs/GESTAO-ESCOLAR.md §8). Os
-- professores lançam-nos no site; o KanGest que manda na escola recebe-os com a sincronização, para as pautas, os
-- boletins e o mapa de aproveitamento impressos aqui.
--
-- `do_site`: a linha veio do site. Muda-se lá (o KanGest recusa mudá-la) e sai daqui quando sai de lá. As outras (as
-- que se lançam no KanGest) ficam como estão, a não ser que o site mande a mesma (a mesma disciplina e trimestre, ou o
-- mesmo dia): aí vale a do site.
ALTER TABLE avaliacoes ADD COLUMN do_site INTEGER NOT NULL DEFAULT 0;
ALTER TABLE exames ADD COLUMN do_site INTEGER NOT NULL DEFAULT 0;
ALTER TABLE faltas ADD COLUMN do_site INTEGER NOT NULL DEFAULT 0;
-- os tempos lectivos dessa falta (o site marca as faltas por tempo; duas aulas de LP no mesmo dia são 2 faltas)
ALTER TABLE faltas ADD COLUMN tempos INTEGER NOT NULL DEFAULT 1 CHECK (tempos BETWEEN 1 AND 12);
