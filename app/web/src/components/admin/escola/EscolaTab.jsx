// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminViewNav, useSectionView } from '@/components/admin/shell/AdminViewNav';
import { NativeSelect, Spinner } from '@/components/admin/igreja/registryUi';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { adminPermissions } from '@/lib/adminSections';
import { ordenarAnos } from '@/lib/escola';
import { carregarReferencia } from '@/lib/escolaApi';
import AlunosPanel from './AlunosPanel';
import MatriculasPanel from './MatriculasPanel';
import TurmasPanel from './TurmasPanel';
import SalasPanel from './SalasPanel';
import CargasPanel from './CargasPanel';
import TesourariaPanel from './TesourariaPanel';
import NotasPanel from './NotasPanel';
import PlanoPanel from './PlanoPanel';
import AvaliacaoPanel from './AvaliacaoPanel';
import CursosPanel from './CursosPanel';
import DireccaoPanel from './DireccaoPanel';
import PreInscricoesPanel from './PreInscricoesPanel';
import AvisosPanel from './AvisosPanel';
import EstadoPanel from './EstadoPanel';

/**
 * Gestão escolar no painel: as vistas de cada área da escola (secretaria, tesouraria, pedagógico, direcção), com o
 * mesmo aspecto das outras secções. O ano lectivo escolhido no topo vale para todas as vistas.
 */
export default function EscolaTab() {
  const { isAdmin, hasPermission } = useAuth();
  const perms = useMemo(() => adminPermissions({ isAdmin, hasPermission }), [isAdmin, hasPermission]);
  const { toast } = useToast();
  const sv = useSectionView('escola', { perms });
  const [ref, setRef] = useState(null);
  const [erro, setErro] = useState('');
  const [anoId, setAnoId] = useState('');

  const recarregar = useCallback(async () => {
    try {
      const r = await carregarReferencia();
      setRef(r);
      setErro('');
      setAnoId((agora) => (r.anos.some((a) => a.id === agora) ? agora : (r.anos.find((a) => a.activo) || r.anos[0])?.id || ''));
    } catch (e) {
      setErro(e.message);
    }
  }, []);
  useEffect(() => { recarregar(); }, [recarregar]);

  /** Corre uma operação, mostra o resultado e volta a ler. Devolve o que a operação devolveu (ou null se falhou). */
  const correr = useCallback(async (fn, sucesso, { recarregarReferencia = false } = {}) => {
    try {
      const out = await fn();
      if (sucesso) toast({ title: typeof sucesso === 'function' ? sucesso(out) : sucesso });
      if (recarregarReferencia) await recarregar();
      return out ?? true;
    } catch (e) {
      toast({ title: 'Não foi possível', description: e.message, variant: 'destructive' });
      return null;
    }
  }, [toast, recarregar]);

  if (erro) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm">
        <p className="font-semibold">Não foi possível abrir a gestão escolar.</p>
        <p className="mt-1 text-muted-foreground">{erro}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={recarregar}><RefreshCw className="mr-1.5 h-4 w-4" />Tentar de novo</Button>
      </div>
    );
  }
  if (!ref) return <Spinner />;

  const anos = ordenarAnos(ref.anos);
  const ano = anos.find((a) => a.id === anoId) || null;
  const comum = { referencia: ref, ano, perms, correr, recarregar };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Ano lectivo</span>
          <NativeSelect value={anoId} onChange={setAnoId} className="w-40" aria-label="Ano lectivo">
            {!anos.length && <option value="">— nenhum —</option>}
            {anos.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.activo ? ' (activo)' : ''}</option>)}
          </NativeSelect>
        </div>
        <Button variant="ghost" size="sm" onClick={recarregar}><RefreshCw className="mr-1.5 h-4 w-4" />Actualizar</Button>
      </div>
      <AdminViewNav state={sv} />
      {!ano && !['direccao', 'plano', 'cursos', 'avaliacao', 'pre-inscricoes', 'avisos', 'salas', 'estado'].includes(sv.view) ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Ainda não há anos lectivos. {perms.escolaDireccao ? 'Crie o primeiro em «Ano lectivo».' : 'A direcção cria-o em «Ano lectivo».'}
        </div>
      ) : (
        <>
          {sv.view === 'alunos' && <AlunosPanel {...comum} />}
          {sv.view === 'matriculas' && <MatriculasPanel {...comum} />}
          {sv.view === 'pre-inscricoes' && <PreInscricoesPanel {...comum} />}
          {sv.view === 'avisos' && <AvisosPanel {...comum} />}
          {sv.view === 'turmas' && <TurmasPanel {...comum} />}
          {sv.view === 'salas' && <SalasPanel {...comum} />}
          {sv.view === 'cargas' && <CargasPanel {...comum} />}
          {sv.view === 'tesouraria' && <TesourariaPanel {...comum} />}
          {sv.view === 'notas' && <NotasPanel {...comum} />}
          {sv.view === 'cursos' && <CursosPanel {...comum} />}
          {sv.view === 'plano' && <PlanoPanel {...comum} />}
          {sv.view === 'avaliacao' && <AvaliacaoPanel {...comum} />}
          {sv.view === 'direccao' && <DireccaoPanel {...comum} />}
          {sv.view === 'estado' && <EstadoPanel {...comum} />}
        </>
      )}
    </div>
  );
}
