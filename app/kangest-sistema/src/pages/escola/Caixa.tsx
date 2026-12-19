// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CircleAlert, HandCoins, Printer, Search } from "lucide-react";
import { call } from "@/lib/api";
import { data, hojeISO, kz } from "@/lib/format";
import { imprimir } from "@/lib/print";
import { Badge, BlocoCarregando, Button, Card, Empty, Input, Segmentado, Select, Stat, Table, Td, Th } from "@/components/ui";
import { PrintPortal } from "@/components/DocumentoPrint";
import { CabecalhoEmpresa, useEmpresa } from "@/components/PrintCabecalho";
import { rotuloTurma, type Ano, type Turma } from "@/pages/escola/comum";

/**
 * A caixa da escola (o «POS» da secretaria; pedido do dono a 19/12: «listas para gerir e pagar, ver quem pagou as
 * matrículas»). Numa escola o KanGest não vende produtos (lib/modos.ts, vendeProdutos): em vez do POS, esta lista diz,
 * por aluno, se a matrícula está paga, o que deve de propinas e do resto, e «Receber» abre o recibo ao encarregado,
 * com as facturas em aberto dele (services/escola.rs, caixa).
 */

type EstadoMatricula = "PAGA" | "PARCIAL" | "POR_PAGAR" | "SEM_FACTURA";
interface LinhaCaixa {
  matricula_id: number;
  aluno_id: number;
  entidade_id: number;
  processo: string;
  nome: string;
  encarregado: string;
  telefone: string | null;
  turma_id: number;
  turma: string;
  numero: number | null;
  estado: "ACTIVA" | "ANULADA";
  matricula: { estado: EstadoMatricula; facturas: number; total: number; pendente: number; numeros: string };
  propinas: { em_divida: number; vencido: number; pago: number };
  outros_pendente: number;
  a_receber: number;
}
interface Caixa {
  ano_lectivo_id: number | null;
  linhas: LinhaCaixa[];
  totais: { matriculas_pagas?: number; matriculas_por_pagar?: number; matriculas_sem_factura?: number; por_receber?: number };
}

type Filtro = "todos" | "por_pagar" | "pagas" | "a_receber";
const FILTROS: { id: Filtro; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "por_pagar", label: "Matrícula por pagar" },
  { id: "pagas", label: "Matrícula paga" },
  { id: "a_receber", label: "Com valores a receber" },
];

const MATRICULA: Record<EstadoMatricula, { tom: "ok" | "accent" | "danger" | "neutral"; texto: string }> = {
  PAGA: { tom: "ok", texto: "Paga" },
  PARCIAL: { tom: "accent", texto: "Paga em parte" },
  POR_PAGAR: { tom: "danger", texto: "Por pagar" },
  SEM_FACTURA: { tom: "neutral", texto: "Sem factura" },
};

export function CaixaDaEscola({ ano }: { ano: Ano }) {
  const nav = useNavigate();
  const empresa = useEmpresa();
  const [turma, setTurma] = useState("");
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [aImprimir, setAImprimir] = useState(false);
  const turmas = useQuery({ queryKey: ["escola-turmas", ano.id], queryFn: () => call<Turma[]>("escola.turmas", { ano_lectivo_id: ano.id }) });
  const cx = useQuery({
    queryKey: ["escola-caixa", ano.id, turma],
    queryFn: () => call<Caixa>("escola.caixa", { ano_lectivo_id: ano.id, turma_id: turma ? Number(turma) : null }),
  });

  const linhas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (cx.data?.linhas ?? [])
      .filter((l) => l.estado === "ACTIVA" || l.a_receber > 0)
      .filter((l) => !t || l.nome.toLowerCase().includes(t) || l.encarregado.toLowerCase().includes(t) || l.processo.includes(t))
      .filter((l) =>
        filtro === "por_pagar"
          ? l.matricula.estado === "POR_PAGAR" || l.matricula.estado === "PARCIAL"
          : filtro === "pagas"
            ? l.matricula.estado === "PAGA"
            : filtro === "a_receber"
              ? l.a_receber > 0
              : true,
      );
  }, [cx.data, q, filtro]);

  if (!cx.data)
    return (
      <Card>
        <BlocoCarregando />
      </Card>
    );
  const tt = cx.data.totais;
  const titulo = `Caixa da escola — ${FILTROS.find((f) => f.id === filtro)?.label ?? ""} — ${ano.designacao}`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Matrículas pagas" value={tt.matriculas_pagas ?? 0} tone="ok" />
        <Stat label="Matrículas por pagar" value={tt.matriculas_por_pagar ?? 0} tone="danger" hint="Por pagar ou pagas em parte" />
        <Stat label="Matrículas sem factura" value={tt.matriculas_sem_factura ?? 0} hint="Matriculados sem emolumentos" />
        <Stat label="Por receber" value={kz(tt.por_receber)} tone="accent" hint="Matrículas, propinas, multas e outros" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input className="pl-9" placeholder="Procurar aluno, encarregado ou processo" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select className="w-44" aria-label="Turma" value={turma} onChange={(e) => setTurma(e.target.value)}>
            <option value="">Todas as turmas</option>
            {turmas.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {rotuloTurma(t)}
              </option>
            ))}
          </Select>
          <Segmentado valor={filtro} opcoes={FILTROS} onChange={setFiltro} />
          <Button
            variant="secondary"
            onClick={() => {
              setAImprimir(true);
              imprimir(titulo);
              setTimeout(() => setAImprimir(false), 20000);
            }}
            disabled={!linhas.length}
          >
            <Printer className="size-4" /> Imprimir lista
          </Button>
        </div>
        {!linhas.length ? (
          <Empty
            icon={<HandCoins className="size-6" />}
            title={cx.data.linhas.length ? "Nenhum aluno nesta lista" : "Ainda não há alunos matriculados"}
            text={cx.data.linhas.length ? "Mude o filtro, a turma ou a procura." : "Matricule os alunos em Propinas: a matrícula factura-se com os emolumentos escolhidos."}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Aluno</Th>
                <Th>Turma</Th>
                <Th>Matrícula</Th>
                <Th className="text-right">Propinas em dívida</Th>
                <Th className="text-right">Outros</Th>
                <Th className="text-right">A receber</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const m = MATRICULA[l.matricula.estado];
                return (
                  <tr key={l.matricula_id} className="border-t border-line">
                    <Td>
                      <div className="font-medium">{l.nome}</div>
                      <div className="text-[12px] text-ink-3">
                        {l.processo} · {l.encarregado}
                        {l.telefone ? ` · ${l.telefone}` : ""}
                      </div>
                    </Td>
                    <Td>
                      {l.turma}
                      {l.numero ? <span className="text-ink-3"> · n.º {l.numero}</span> : null}
                    </Td>
                    <Td>
                      <Badge tone={m.tom}>
                        {l.matricula.estado === "PAGA" ? <BadgeCheck className="mr-1 size-3.5" /> : l.matricula.estado === "SEM_FACTURA" ? null : <CircleAlert className="mr-1 size-3.5" />}
                        {m.texto}
                      </Badge>
                      {l.matricula.facturas > 0 && (
                        <div className="mt-0.5 text-[12px] text-ink-3" title={l.matricula.numeros}>
                          {kz(l.matricula.total)}
                          {l.matricula.pendente > 0 && l.matricula.pendente < l.matricula.total ? ` · falta ${kz(l.matricula.pendente)}` : ""}
                        </div>
                      )}
                    </Td>
                    <Td className="num text-right">
                      {l.propinas.em_divida > 0 ? <span className={l.propinas.vencido > 0 ? "text-danger" : ""}>{kz(l.propinas.em_divida)}</span> : <span className="text-ink-3">—</span>}
                    </Td>
                    <Td className="num text-right">{l.outros_pendente > 0 ? kz(l.outros_pendente) : <span className="text-ink-3">—</span>}</Td>
                    <Td className="num text-right font-semibold">{l.a_receber > 0 ? kz(l.a_receber) : <span className="font-normal text-ok">Em dia</span>}</Td>
                    <Td className="text-right">
                      <Button size="sm" variant={l.a_receber > 0 ? "primary" : "secondary"} onClick={() => nav(`/recibos/novo?entidade=${l.entidade_id}`)}>
                        Receber
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      {aImprimir && (
        <PrintPortal>
          <div className="p-2 text-[11px] text-black">
            <CabecalhoEmpresa empresa={empresa} titulo={titulo} numero={data(hojeISO())} />
            <table className="mt-3 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-black">
                  <th>Aluno</th>
                  <th>Processo</th>
                  <th>Turma</th>
                  <th>Encarregado</th>
                  <th>Telefone</th>
                  <th>Matrícula</th>
                  <th className="text-right">Propinas em dívida</th>
                  <th className="text-right">A receber</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.matricula_id} className="border-b border-black/20">
                    <td>{l.nome}</td>
                    <td>{l.processo}</td>
                    <td>{l.turma}</td>
                    <td>{l.encarregado}</td>
                    <td>{l.telefone ?? ""}</td>
                    <td>{MATRICULA[l.matricula.estado].texto}</td>
                    <td className="text-right">{kz(l.propinas.em_divida)}</td>
                    <td className="text-right">{kz(l.a_receber)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 text-[12px] font-semibold">
              {linhas.length} {linhas.length === 1 ? "aluno" : "alunos"} · a receber {kz(linhas.reduce((s, l) => s + l.a_receber, 0))}
            </div>
          </div>
        </PrintPortal>
      )}
    </div>
  );
}
