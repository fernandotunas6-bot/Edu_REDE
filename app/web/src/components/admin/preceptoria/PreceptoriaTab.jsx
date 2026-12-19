// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminViewNav, useSectionView } from '@/components/admin/shell/AdminViewNav';
import { adminPermissions } from '@/lib/adminSections';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { indexRegistry, loadRegistry } from '@/lib/churchRegistryApi';
import { registrySummary } from '@/lib/churchRegistrySummary';
import { alunosDaPreceptoria, contagemPorIgreja, situacaoDaIgreja } from '@/lib/preceptoria';
import DistrictsPanel from '@/components/admin/igreja/DistrictsPanel';
import ChurchesPanel from '@/components/admin/igreja/ChurchesPanel';
import PastorsPanel from '@/components/admin/igreja/PastorsPanel';
import FieldsPanel from '@/components/admin/igreja/FieldsPanel';
import RegistryImport from '@/components/admin/igreja/RegistryImport';
import { Spinner } from '@/components/admin/igreja/registryUi';
import ResumoDaPreceptoria from './ResumoDaPreceptoria';
import AlunosDaPreceptoria from './AlunosDaPreceptoria';

const REGISTO_VAZIO = { fields: [], districts: [], churches: [], pastors: [], assignments: [], provinces: [], municipalities: [] };

/**
 * A Preceptoria (lib/adminSections.js): os alunos por igreja e o registo das igrejas (campos, distritos, igrejas e
 * pastores). O preceptor e quem gere o registo escrevem nele; a secretaria e a direcção lêem-no e mudam a igreja dos
 * alunos, como o preceptor.
 */
export default function PreceptoriaTab() {
  const { isAdmin, hasPermission } = useAuth();
  const { toast } = useToast();
  const perms = useMemo(() => adminPermissions({ isAdmin, hasPermission }), [isAdmin, hasPermission]);
  const canEdit = perms.churchRegistryEdit;
  const veAlunos = perms.preceptoria;
  const sv = useSectionView('preceptoria', { perms });
  const tab = sv.view;
  const setTab = sv.setView;

  const [reg, setReg] = useState(REGISTO_VAZIO);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [alunos, setAlunos] = useState([]);
  const [erroAlunos, setErroAlunos] = useState('');
  // O filtro com que a lista dos alunos abre (de um número do Resumo ou de uma igreja); `vez` refaz a lista.
  const [filtro, setFiltro] = useState({ vez: 0 });

  const lerAlunos = useCallback(async () => {
    if (!veAlunos) return;
    try {
      setAlunos(await alunosDaPreceptoria());
      setErroAlunos('');
    } catch (err) {
      setErroAlunos(err.message);
    }
  }, [veAlunos]);

  const reload = useCallback(async () => {
    try {
      const [registo] = await Promise.all([loadRegistry(), lerAlunos()]);
      setReg(registo);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [lerAlunos]);
  useEffect(() => { reload(); }, [reload]);

  /** Corre uma operação do registo, avisa do resultado e volta a ler o registo. */
  const run = useCallback(async (fn, success) => {
    try {
      const out = await fn();
      toast({ title: typeof out === 'string' ? out : (success || 'Feito.') });
      setReg(await loadRegistry());
    } catch (err) {
      toast({ title: 'Não foi possível', description: err.message, variant: 'destructive' });
    }
  }, [toast]);

  const idx = useMemo(() => indexRegistry(reg), [reg]);
  const summary = useMemo(() => registrySummary(reg, idx), [reg, idx]);
  const porIgreja = useMemo(() => contagemPorIgreja(alunos), [alunos]);
  const semIgreja = useMemo(() => alunos.filter((a) => a.estado === 'activo' && situacaoDaIgreja(a) === 'sem').length, [alunos]);

  const verAlunos = useCallback((f) => {
    setFiltro((antes) => ({ ...f, vez: antes.vez + 1 }));
    setTab('alunos');
  }, [setTab]);

  if (loading) return <Spinner />;
  if (loadError) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm">
        <p className="font-semibold">Não foi possível ler o registo das igrejas.</p>
        <p className="mt-1 text-muted-foreground">{loadError}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => { setLoading(true); reload(); }}><RefreshCw className="mr-1.5 h-4 w-4" />Tentar de novo</Button>
      </div>
    );
  }

  const props = { reg, idx, canEdit, run };
  return (
    <div>
      {/* Título e descrição no cabeçalho do painel (lib/adminSections.js); aqui o acesso e as acções. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {canEdit ? 'Pode editar o registo das igrejas.' : 'O registo das igrejas é só de leitura: para o alterar, peça à preceptoria.'}
        </p>
        <Button variant="ghost" size="sm" onClick={reload}><RefreshCw className="mr-1.5 h-4 w-4" />Actualizar</Button>
      </div>
      <AdminViewNav
        state={sv}
        badges={{
          alunos: { count: semIgreja, tone: 'info' },
          distritos: { count: reg.districts.length, tone: 'count' },
          igrejas: { count: reg.churches.length, tone: 'count' },
          pastores: { count: reg.pastors.length, tone: 'count' },
          campos: { count: reg.fields.length, tone: 'count' },
        }}
      />

      {tab === 'resumo' && (
        <ResumoDaPreceptoria alunos={alunos} erroAlunos={erroAlunos} veAlunos={veAlunos} idx={idx} summary={summary}
          onVerAlunos={verAlunos} onVerRegisto={setTab} />
      )}
      {veAlunos && tab === 'alunos' && (
        <AlunosDaPreceptoria key={filtro.vez} alunos={alunos} erro={erroAlunos} reg={reg} idx={idx} filtroInicial={filtro}
          onMudou={lerAlunos} />
      )}
      {tab === 'igrejas' && <ChurchesPanel {...props} alunosPorIgreja={veAlunos ? porIgreja : null} onVerAlunos={veAlunos ? (igreja) => verAlunos({ igreja }) : null} />}
      {tab === 'distritos' && <DistrictsPanel {...props} />}
      {tab === 'pastores' && <PastorsPanel {...props} />}
      {tab === 'campos' && <FieldsPanel {...props} />}
      {canEdit && tab === 'importar' && <RegistryImport reg={reg} run={run} canEdit={canEdit} />}
    </div>
  );
}
