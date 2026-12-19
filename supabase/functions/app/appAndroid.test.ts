// Livraria Editora Adventista — Desenvolvido por Valentino Canguele
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from "vitest";
import { CAMINHO_DO_APK, recusaDaApp, versaoDaApp } from "./appAndroid.ts";

describe("recusaDaApp", () => {
  it("a equipa e quem está na escola recebem a app", () => {
    expect(recusaDaApp("admin")).toBeNull();
    expect(recusaDaApp("manager")).toBeNull();
    // aluno, encarregado ou professor
    expect(recusaDaApp("customer", true)).toBeNull();
  });

  it("as outras contas ficam de fora, com a razão", () => {
    expect(recusaDaApp("customer")?.codigo).toBe("fora_da_escola");
    expect(recusaDaApp(undefined)?.codigo).toBe("fora_da_escola");
    expect(recusaDaApp("customer", false)?.mensagem).toContain("Peça à secretaria");
    // Um papel desconhecido não passa por equipa.
    expect(recusaDaApp("staff")?.codigo).toBe("fora_da_escola");
  });
});

describe("versaoDaApp", () => {
  it("lê o que o workflow escreve", () => {
    expect(versaoDaApp({ version: "1.0.0", build: 57, tag: "android-v1.0.0-b57", published_at: "2026-12-03T10:00:00Z", sha256: "x" }))
      .toEqual({ version: "1.0.0", build: 57, tag: "android-v1.0.0-b57", published_at: "2026-12-03T10:00:00Z" });
    expect(versaoDaApp({ build: "58" })).toEqual({ version: "", build: 58, tag: "", published_at: "" });
  });

  it("sem build válido não há versão", () => {
    for (const mau of [null, undefined, "x", 3, {}, { build: 0 }, { build: -1 }, { build: "abc" }]) expect(versaoDaApp(mau)).toBeNull();
  });

  it("o APK vive numa pasta própria do balde", () => {
    expect(CAMINHO_DO_APK).toBe("android/app-da-escola.apk");
  });
});
