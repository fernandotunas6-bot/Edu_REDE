// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataTable, Pill } from '@/components/admin/igreja/registryUi';
import { ESTADOS_DA_MATRICULA, SITUACOES } from '@/lib/escola';
import { media } from '@/lib/portalDaFamilia';
import { NotasDoAluno } from './partes';

/**
 * O percurso do aluno na escola (como o «Grade History» do PowerSchool): cada ano, com a classe, a turma e o
 * resultado; o boletim de cada ano abre por baixo.
 */
export default function PercursoDoAluno({ portal }) {
  const anos = portal.percurso || [];
  const [aberto, setAberto] = useState(null);
  return (
    <div className="space-y-4">
      <DataTable head={['Ano lectivo', 'Classe', 'Turma', 'Resultado', 'Média', '']} empty="Ainda não há anos na escola.">
        {anos.map((p) => {
          const situacao = SITUACOES[p.resultado?.situacao];
          return (
            <tr key={p.matricula_id} className={p.actual ? 'bg-primary/5' : ''}>
              <td className="px-3 py-2 font-medium tabular-nums">
                {p.ano}{p.actual && <span className="ml-2 text-xs font-normal text-muted-foreground">(este ano)</span>}
              </td>
              <td className="px-3 py-2">{p.classe}</td>
              <td className="px-3 py-2">{p.turma}</td>
              <td className="px-3 py-2">
                {situacao ? <Pill tone={situacao.tone}>{situacao.label}</Pill> : <Pill>{ESTADOS_DA_MATRICULA[p.estado]?.label || p.estado}</Pill>}
              </td>
              <td className="px-3 py-2 tabular-nums">{media(p.resultado?.media) || '—'}</td>
              <td className="px-3 py-2 text-right">
                <Button size="sm" variant={aberto === p.matricula_id ? 'default' : 'outline'} aria-expanded={aberto === p.matricula_id}
                  onClick={() => setAberto((x) => (x === p.matricula_id ? null : p.matricula_id))}>
                  {aberto === p.matricula_id ? 'Fechar o boletim' : 'Ver o boletim'}
                </Button>
              </td>
            </tr>
          );
        })}
      </DataTable>
      {aberto && <NotasDoAluno key={aberto} matriculaId={aberto} />}
    </div>
  );
}
