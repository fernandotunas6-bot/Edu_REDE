// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { test as base, expect } from '@playwright/test';
import { LojaFalsa } from './lojaFalsa.js';

// O site dentro do app iOS (app/mobile, docs/APPS.md), no build de produção.
//
// O app é o mesmo site num WKWebView do Capacitor. Aqui finge-se o que o Capacitor injecta antes
// de o site arrancar: o `window.Capacitor` e a ponte `webkit.messageHandlers.bridge` (sem nada do
// outro lado, por isso os plugins nunca respondem). Prova-se o que o site muda sozinho por estar
// no app — o botão da Apple no ecrã de entrada — e que no site normal nada mudou.

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
    expect(loja.telemetria.filter((e) => e.kind === 'error'), 'erros de JavaScript durante o teste').toEqual([]);
  },
});

/** O que o Capacitor põe na página do app antes do site arrancar. */
function dentroDoApp() {
  window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
}

test.describe('no site', () => {
  test('não há botão da Apple', async ({ page, loja }) => {
    void loja;
    await page.goto('/login');
    await expect(page.getByLabel('Email').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar com a Apple' })).toHaveCount(0);
  });
});

test.describe('dentro do app iOS', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(dentroDoApp);
  });

  test('«Continuar com a Apple» no ecrã de entrada', async ({ page, loja }) => {
    void loja;
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Continuar com a Apple' })).toBeVisible();
  });
});
