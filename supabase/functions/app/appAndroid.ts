// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

/**
 * A app Android é só para os colportores e para a equipa da livraria (pedido do dono, 3/12).
 *
 * O APK e a versão vivem no balde privado «apps» (migração 20261203060000), postos lá pelo workflow «App Android».
 * GET /aplicacao/android confere a conta com `recusaDaApp` e devolve uma ligação assinada (`VALIDADE_DA_LIGACAO`).
 * O site mostra a mesma regra antes de perguntar (app/web/src/lib/portaDaApp.js), mas quem decide é este ficheiro.
 */

export const BALDE_DA_APP = "apps";
export const CAMINHO_DO_APK = "android/livraria-adventista.apk";
export const CAMINHO_DA_VERSAO = "android/livraria-adventista.json";
/** 15 minutos: chega para descarregar num telemóvel lento, e a ligação não serve para partilhar. */
export const VALIDADE_DA_LIGACAO = 15 * 60;

const PARA_QUEM = "A app é dos alunos, dos encarregados e dos professores da escola, dos colportores e da equipa.";

/**
 * Porque é que esta conta não recebe a app, ou `null` se recebe.
 * Recebe: admin e gestor (a equipa), quem está na escola (`naEscola`: a conta ligada a um aluno, a um encarregado ou a
 * um professor activo, Edu_REDE) e o colportor com a ficha activa.
 */
export function recusaDaApp(
  role: string | null | undefined,
  estadoDoColportor: string | null | undefined,
  naEscola = false,
): { codigo: string; mensagem: string } | null {
  if (role === "admin" || role === "manager" || naEscola) return null;
  switch (estadoDoColportor) {
    case "activo":
      return null;
    case "candidatura":
    case "em_analise":
      return { codigo: "candidatura", mensagem: `A sua candidatura a colportor ainda está em análise. ${PARA_QUEM} Fica disponível quando a escola a aprovar.` };
    case "suspenso":
    case "inactivo":
      return { codigo: "ficha_parada", mensagem: `A sua ficha de colportor não está activa. ${PARA_QUEM} Fale com a escola para a reactivar.` };
    default:
      return { codigo: "nao_e_colportor", mensagem: `${PARA_QUEM} Peça à secretaria que ligue a sua conta ao aluno, ao educando ou ao professor. Para a loja escolar, use o site, que também se instala no telemóvel.` };
  }
}

/** O que o workflow escreve em livraria-adventista.json, já conferido; `null` se não serve. */
export function versaoDaApp(valor: unknown): { version: string; build: number; tag: string; published_at: string } | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as Record<string, unknown>;
  const build = Number.parseInt(String(v.build ?? ""), 10);
  if (!Number.isFinite(build) || build <= 0) return null;
  const texto = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
  return { version: texto(v.version, 30), build, tag: texto(v.tag, 60), published_at: texto(v.published_at, 40) };
}
