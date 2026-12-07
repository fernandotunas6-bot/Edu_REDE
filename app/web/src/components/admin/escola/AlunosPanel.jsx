// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import { ESTADOS_DO_ALUNO, nomeDaTurma, normalizar } from '@/lib/escola';
import { encarregadosPrincipais, alunos as lerAlunos, matriculasDoAno, turmasDoAno } from '@/lib/escolaApi';
import Exportar from '@/components/escola/Exportar';
import FichaDoAluno from './FichaDoAluno';

/**
 * Os alunos da escola: a lista com a turma do ano escolhido, e a ficha de cada um (dados, encarregados, matrículas e
 * conta do site). A secretaria escreve; as outras áreas da escola consultam.
 */
export default function AlunosPanel({ referencia, ano, perms, correr }) {
  const [lista, setLista] = useState(null);
  const [matriculas, setMatriculas] = useState({});
  const [turmas, setTurmas] = useState([]);
  const [busca, setBusca] = useState('');
  const [estado, setEstado] = useState('activo');
  const [turmaId, setTurmaId] = useState('');
  const [aberto, setAberto] = useState(null);
  const [erro, setErro] = useState('');

  const ler = useCallback(async () => {
    try {
      const [a, m, t] = await Promise.all([lerAlunos(), matriculasDoAno(ano.id), turmasDoAno(ano.id)]);
      setLista(a);
      setMatriculas(m);
      setTurmas(t);
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, [ano.id]);
  useEffect(() => { ler(); }, [ler]);

  const turmaPorId = useMemo(() => new Map(turmas.map((t) => [t.id, t])), [turmas]);
  const visiveis = useMemo(() => {
    const q = normalizar(busca);
    return (lista || []).filter((a) => {
      if (estado && a.estado !== estado) return false;
      const m = matriculas[a.id];
      if (turmaId === '-' && m) return false;
      if (turmaId && turmaId !== '-' && m?.turma_id !== turmaId) return false;
      return !q || normalizar(a.nome).includes(q) || normalizar(a.numero_processo).includes(q) || normalizar(a.documento).includes(q);
    });
  }, [lista, busca, estado, turmaId, matriculas]);

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!lista) return <Spinner />;

  // a lista exportada é a do ecrã (com os filtros), com o encarregado principal de cada aluno
  const exportar = async (m) => {
    const encarregados = await encarregadosPrincipais().catch(() => ({}));
    const filtro = [
      estado ? ESTADOS_DO_ALUNO[estado]?.label : 'Todos os estados',
      turmaId === '-' ? `Sem matrícula em ${ano.nome}` : turmaId && nomeDaTurma(turmaPorId.get(turmaId)),
      busca.trim() && `procura «${busca.trim()}»`,
    ].filter(Boolean).join(' · ');
    return m.folhaDosAlunos({ alunos: visiveis, matriculas, turmaPorId, encarregados, ano, filtro });
  };

  return (
    <div>
      <Toolbar>
        <SearchBox value={busca} onChange={setBusca} placeholder="Nome, processo ou BI…" />
        <NativeSelect value={estado} onChange={setEstado} className="w-40" aria-label="Estado">
          <option value="">Todos os estados</option>
          {Object.entries(ESTADOS_DO_ALUNO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </NativeSelect>
        <NativeSelect value={turmaId} onChange={setTurmaId} className="w-52" aria-label="Turma">
          <option value="">Todas as turmas</option>
          <option value="-">Sem matrícula em {ano.nome}</option>
          {turmas.map((t) => <option key={t.id} value={t.id}>{nomeDaTurma(t)}</option>)}
        </NativeSelect>
        <span className="ml-auto flex gap-2">
          <Exportar obter={exportar} nome={`Alunos ${ano.nome}`} nomeDaEscola={referencia.configuracao?.nome_da_escola} disabled={!visiveis.length} />
          {perms.escolaSecretaria && (
            <Button size="sm" onClick={() => setAberto('novo')}><Plus className="mr-1.5 h-4 w-4" />Novo aluno</Button>
          )}
        </span>
      </Toolbar>

      <DataTable head={['Processo', 'Nome', `Turma em ${ano.nome}`, 'Estado', '']} count={visiveis.length} empty={lista.length ? 'Nenhum aluno com estes filtros.' : 'Ainda não há alunos. Comece por «Novo aluno».'}>
        {visiveis.map((a) => {
          const m = matriculas[a.id];
          const t = m && turmaPorId.get(m.turma_id);
          return (
            <tr key={a.id} className="hover:bg-muted/40">
              <td className="px-3 py-2 tabular-nums text-muted-foreground">{a.numero_processo}</td>
              <td className="px-3 py-2">
                <button type="button" className="text-left font-medium hover:underline" onClick={() => setAberto(a.id)}>{a.nome}</button>
                {a.profile_id && <UserRound className="ml-1.5 inline h-3.5 w-3.5 text-muted-foreground" aria-label="Tem conta no site" />}
              </td>
              <td className="px-3 py-2">{t ? nomeDaTurma(t) : <span className="text-muted-foreground">—</span>}</td>
              <td className="px-3 py-2"><Pill tone={ESTADOS_DO_ALUNO[a.estado]?.tone}>{ESTADOS_DO_ALUNO[a.estado]?.label || a.estado}</Pill></td>
              <td className="px-3 py-2 text-right">
                <Button variant="ghost" size="sm" onClick={() => setAberto(a.id)}>Abrir ficha</Button>
              </td>
            </tr>
          );
        })}
      </DataTable>

      {aberto && (
        <FichaDoAluno
          alunoId={aberto === 'novo' ? null : aberto}
          aluno={aberto === 'novo' ? null : lista.find((a) => a.id === aberto)}
          referencia={referencia}
          ano={ano}
          turmas={turmas}
          perms={perms}
          correr={correr}
          onMudou={ler}
          onCriado={(novo) => { ler(); setAberto(novo.id); }}
          onFechar={() => setAberto(null)}
        />
      )}
    </div>
  );
}
