// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A escola no site (src-tauri/src/sinc/escola.rs): os anos, as turmas, os alunos, as matrículas, as facturas e os
// recibos seguem para o site da escola, que os mostra no painel dos alunos, dos encarregados e dos professores.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { call } from "@/lib/api";
import { Card } from "@/components/ui";

export type EscolaNoSiteEstado = {
  modo_escola: boolean;
  ligado: boolean;
  por_enviar: number;
  no_site: number;
  em_espera: number;
  recusados: number;
  nao_manda: boolean;
  ultimo_erro: string | null;
};

/** O que o cartão diz, numa frase. */
export function resumoDaEscolaNoSite(e: EscolaNoSiteEstado): string {
  if (!e.ligado) return "Desligado neste computador: a escola não segue para o site.";
  if (e.nao_manda)
    return "O site diz que este posto não manda na escola: ligue «Manda na escola» no painel do site (Configurações → KanGest → Postos) e depois «Enviar sozinho» aqui, para tentar já.";
  const partes = [
    e.no_site ? `${e.no_site} registos no site` : "",
    e.por_enviar ? `${e.por_enviar} à espera (até 200 por volta da sincronização)` : "",
    e.em_espera ? `${e.em_espera} esperam por outro registo no site` : "",
    e.recusados ? `${e.recusados} não foram aceites${e.ultimo_erro ? `: ${e.ultimo_erro}` : ""}` : "",
  ].filter(Boolean);
  return `Os alunos, as matrículas, as propinas e os recibos seguem para o site da escola, só de leitura: muda-se e recebe-se aqui.${partes.length ? ` ${partes.join("; ")}.` : ""}`;
}

export function EscolaNoSite() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["escola-no-site"],
    queryFn: () => call<EscolaNoSiteEstado>("loja.escola.estado"),
    refetchInterval: 60_000,
    retry: false,
  });
  const e = q.data;
  if (!e || !e.modo_escola) return null;
  async function ligar(ligado: boolean) {
    try {
      qc.setQueryData(["escola-no-site"], await call<EscolaNoSiteEstado>("loja.escola.ligar", { ligado }));
    } catch (err) {
      toast.error((err as Error).message);
    }
  }
  return (
    <Card className="flex flex-wrap items-center gap-3 p-4 text-[13.5px]" aria-label="A escola no site">
      <div className="min-w-0 flex-1">
        <div className="font-medium">A escola no site</div>
        <div className={e.nao_manda ? "text-danger" : "text-ink-3"}>{resumoDaEscolaNoSite(e)}</div>
      </div>
      <label className="flex items-center gap-2 text-ink-2">
        <input type="checkbox" checked={e.ligado} onChange={(ev) => void ligar(ev.target.checked)} />
        Enviar sozinho
      </label>
    </Card>
  );
}
