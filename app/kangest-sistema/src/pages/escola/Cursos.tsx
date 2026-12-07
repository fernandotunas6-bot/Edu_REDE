// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os cursos do ensino médio, as regras de avaliação e as salas do site (services/escola_academica.rs; migrações 0088
// e 0089). Os cursos
// do site chegam com a sincronização e mudam-se no painel do site; os do KanGest (antes de ligar, ou os que o site não
// tem) criam-se e apagam-se aqui. As regras de cada classe só se lêem: as pautas daqui fazem as contas com elas.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { call, NA_APP } from "@/lib/api";
import { Badge, BlocoCarregando, Button, Field, Input, Select, Table, Td, Th } from "@/components/ui";

export interface Curso {
  id: number;
  nome: string;
  sigla: string;
  tipo: "geral" | "tecnico" | "magisterio";
  classe_final: number;
  coordenacao: string;
  vagas: number | null;
  activo: number;
  ordem: number;
  do_site: number;
  turmas: number;
}

export interface RegraDoSite {
  classe: string;
  ordem: number | null;
  ciclo: string;
  escala: number;
  positiva: number;
  peso_mac: number;
  peso_npp: number;
  peso_npt: number;
  casas_mt: number;
  mfd_inteira: number;
  peso_exame: number;
  max_negativas: number;
  nuclear_reprova: number;
  faltas_limite: number;
  recurso_max: number;
  recurso_cf: number;
}

export interface SalaDoSite {
  nome: string;
  campus: string;
  tipo: string;
  capacidade: number;
  activa: number;
  /** As turmas do ano corrente com esta sala. */
  turmas: number;
}

export const TIPOS_DE_CURSO: Record<Curso["tipo"], string> = { geral: "Geral", tecnico: "Técnico", magisterio: "Magistério" };

export const TIPOS_DE_SALA: Record<string, string> = {
  sala: "Sala de aula",
  laboratorio: "Laboratório",
  informatica: "Sala de informática",
  biblioteca: "Biblioteca",
  ginasio: "Ginásio / pavilhão",
  auditorio: "Auditório",
  oficina: "Oficina",
  outra: "Outra",
};

/**
 * Os cursos e as regras do site (a mesma consulta no plano e no formulário da turma). Quando a sincronização traz
 * cursos ou regras novas (sinc/mod.rs avisa «escola-academico»), as listas, as notas e as pautas da escola refazem-se.
 */
export function useCursos() {
  const qc = useQueryClient();
  useEffect(() => {
    if (!NA_APP) return;
    let desligar: (() => void) | undefined;
    let fechado = false;
    void listen("escola-academico", () => qc.invalidateQueries({ predicate: (x) => String(x.queryKey[0]).startsWith("escola-") })).then((f) => {
      if (fechado) f();
      else desligar = f;
    });
    return () => {
      fechado = true;
      desligar?.();
    };
  }, [qc]);
  return useQuery({ queryKey: ["escola-cursos"], queryFn: () => call<{ cursos: Curso[]; regras: RegraDoSite[]; salas?: SalaDoSite[] }>("escola.cursos") });
}

/** O id da lista das salas do site, para o `list` de um campo de texto (o formulário da turma e o do horário). */
export const LISTA_DE_SALAS = "salas-do-site";

/**
 * As salas do site como sugestões de um campo de texto (`<Input list={LISTA_DE_SALAS} />`): escreve-se ou escolhe-se;
 * o texto vai ao site com a turma, e lá fica ligado à sala do mesmo nome. Sem salas do site, não há sugestões.
 */
export function ListaDeSalas() {
  const r = useCursos();
  const salas = (r.data?.salas ?? []).filter((s) => s.activa);
  return (
    <datalist id={LISTA_DE_SALAS}>
      {salas.map((s) => (
        <option key={`${s.campus}|${s.nome}`} value={s.nome}>
          {[TIPOS_DE_SALA[s.tipo] ?? s.tipo, `${s.capacidade} lugares`, s.campus].filter(Boolean).join(" · ")}
        </option>
      ))}
    </datalist>
  );
}

/** A sala do site com este nome (sem olhar às maiúsculas), para dizer os lugares ao lado do campo. */
export function salaDoSite(salas: SalaDoSite[] | undefined, nome: string): SalaDoSite | undefined {
  const n = nome.trim().toLowerCase();
  return n ? salas?.find((s) => s.nome.toLowerCase() === n) : undefined;
}

/** Uma classe do II ciclo (10.ª em diante): a que tem curso (como sinc/escola.rs). */
export function doIICiclo(classe: string): boolean {
  const n = parseInt(classe.trim(), 10);
  return Number.isFinite(n) && n >= 10;
}

/** As regras da classe no site, pelo nome ou pelo número (como escola_pedagogica.rs `regras_da_classe`). */
export function regrasDaClasse(regras: RegraDoSite[] | undefined, classe: string): RegraDoSite | undefined {
  const nome = classe.trim().toLowerCase();
  const porNome = regras?.find((r) => r.classe.toLowerCase() === nome);
  if (porNome) return porNome;
  const n = nome.startsWith("inicia") ? 0 : parseInt(nome, 10);
  return Number.isFinite(n) ? regras?.find((r) => r.ordem === n) : undefined;
}

const num = (v: number) => String(v).replace(".", ",");

/** As regras numa frase curta (como o painel do site, `resumoDasRegras`). */
export function resumoDasRegras(r: RegraDoSite): string {
  const partes = [
    `MT com ${r.casas_mt === 0 ? "arredondamento às unidades" : `${r.casas_mt} casa${r.casas_mt > 1 ? "s" : ""}`}`,
    `MFD ${r.mfd_inteira ? "às unidades" : "com uma casa"}`,
    `exame ${num(r.peso_exame)}%`,
    `até ${r.max_negativas} negativa${r.max_negativas === 1 ? "" : "s"}${r.nuclear_reprova ? ", nenhuma nuclear" : ""}`,
  ];
  if (r.faltas_limite > 0) partes.push(`reprova com ${r.faltas_limite} faltas injustificadas numa disciplina`);
  partes.push(r.recurso_max > 0 ? `recurso até ${r.recurso_max} disciplina${r.recurso_max === 1 ? "" : "s"}${r.recurso_cf ? " (a nota do recurso é a CF)" : ""}` : "sem recurso");
  return partes.join(" · ");
}

export function Cursos() {
  const qc = useQueryClient();
  const r = useCursos();
  const [novo, setNovo] = useState({ nome: "", sigla: "", tipo: "geral" as Curso["tipo"] });
  const actualizar = () => qc.invalidateQueries({ predicate: (x) => String(x.queryKey[0]).startsWith("escola-") });
  async function criar() {
    try {
      await call("escola.cursoGuardar", { nome: novo.nome, sigla: novo.sigla || null, tipo: novo.tipo });
      setNovo({ nome: "", sigla: "", tipo: "geral" });
      toast.success("Curso criado.");
      actualizar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function activo(c: Curso) {
    try {
      await call("escola.cursoGuardar", { ...c, activo: !c.activo });
      actualizar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function apagar(c: Curso) {
    try {
      await call("escola.cursoApagar", { id: c.id });
      toast.success(`Curso ${c.nome} apagado.`);
      actualizar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  if (!r.data) return <BlocoCarregando />;
  const doSite = r.data.cursos.some((c) => c.do_site);
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-ink-3">
        Os cursos do ensino médio (II ciclo). Cada turma da 10.ª classe em diante diz o seu curso, no formulário da turma.
        {doSite && " Os marcados «Do site» vêm do painel do site (Gestão escolar › Cursos): mudam-se lá e chegam com a sincronização."}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Novo curso" className="min-w-[200px] flex-1">
          <Input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
        </Field>
        <Field label="Sigla">
          <Input className="w-24" value={novo.sigla} onChange={(e) => setNovo({ ...novo, sigla: e.target.value })} />
        </Field>
        <Field label="Tipo">
          <Select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as Curso["tipo"] })}>
            {Object.entries(TIPOS_DE_CURSO).map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </Select>
        </Field>
        <Button disabled={!novo.nome.trim()} onClick={criar}>
          <Plus className="size-4" /> Criar
        </Button>
      </div>
      {!r.data.cursos.length ? (
        <p className="rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-2">Ainda não há cursos.</p>
      ) : (
        <Table titulo="Cursos" expandir={false}>
          <thead>
            <tr>
              <Th>Curso</Th>
              <Th>Tipo</Th>
              <Th>Classes</Th>
              <Th className="text-right">Vagas</Th>
              <Th className="text-right">Turmas</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {r.data.cursos.map((c) => (
              <tr key={c.id} className={c.activo ? "border-t border-line" : "border-t border-line opacity-55"}>
                <Td>
                  <span className="font-medium">{c.nome}</span>
                  {c.sigla && <span className="ml-1.5 text-ink-3">({c.sigla})</span>}
                  {!!c.do_site && (
                    <Badge tone="brand" className="ml-2">
                      Do site
                    </Badge>
                  )}
                  {c.coordenacao && <p className="text-[12px] text-ink-3">Coordenação: {c.coordenacao}</p>}
                </Td>
                <Td>{TIPOS_DE_CURSO[c.tipo] ?? c.tipo}</Td>
                <Td>10.ª à {c.classe_final}.ª</Td>
                <Td className="num text-right">{c.vagas ?? "—"}</Td>
                <Td className="num text-right">{c.turmas}</Td>
                <Td className="whitespace-nowrap text-right">
                  {!c.do_site && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => activo(c)}>
                        {c.activo ? "Desactivar" : "Activar"}
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={`Apagar o curso ${c.nome}`} disabled={c.turmas > 0} title={c.turmas > 0 ? "Tem turmas: desactive-o" : undefined} onClick={() => apagar(c)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

export function SalasDoSite() {
  const r = useCursos();
  if (!r.data) return <BlocoCarregando />;
  const salas = r.data.salas ?? [];
  if (!salas.length)
    return (
      <p className="rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-2">
        As salas da escola criam-se no painel do site (Gestão escolar › Salas) e chegam aqui com a sincronização: o formulário da turma e o do horário passam a propô-las.
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-ink-3">As salas vêm do painel do site (Gestão escolar › Salas) e mudam-se lá. Escreva o nome da sala na turma ou no tempo do horário: o site liga-a à sala do mesmo nome.</p>
      <Table titulo="Salas do site" expandir={false}>
        <thead>
          <tr>
            <Th>Sala</Th>
            <Th>Tipo</Th>
            <Th className="text-right">Lugares</Th>
            <Th className="text-right">Turmas</Th>
          </tr>
        </thead>
        <tbody>
          {salas.map((s) => (
            <tr key={`${s.campus}|${s.nome}`} className={s.activa ? "border-t border-line" : "border-t border-line opacity-55"}>
              <Td>
                <span className="font-medium">{s.nome}</span>
                {s.campus && <span className="ml-1.5 text-ink-3">({s.campus})</span>}
                {!s.activa && (
                  <Badge tone="neutral" className="ml-2">
                    Desactivada
                  </Badge>
                )}
              </Td>
              <Td>{TIPOS_DE_SALA[s.tipo] ?? s.tipo}</Td>
              <Td className="num text-right">{s.capacidade}</Td>
              <Td className="num text-right">{s.turmas}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export function RegrasDoSite() {
  const r = useCursos();
  if (!r.data) return <BlocoCarregando />;
  if (!r.data.regras.length)
    return (
      <p className="rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-2">
        As pautas fazem as contas com a configuração da escola (Escola › Configuração). Com o KanGest a mandar na escola do site, as regras de avaliação de cada classe passam a vir do painel do site (Gestão escolar › Regras de avaliação).
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-ink-3">
        As regras de avaliação de cada classe vêm do painel do site (Gestão escolar › Regras de avaliação) e mudam-se lá. As pautas, os boletins e os resultados daqui fazem as contas com elas; uma turma de uma classe que não está nesta lista fica com a configuração da escola.
      </p>
      <Table titulo="Regras de avaliação do site" expandir={false}>
        <thead>
          <tr>
            <Th>Classe</Th>
            <Th>Escala</Th>
            <Th>MAC/NPP/NPT</Th>
            <Th>As regras</Th>
          </tr>
        </thead>
        <tbody>
          {r.data.regras.map((g) => (
            <tr key={g.classe} className="border-t border-line">
              <Td className="font-medium">{g.classe}</Td>
              <Td className="num whitespace-nowrap">
                0–{num(g.escala)} · ≥ {num(g.positiva)}
              </Td>
              <Td className="num">
                {num(g.peso_mac)}/{num(g.peso_npp)}/{num(g.peso_npt)}
              </Td>
              <Td className="text-[12.5px] text-ink-2">{resumoDasRegras(g)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
