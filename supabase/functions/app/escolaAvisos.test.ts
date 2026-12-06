// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from "vitest";
import { caminhoDoAviso, canaisDoAviso, cartaDoAviso, ligacaoDoAviso, smsDoAviso } from "./escolaAvisos.ts";
import { SAFE_SYMBOLS, emailDocument } from "./emails.ts";
import { smsParts } from "./sms.ts";

const ALUNO = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const AVISO = {
  id: "a1",
  tipo: "propina_a_vencer",
  titulo: "Propina a vencer · Ana Aluna",
  texto: "Propina de outubro de 2026 de Ana Maria Aluna: 15 000 Kz, vence a 10/10/2026. Pode pagar na tesouraria da escola. Se já pagou, ignore este aviso.",
  link: `/escola?aluno=${ALUNO}&aba=propinas`,
};
const BRAND = {
  siteName: "Colégio Adventista", logoUrl: "", color: "#0b7f9e", siteUrl: "https://colegio.exemplo.ao",
  contactEmail: "", contactPhone: "", contactAddress: "",
};

describe("caminhoDoAviso e ligacaoDoAviso", () => {
  it("só caminhos do próprio site", () => {
    expect(caminhoDoAviso(AVISO.link)).toBe(AVISO.link);
    expect(caminhoDoAviso("//mau.exemplo/x")).toBe("/escola");
    expect(caminhoDoAviso("https://mau.exemplo")).toBe("/escola");
    expect(caminhoDoAviso(null)).toBe("/escola");
  });

  it("a ligação completa só vai a quem tem conta", () => {
    expect(ligacaoDoAviso("https://colegio.exemplo.ao/", AVISO, true)).toBe(`https://colegio.exemplo.ao${AVISO.link}`);
    expect(ligacaoDoAviso("https://colegio.exemplo.ao", AVISO, false)).toBe("");
    expect(ligacaoDoAviso("", AVISO, true)).toBe("");
  });
});

describe("canaisDoAviso", () => {
  const MAE = { id: "e1", nome: "Maria Mãe", telefone: "+244 923 111 222", email: "Mae@Familia.ao", profile_id: "p1", recebe_avisos: true };

  it("email, SMS (se ligada) e push", () => {
    expect(canaisDoAviso(MAE, { smsLigada: true })).toEqual({ email: "mae@familia.ao", sms: "+244 923 111 222", push: "p1", motivo: "" });
    expect(canaisDoAviso(MAE, { smsLigada: false }).sms).toBe("");
  });

  it("sem email próprio, o da conta do site", () => {
    expect(canaisDoAviso({ ...MAE, email: "" }, { emailDaConta: "conta@familia.ao" }).email).toBe("conta@familia.ao");
    expect(canaisDoAviso({ ...MAE, email: "não é email" }, { emailDaConta: "" }).email).toBe("");
  });

  it("um telefone que não recebe SMS fica de fora", () => {
    expect(canaisDoAviso({ ...MAE, telefone: "+244 222 333 444" }, { smsLigada: true }).sms).toBe("");
  });

  it("quem não quer avisos, e quem não tem canal nenhum, ficam com o motivo", () => {
    const off = canaisDoAviso({ ...MAE, recebe_avisos: false }, { smsLigada: true });
    expect([off.email, off.sms, off.push]).toEqual(["", "", ""]);
    expect(off.motivo).toMatch(/não recebe avisos/);
    expect(canaisDoAviso(null).motivo).toMatch(/já não existe/);
    expect(canaisDoAviso({ id: "e2", telefone: "+244 923 000 000", email: "", profile_id: null }).motivo).toMatch(/só a secretaria/);
  });
});

describe("smsDoAviso", () => {
  it("o nome da escola, o texto sem acentos e a ligação, em duas partes no máximo", () => {
    const ligacao = `https://colegio.exemplo.ao${AVISO.link}`;
    const sms = smsDoAviso(AVISO, ligacao, "Colégio Adventista");
    expect(sms.startsWith("Colegio Adventista: Propina de outubro de 2026 de Ana Maria Aluna: 15 000 Kz, vence a 10/10/2026.")).toBe(true);
    expect(sms.endsWith(`\n${ligacao}`)).toBe(true);
    expect(sms).not.toMatch(/[^\x20-\x7e\n]/);
    expect(smsParts(sms)).toBeLessThanOrEqual(2);
  });

  it("sem conta, sem ligação; sem nome da escola, o título", () => {
    const sms = smsDoAviso(AVISO, "", "");
    expect(sms.startsWith("Propina a vencer - Ana Aluna: Propina de outubro")).toBe(true);
    expect(sms).not.toContain("http");
  });
});

describe("cartaDoAviso", () => {
  it("o título, o texto, o botão para a área da escola e o porquê", () => {
    const carta = cartaDoAviso(BRAND, AVISO, { nome: "Maria Mãe", ligacao: `https://colegio.exemplo.ao${AVISO.link}` });
    expect(carta.subject).toBe("Propina a vencer · Ana Aluna — Colégio Adventista");
    expect(carta.doc.lead).toEqual(["Olá, Maria.", AVISO.texto]);
    expect(carta.doc.cta?.url).toBe(`https://colegio.exemplo.ao${AVISO.link}`);
    expect(carta.doc.reason).toMatch(/encarregado de educação/);
    const { html, text } = emailDocument(BRAND, carta.doc);
    expect(html).toContain("15 000 Kz");
    expect(text).toContain("Abrir «A minha escola»");
  });

  it("sem conta, sem botão; cada tipo com um emblema que se desenha", () => {
    expect(cartaDoAviso(BRAND, AVISO, { nome: "" }).doc.cta).toBeUndefined();
    expect(cartaDoAviso(BRAND, AVISO, { nome: "" }).doc.lead?.[0]).toBe("Olá.");
    for (const tipo of ["propina_a_vencer", "propina_vencida", "notas_publicadas", "faltas", "outro"]) {
      expect(SAFE_SYMBOLS).toContain(cartaDoAviso(BRAND, { ...AVISO, tipo }, {}).doc.symbol);
    }
  });
});
