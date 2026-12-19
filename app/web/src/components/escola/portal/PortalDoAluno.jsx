// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useState } from 'react';
import { GraduationCap, UserRound } from 'lucide-react';
import { Separadores } from '@/components/admin/escola/escolaUi';
import { PARENTESCOS } from '@/lib/escola';
import { portalDoAluno } from '@/lib/escolaApi';
import { ABAS_DO_ALUNO } from '@/lib/portalDaFamilia';
import { Carregando, Erro, HorarioDaTurma, NotasDoAluno, PropinasDoAluno } from './partes';
import ResumoDoAluno from './ResumoDoAluno';
import FaltasDoAluno from './FaltasDoAluno';
import PercursoDoAluno from './PercursoDoAluno';
import ProfessoresDoAluno from './ProfessoresDoAluno';
import SalaDeAula from '@/components/escola/sala/SalaDeAula';

/** Os separadores que precisam do que devolve escola_portal (os outros lêem o seu bocado sozinhos). */
const PRECISAM_DO_PORTAL = new Set(['resumo', 'faltas', 'percurso', 'professores']);

/**
 * O portal do aluno em «A minha escola» (Fase C, como o portal da família do PowerSchool): o resumo do que pede
 * atenção, a sala de aula da turma (Fase D: os trabalhos para entregar, os materiais e os avisos), o boletim, a assiduidade com os pedidos de justificação, as propinas, o horário, o percurso na escola e os
 * professores. Serve o aluno e o encarregado; os avisos da escola abrem /escola?aluno=…&aba=… no separador certo.
 */
export default function PortalDoAluno({ aluno, educando = false, abaInicial = '' }) {
  const m = aluno.matricula;
  const possivel = (id) => ABAS_DO_ALUNO.includes(id) && (m || !['horario', 'professores', 'sala'].includes(id));
  const [aba, setAba] = useState(possivel(abaInicial) ? abaInicial : 'resumo');
  const [portal, setPortal] = useState(null);
  const [erro, setErro] = useState('');

  const ler = useCallback(async () => {
    try {
      setPortal(await portalDoAluno(aluno.id));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [aluno.id]);
  useEffect(() => { ler(); }, [ler]);

  const director = portal?.matricula?.director;
  let conteudo;
  if (PRECISAM_DO_PORTAL.has(aba) && !portal) {
    conteudo = erro ? <Erro>{erro}</Erro> : <Carregando />;
  } else if (aba === 'resumo') {
    conteudo = <ResumoDoAluno portal={portal} onAba={setAba} onMudou={ler} />;
  } else if (aba === 'sala' && m) {
    conteudo = <SalaDeAula turmaId={m.turma_id} alunoId={aluno.id} />;
  } else if (aba === 'notas') {
    conteudo = m ? <NotasDoAluno matriculaId={m.id} /> : <p className="text-sm text-muted-foreground">Ainda não há matrícula este ano.</p>;
  } else if (aba === 'faltas') {
    conteudo = <FaltasDoAluno portal={portal} onMudou={ler} />;
  } else if (aba === 'propinas') {
    conteudo = <PropinasDoAluno alunoId={aluno.id} />;
  } else if (aba === 'horario' && m) {
    conteudo = <HorarioDaTurma turmaId={m.turma_id} />;
  } else if (aba === 'percurso') {
    conteudo = <PercursoDoAluno portal={portal} />;
  } else if (aba === 'professores') {
    conteudo = <ProfessoresDoAluno portal={portal} />;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border p-4">
        <p className="flex items-center gap-2 text-lg font-semibold"><GraduationCap className="h-5 w-5 text-primary" aria-hidden="true" />{aluno.nome}</p>
        <p className="text-sm text-muted-foreground">
          Processo {aluno.numero_processo}
          {m ? ` · ${m.classe} ${m.turma} · ${m.ano}` : ' · sem matrícula este ano'}
          {educando && aluno.parentesco ? ` · ${PARENTESCOS[aluno.parentesco] || ''}` : ''}
        </p>
        {director && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <UserRound className="h-4 w-4" aria-hidden="true" />Direcção de turma: <span className="font-medium text-foreground">{director}</span>
          </p>
        )}
      </div>
      <Separadores activo={aba} onChange={setAba} itens={[
        { id: 'resumo', label: 'Resumo' },
        m && { id: 'sala', label: 'Sala de aula' },
        { id: 'notas', label: 'Notas' },
        { id: 'faltas', label: 'Faltas' },
        { id: 'propinas', label: 'Propinas' },
        m && { id: 'horario', label: 'Horário' },
        { id: 'percurso', label: 'Percurso' },
        m && { id: 'professores', label: 'Professores' },
      ]} />
      <div role="tabpanel">{conteudo}</div>
    </div>
  );
}
