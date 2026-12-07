// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import CabecalhoDaEscola from '@/components/escola/CabecalhoDaEscola';
import { useMarca } from '@/hooks/useMarca';
import { useToast } from '@/hooks/use-toast';
import { PAGINAS, imprimirElemento } from '@/lib/imprimirElemento';
import { cn } from '@/lib/utils';

const NUMERICOS = new Set(['numero', 'nota', 'kz']);

/**
 * O botão «Exportar» das listas da escola: Excel (.xlsx), CSV e impressão em A4 (lib/escolaExportar.js). `obter`
 * recebe o módulo das exportações (carregado só quando se carrega no botão) e devolve a folha, ou as folhas, a
 * exportar; pode ser assíncrono (ler o que a lista no ecrã não tem, como os encarregados). `nome` dá o nome do
 * ficheiro. Sem `imprimir` (a pauta, que já tem o seu papel), o menu só tem o Excel e o CSV.
 */
export default function Exportar({ obter, nome, nomeDaEscola = '', imprimir = true, disabled = false, rotulo = 'Exportar', className }) {
  const { toast } = useToast();
  const marca = useMarca();
  const [ocupado, setOcupado] = useState(false);
  const [aImprimir, setAImprimir] = useState(null);
  const papel = useRef(null);

  const fazer = async (como) => {
    setOcupado(true);
    try {
      const m = await import('@/lib/escolaExportar');
      const folhas = [].concat(await obter(m)).filter(Boolean);
      const escola = String(nomeDaEscola || '').trim() || marca.nome;
      if (como === 'xlsx') m.descarregar(m.paraXlsx(folhas, { escola }), m.nomeDoFicheiro(nome, 'xlsx'));
      else if (como === 'csv') m.descarregar(m.paraCsv(folhas), m.nomeDoFicheiro(nome, 'csv'));
      else setAImprimir({ folhas, formatar: m.formatarCelula, quando: m.momento() });
    } catch (e) {
      toast({ title: 'Não foi possível exportar', description: e.message, variant: 'destructive' });
    } finally {
      setOcupado(false);
    }
  };

  // a folha de impressão é desenhada escondida e copiada para o quadro da impressão logo a seguir
  useEffect(() => {
    if (!aImprimir || !papel.current) return;
    const deitada = aImprimir.folhas.some((f) => f.deitada);
    imprimirElemento(papel.current, { titulo: aImprimir.folhas[0]?.titulo || nome, pagina: deitada ? PAGINAS.a4Deitada : PAGINAS.a4 });
    setAImprimir(null);
  }, [aImprimir, nome]);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={disabled || ocupado} className={className}>
            {ocupado ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}{rotulo}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => fazer('xlsx')}><FileSpreadsheet className="mr-2 h-4 w-4" />Excel (.xlsx)</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fazer('csv')}><FileText className="mr-2 h-4 w-4" />CSV (.csv)</DropdownMenuItem>
          {imprimir && <DropdownMenuItem onSelect={() => fazer('imprimir')}><Printer className="mr-2 h-4 w-4" />Imprimir</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {aImprimir && (
        <div className="hidden" aria-hidden="true">
          <FolhasImpressas ref={papel} {...aImprimir} nomeDaEscola={nomeDaEscola} />
        </div>
      )}
    </>
  );
}

/** As folhas em papel: o cabeçalho da escola, o título, a tabela (com os totais a negrito) e a data; uma por página. */
export const FolhasImpressas = React.forwardRef(function FolhasImpressas({ folhas, formatar, quando, nomeDaEscola = '' }, ref) {
  return (
    <div ref={ref} className="bg-white text-black" data-folhas-impressas>
      {folhas.map((f, i) => (
        <section key={`${f.nome}-${i}`} style={i ? { breakBefore: 'page' } : undefined}>
          <CabecalhoDaEscola nomeDaEscola={nomeDaEscola} className="mb-2" />
          <p className="text-base font-bold">{f.titulo}</p>
          {f.subtitulo && <p className="text-xs text-muted-foreground">{f.subtitulo}</p>}
          <table className="mt-2 w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-muted/60">
                {f.colunas.map((c) => (
                  <th key={c.titulo} className={cn('border border-border px-1.5 py-1', NUMERICOS.has(c.tipo) ? 'text-right' : 'text-left')}>{c.titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {f.linhas.map((l, j) => (
                <tr key={j}>
                  {l.map((v, k) => (
                    <td key={k} className={cn('border border-border px-1.5 py-0.5', NUMERICOS.has(f.colunas[k]?.tipo) && 'text-right tabular-nums')}>
                      {formatar(v, f.colunas[k]?.tipo)}
                    </td>
                  ))}
                </tr>
              ))}
              {(f.rodape || []).map((l, j) => (
                <tr key={`r${j}`} className="font-semibold">
                  {l.map((v, k) => (
                    <td key={k} className={cn('border border-border px-1.5 py-0.5', NUMERICOS.has(f.colunas[k]?.tipo) && 'text-right tabular-nums')}>
                      {formatar(v, f.colunas[k]?.tipo)}
                    </td>
                  ))}
                </tr>
              ))}
              {!f.linhas.length && (
                <tr><td colSpan={f.colunas.length} className="border border-border px-3 py-4 text-center text-muted-foreground">Sem linhas.</td></tr>
              )}
            </tbody>
          </table>
          <p className="mt-1 text-[10px] text-muted-foreground">Impresso em {quando}</p>
        </section>
      ))}
    </div>
  );
});
