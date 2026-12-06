// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from "vitest";
import { ERRO_DA_PRE_INSCRICAO, limparPreInscricao } from "./preInscricao.ts";

const CLASSE = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";

describe("limparPreInscricao", () => {
  it("guarda só os campos do formulário, cortados", () => {
    const p = limparPreInscricao({
      classe_id: CLASSE, aluno_nome: "  Ana Ngola  ", data_nascimento: "2014-03-02", sexo: "f",
      encarregado_nome: "Maria", encarregado_telefone: "923 456 789", encarregado_email: " MARIA@Familia.AO ",
      consentimento: true, website: "isco", estado: "convertida", numero: "PI-1", aluno_id: CLASSE,
    });
    expect(p.aluno_nome).toBe("Ana Ngola");
    expect(p.sexo).toBe("F");
    expect(p.encarregado_email).toBe("maria@familia.ao");
    expect(p.consentimento).toBe(true);
    expect(Object.keys(p)).not.toContain("website");
    expect(Object.keys(p)).not.toContain("estado");
    expect(Object.keys(p)).not.toContain("aluno_id");
  });

  it("ids que não são uuid, datas estranhas e sexo desconhecido ficam vazios", () => {
    const p = limparPreInscricao({ classe_id: "1; drop table", curso_id: 7, data_nascimento: "02/03/2014", sexo: "X" });
    expect(p.classe_id).toBe("");
    expect(p.curso_id).toBe("");
    expect(p.data_nascimento).toBe("");
    expect(p.sexo).toBe("");
  });

  it("o consentimento tem de ser verdadeiro de facto, e o tipo é novo por omissão", () => {
    expect(limparPreInscricao({ consentimento: "true" }).consentimento).toBe(false);
    expect(limparPreInscricao({}).tipo).toBe("novo");
    expect(limparPreInscricao({ tipo: "transferencia" }).tipo).toBe("transferencia");
  });

  it("corta os tamanhos e tira caracteres de controlo", () => {
    const p = limparPreInscricao({ aluno_nome: "A".repeat(500), observacoes: "linha\u0000um\nlinha dois" });
    expect(p.aluno_nome).toHaveLength(120);
    expect(p.observacoes).toBe("linhaum\nlinha dois");
  });
});

describe("ERRO_DA_PRE_INSCRICAO", () => {
  it("mostra ao encarregado as mensagens da base de dados", () => {
    for (const m of [
      "As pré-inscrições estão fechadas de momento.",
      "Telefone do encarregado inválido: 9 algarismos, a começar por 9.",
      "Já existe uma pré-inscrição deste aluno com este telefone. A secretaria vai contactá-lo.",
      "Escolha o curso pretendido.",
      "Indique a data de nascimento do aluno.",
      "Indique a escola e a classe anteriores.",
    ]) expect(ERRO_DA_PRE_INSCRICAO.test(m)).toBe(true);
  });

  it("e não as falhas internas", () => {
    expect(ERRO_DA_PRE_INSCRICAO.test('duplicate key value violates unique constraint "escola_pre_inscricoes_numero_key"')).toBe(false);
    expect(ERRO_DA_PRE_INSCRICAO.test("permission denied for function escola_pre_inscrever")).toBe(false);
  });
});
