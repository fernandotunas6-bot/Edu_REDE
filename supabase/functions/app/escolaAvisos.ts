// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os avisos aos encarregados (migração 20261206150000_escola_avisos, docs/GESTAO-ESCOLAR.md §10). A base de dados
// escreve-os (propina a vencer ou em atraso, notas publicadas, faltas, trabalho da sala de aula fora do prazo) e já
// os pôs no sino de quem tem conta; aqui decide-se por onde seguem e escreve-se cada mensagem. O envio
// (POST /cron/escola-avisos) está em index.ts.

import type { Brand, EmailDoc, SafeSymbol, Tone } from "./emails.ts";
import type { Letter } from "./emailTemplates.ts";
import { smsNotice, smsNumber } from "./sms.ts";

export type AvisoDaEscola = { id: string; tipo: string; titulo: string; texto: string; link?: string | null };
export type EncarregadoDoAviso = {
  id: string;
  nome?: string | null;
  telefone?: string | null;
  email?: string | null;
  profile_id?: string | null;
  recebe_avisos?: boolean | null;
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Só caminhos do próprio site, como no sino; outra coisa qualquer vira a área da escola. */
export const caminhoDoAviso = (link: unknown) => (/^\/(?!\/)/.test(String(link || "")) ? String(link) : "/escola");

/**
 * A ligação completa, só para quem tem conta no site: sem conta, a página pede para entrar e depois diz que a conta não
 * está ligada à escola (numa SMS, seriam caracteres pagos para nada).
 */
export function ligacaoDoAviso(site: string, aviso: Pick<AvisoDaEscola, "link">, temConta: boolean): string {
  const base = String(site || "").replace(/\/$/, "");
  return temConta && /^https?:\/\//.test(base) ? `${base}${caminhoDoAviso(aviso.link)}` : "";
}

/**
 * Por onde segue cada aviso. O email: o do encarregado ou, sem ele, o da conta do site. A SMS: só se a escola a ligou
 * (são pagas) e o número serve. O push: só com conta. Quem pediu para não receber avisos não recebe nada.
 */
export function canaisDoAviso(
  e: EncarregadoDoAviso | null | undefined,
  opcoes: { emailDaConta?: string | null; smsLigada?: boolean } = {},
): { email: string; sms: string; push: string; motivo: string } {
  const nada = { email: "", sms: "", push: "" };
  if (!e) return { ...nada, motivo: "O encarregado já não existe." };
  if (e.recebe_avisos === false) return { ...nada, motivo: "O encarregado não recebe avisos." };
  const proprio = String(e.email || "").trim().toLowerCase();
  const daConta = String(opcoes.emailDaConta || "").trim().toLowerCase();
  const email = EMAIL.test(proprio) ? proprio : EMAIL.test(daConta) ? daConta : "";
  const sms = opcoes.smsLigada && smsNumber(e.telefone) ? String(e.telefone) : "";
  const push = e.profile_id ? String(e.profile_id) : "";
  return { email, sms, push, motivo: email || sms || push ? "" : "Sem email, sem conta no site e sem SMS ligada: só a secretaria o pode avisar." };
}

/**
 * A SMS: o nome da escola (o remetente pode ser o genérico) e o texto do aviso, em até duas partes e sem acentos
 * (smsText); a ligação no fim, quando há.
 */
export function smsDoAviso(aviso: Pick<AvisoDaEscola, "titulo" | "texto">, ligacao: string, escola: string): string {
  const nome = String(escola || "").trim();
  return smsNotice({ title: nome || aviso.titulo, detail: aviso.texto, link: ligacao }, 2);
}

const ASPECTO: Record<string, { symbol: SafeSymbol; tone: Tone }> = {
  propina_a_vencer: { symbol: "◷", tone: "brand" },
  propina_vencida: { symbol: "!", tone: "warning" },
  notas_publicadas: { symbol: "★", tone: "success" },
  faltas: { symbol: "⚑", tone: "warning" },
  trabalho_em_atraso: { symbol: "◷", tone: "warning" },
};

const primeiroNome = (nome: unknown) => String(nome || "").trim().split(/\s+/)[0] || "";

/** O email do aviso: o texto, o botão para a área da escola (com conta) e porque o recebe. */
export function cartaDoAviso(brand: Brand, aviso: AvisoDaEscola, quem: { nome?: string | null; ligacao?: string }): Letter {
  const aspecto = ASPECTO[aviso.tipo] || { symbol: "✉", tone: "neutral" };
  const nome = primeiroNome(quem.nome);
  const doc: EmailDoc = {
    preheader: aviso.texto.slice(0, 120),
    symbol: aspecto.symbol,
    tone: aspecto.tone,
    title: aviso.titulo,
    lead: [`Olá${nome ? `, ${nome}` : ""}.`, aviso.texto],
    cta: quem.ligacao ? { label: "Abrir «A minha escola»", url: quem.ligacao } : undefined,
    reason: "Recebe esta mensagem porque é encarregado de educação de um aluno desta escola. "
      + "Para deixar de receber estes avisos, fale com a secretaria.",
  };
  return { subject: `${aviso.titulo} — ${brand.siteName}`, doc };
}
