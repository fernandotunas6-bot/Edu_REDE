// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// As pré-inscrições do site (services/escola_pre_inscricoes.rs; sinc/escola.rs): a cópia que chega com cada
// sincronização ao KanGest que manda na escola do site. «Matricular» abre a matrícula com os dados já preenchidos; o
// aluno segue para o site com o número da pré-inscrição, e lá ela passa a «Já é aluno». O estado e a nota interna
// mudam-se no painel do site.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { ClipboardList, Search } from "lucide-react";
import { call, NA_APP } from "@/lib/api";
import { Badge, BlocoCarregando, Button, Card, Empty, Input, Table, Td, Th } from "@/components/ui";

/** Uma pré-inscrição do site, como o site a manda (public.kangest_escola_novidades), com o aluno daqui que já veio dela. */
export interface PreInscricaoSite {
  id: string;
  numero: string;
  estado: "pendente" | "contactada" | "aceite" | "recusada" | "desistiu" | "convertida";
  criada_em: string;
  ano: string | null;
  classe: string | null;
  classe_ordem: number | null;
  curso: string | null;
  campus: string | null;
  tipo: "novo" | "transferencia";
  aluno_nome: string;
  data_nascimento: string | null;
  sexo: "M" | "F" | null;
  escola_anterior: string;
  necessidades_especiais: string;
  encarregado_nome: string;
  encarregado_telefone: string;
  encarregado_email: string;
  parentesco: string;
  observacoes: string;
  nota_interna: string;
  aluno: { id: number; processo: string; nome: string } | null;
}
interface Lista {
  lista: PreInscricaoSite[];
  por_tratar: number;
  recebidas: boolean;
}

const ESTADOS: Record<PreInscricaoSite["estado"], { label: string; tone: "neutral" | "brand" | "ok" | "danger" | "accent" }> = {
  pendente: { label: "Por tratar", tone: "danger" },
  contactada: { label: "Contactada", tone: "accent" },
  aceite: { label: "Aceite", tone: "brand" },
  recusada: { label: "Recusada", tone: "neutral" },
  desistiu: { label: "Desistiu", tone: "neutral" },
  convertida: { label: "Já é aluno", tone: "ok" },
};

/** Uma data e hora do site (ISO, em UTC) na hora deste computador: «01/12/2026» ou «01/12/2026, 10:00». */
function quando(iso: string | null | undefined, comHora = false): string {
  const d = iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "—";
  return comHora
    ? d.toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const PARENTESCO: Record<string, string> = {
  pai: "pai", mae: "mãe", tutor: "tutor", avo: "avô/avó", tio: "tio/tia", irmao: "irmão/irmã", encarregado: "encarregado", outro: "outro",
};

export function PreInscricoes({ onMatricular }: { onMatricular: (p: PreInscricaoSite) => void }) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [todas, setTodas] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const r = useQuery({
    queryKey: ["escola-pre-inscricoes", q, todas],
    queryFn: () => call<Lista>("escola.preInscricoesSite", { q: q.trim() || null, todas }),
    refetchInterval: 60000,
  });
  // tempo real: a sincronização avisa quando chegam ou mudam (sinc/mod.rs)
  useEffect(() => {
    if (!NA_APP) return;
    let desligar: (() => void) | undefined;
    let fechado = false;
    void listen("escola-pre-inscricoes", () => qc.invalidateQueries({ queryKey: ["escola-pre-inscricoes"] })).then((f) => {
      if (fechado) f();
      else desligar = f;
    });
    return () => {
      fechado = true;
      desligar?.();
    };
  }, [qc]);

  const d = r.data;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center gap-2 font-semibold">
          <ClipboardList className="size-4 text-brand" /> Pré-inscrições do site
          {!!d?.por_tratar && <Badge tone="danger">{d.por_tratar} por matricular</Badge>}
        </div>
        <p className="mt-1 max-w-3xl text-[13px] text-ink-2">
          {d && !d.recebidas
            ? "Ainda não chegou nenhuma. As pré-inscrições do site chegam com a sincronização, só ao KanGest que manda na escola do site (painel do site › Configurações › KanGest › Postos)."
            : "Os pedidos que os encarregados fizeram no site. «Matricular» abre a matrícula com os dados já preenchidos; quando o aluno chega ao site, a pré-inscrição passa lá a «Já é aluno». O estado e as notas internas mudam-se no painel do site."}
        </p>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" placeholder="Aluno, encarregado, telefone ou PI-…" value={q} onChange={(ev) => setQ(ev.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Também as fechadas (recusadas, desistências, já alunos)
          </label>
        </div>
        {!d ? (
          <BlocoCarregando />
        ) : !d.lista.length ? (
          <Empty
            icon={<ClipboardList className="size-6" />}
            title={q.trim() ? "Nenhuma com essa procura" : "Nenhuma pré-inscrição em aberto"}
            text={todas ? "As pré-inscrições do site aparecem aqui." : "As que chegarem do site aparecem aqui. Marque a caixa para ver também as fechadas."}
          />
        ) : (
          <Table titulo="Pré-inscrições do site">
            <thead>
              <tr>
                <Th>N.º</Th>
                <Th>Aluno</Th>
                <Th>Classe pretendida</Th>
                <Th>Encarregado</Th>
                <Th>Estado</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {d.lista.map((p) => {
                const est = ESTADOS[p.estado] ?? { label: p.estado, tone: "neutral" as const };
                const aberto = aberta === p.id;
                const fechada = ["recusada", "desistiu", "convertida"].includes(p.estado);
                return (
                  <tr key={p.id} className="border-t border-line align-top">
                    <Td className="whitespace-nowrap tabular-nums">
                      {p.numero}
                      <span className="block text-[12px] text-ink-3">{quando(p.criada_em)}</span>
                    </Td>
                    <Td>
                      <button type="button" className="text-left font-medium hover:underline" onClick={() => setAberta(aberto ? null : p.id)} aria-expanded={aberto}>
                        {p.aluno_nome}
                      </button>
                      <span className="block text-[12px] text-ink-3">
                        {[p.sexo === "F" ? "Feminino" : p.sexo === "M" ? "Masculino" : "", p.data_nascimento ? `nasceu a ${quando(p.data_nascimento)}` : ""].filter(Boolean).join(" · ")}
                      </span>
                      {aberto && <Detalhe p={p} />}
                    </Td>
                    <Td>
                      {p.classe ?? "—"}
                      {p.curso && <span className="block text-[12px] text-ink-3">{p.curso}</span>}
                      <span className="block text-[12px] text-ink-3">
                        {[p.tipo === "transferencia" ? "Transferência" : "Aluno novo", p.ano ? `ano ${p.ano}` : "", p.campus ?? ""].filter(Boolean).join(" · ")}
                      </span>
                    </Td>
                    <Td>
                      {p.encarregado_nome}
                      <span className="block text-[12px] tabular-nums text-ink-3">
                        {p.encarregado_telefone}
                        {p.parentesco && p.parentesco !== "encarregado" ? ` · ${PARENTESCO[p.parentesco] ?? p.parentesco}` : ""}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={est.tone}>{est.label}</Badge>
                      {p.aluno && <span className="mt-1 block text-[12px] text-ok">Matriculado aqui · proc. {p.aluno.processo}</span>}
                    </Td>
                    <Td className="text-right">
                      {!p.aluno && !fechada && (
                        <Button size="sm" onClick={() => onMatricular(p)}>
                          Matricular
                        </Button>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

/** O resto da pré-inscrição: a escola anterior, as necessidades, as observações, o email e a nota interna do site. */
function Detalhe({ p }: { p: PreInscricaoSite }) {
  const linhas: [string, string][] = [
    ["Escola anterior", p.escola_anterior],
    ["Necessidades especiais", p.necessidades_especiais],
    ["Observações do encarregado", p.observacoes],
    ["Email do encarregado", p.encarregado_email],
    ["Nota interna (do site)", p.nota_interna],
  ];
  const com = linhas.filter(([, v]) => v?.trim());
  return (
    <dl className="mt-2 max-w-md space-y-1 rounded-lg bg-sunken p-2 text-[12.5px]">
      {com.length ? (
        com.map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-3">{k}</dt>
            <dd className="whitespace-pre-line">{v}</dd>
          </div>
        ))
      ) : (
        <dd className="text-ink-3">Sem mais dados.</dd>
      )}
      <dd className="text-ink-3">Feita no site a {quando(p.criada_em, true)}.</dd>
    </dl>
  );
}
