// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminViewNav, useSectionView } from '@/components/admin/shell/AdminViewNav';
import { adminPermissions } from '@/lib/adminSections';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { estadoDaNoticia, listarEventos, listarNoticias } from '@/lib/siteDaEscola';
import NoticiasDoSite from './NoticiasDoSite';
import EventosDoSite from './EventosDoSite';

/**
 * O «Site da escola» no painel (lib/adminSections.js, migração 20261208090000_site_do_colegio): as notícias de
 * /noticias e os eventos de /calendario. Escrevem a direcção, a secretaria e quem tem o «Marketing», como a base de
 * dados deixa (private.escola_pode_o_site).
 */
export default function SiteDaEscolaTab() {
  const { isAdmin, hasPermission } = useAuth();
  const { toast } = useToast();
  const perms = useMemo(() => adminPermissions({ isAdmin, hasPermission }), [isAdmin, hasPermission]);
  const sv = useSectionView('site-escola', { perms });
  const [noticias, setNoticias] = useState(null);
  const [eventos, setEventos] = useState(null);
  const [erro, setErro] = useState('');

  const ler = useCallback(async () => {
    try {
      const [n, e] = await Promise.all([listarNoticias(), listarEventos()]);
      setNoticias(n);
      setEventos(e);
      setErro('');
    } catch (err) {
      setErro(err.message);
      setNoticias((a) => a || []);
      setEventos((a) => a || []);
    }
  }, []);
  useEffect(() => { ler(); }, [ler]);

  if (!noticias || !eventos) {
    return <p className="py-10 text-center text-sm text-muted-foreground">A carregar…</p>;
  }
  const rascunhos = noticias.filter((n) => estadoDaNoticia(n) === 'rascunho').length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          O que escrever aqui aparece no site: nas notícias, no calendário e na página inicial.
        </p>
        <Button variant="ghost" size="sm" onClick={ler}><RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />Actualizar</Button>
      </div>
      {erro && <p role="alert" className="mb-4 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>}
      <AdminViewNav
        state={sv}
        badges={{ noticias: rascunhos ? { count: rascunhos, tone: 'info' } : null, calendario: { count: eventos.length, tone: 'count' } }}
      />
      {sv.view === 'noticias' && <NoticiasDoSite noticias={noticias} onMudou={ler} toast={toast} />}
      {sv.view === 'calendario' && <EventosDoSite eventos={eventos} onMudou={ler} toast={toast} />}
    </div>
  );
}
