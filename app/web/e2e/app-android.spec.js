// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { test as base, expect } from '@playwright/test';
import { CONTA_DA_EQUIPA, CONTA_DE_CLIENTE, LojaFalsa } from './lojaFalsa.js';

// O site dentro do app Android (app/mobile, docs/APPS.md), no build de produção.
//
// Finge-se o que o Capacitor injecta no WebView do Android antes de o site arrancar: o
// `window.androidBridge` (é por ele que o Capacitor sabe que está no Android) e a ponte
// `nativePromise`, que aqui só regista as chamadas. O plugin «Aparelho» declara o método
// `podePuxar`, como o AparelhoPlugin.java. Prova-se a conversa do puxar para actualizar: o site diz
// ao app quando puxar é só deslizar (MainActivity.java), e o gesto que chega não recarrega por cima
// de uma janela.
//
// A app é só para os colportores e para a equipa (PortaDaApp): sem sessão, a porta cobre o site. Os testes do
// puxar entram com uma conta da equipa, que passa a porta sem precisar da ficha de colportor.

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
    expect(loja.telemetria.filter((e) => e.kind === 'error'), 'erros de JavaScript durante o teste').toEqual([]);
  },
});

/** O que o Capacitor põe na página do app Android antes do site arrancar. */
function dentroDoAppAndroid() {
  window.androidBridge = { postMessage() {} };
  window.__chamadasAoApp = [];
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    PluginHeaders: [{ name: 'Aparelho', methods: [{ name: 'podePuxar', rtype: 'promise' }] }],
    nativePromise: (plugin, metodo, opcoes) => {
      window.__chamadasAoApp.push({ plugin, metodo, opcoes });
      return Promise.resolve({});
    },
  };
}

/** O último «pode puxar» que o site disse ao app. */
const ultimoPodePuxar = (page) => page.evaluate(() => {
  const ditas = window.__chamadasAoApp.filter((c) => c.plugin === 'Aparelho' && c.metodo === 'podePuxar');
  return ditas.length ? ditas[ditas.length - 1].opcoes.sim : null;
});

const porta = (page) => page.locator('[data-porta-da-app]');

/** A página inicial, já com a porta passada (a conta da equipa passa-a sem ir à rede). */
async function abrirInicio(page) {
  await page.goto('/');
  await expect(porta(page)).toHaveCount(0);
}

/** Uma janela aberta por cima do site (como um formulário): com ela, puxar é só deslizar. */
const abrirJanela = (page) => page.evaluate(() => {
  const j = document.createElement('div');
  j.setAttribute('role', 'dialog');
  j.setAttribute('aria-label', 'Janela de teste');
  j.id = 'janela-de-teste';
  j.tabIndex = -1;
  j.textContent = 'Janela de teste';
  document.body.appendChild(j);
  j.focus();
});
const fecharJanela = (page) => page.evaluate(() => document.getElementById('janela-de-teste')?.remove());
const janela = (page) => page.getByRole('dialog', { name: 'Janela de teste' });

test.describe('dentro do app Android, sem sessão', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(dentroDoAppAndroid);
  });

  test('a porta cobre o site e leva a entrar; a entrada abre por baixo dela', async ({ page, loja }) => {
    void loja;
    await page.goto('/');
    const boasVindas = page.getByRole('dialog', { name: 'A app dos colportores e da equipa da livraria' });
    await expect(boasVindas).toBeVisible();
    await expect(boasVindas.getByRole('link', { name: 'Quero ser colportor' })).toHaveAttribute('href', '/colportor/candidatura');
    const entrar = boasVindas.getByRole('link', { name: 'Entrar' });
    await expect(entrar).toHaveAttribute('href', '/login?redirect=%2F');
    // Com a porta aberta, puxar no topo não recarrega por baixo dela.
    await expect.poll(() => ultimoPodePuxar(page)).toBe(false);

    await entrar.click();
    await expect(page).toHaveURL(/\/login\?redirect=%2F$/);
    await expect(porta(page)).toHaveCount(0);
  });

  test('um cliente que entra na app vê porque não pode usá-la', async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DE_CLIENTE);
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: 'Esta app é para os colportores e para a equipa' })).toBeVisible();
    await expect(page.locator('[data-porta-razao="nao_e_colportor"]')).toBeVisible();
  });
});

test.describe('dentro do app Android, com a conta da equipa', () => {
  test.beforeEach(async ({ page, loja }) => {
    await page.addInitScript(dentroDoAppAndroid);
    await loja.entrarComo(page, CONTA_DA_EQUIPA);
  });

  test('o site diz ao app quando puxar é actualizar e quando é só deslizar', async ({ page, loja }) => {
    void loja;
    await abrirInicio(page);
    // Sem janela aberta, puxar no topo é actualizar.
    await expect.poll(() => ultimoPodePuxar(page)).toBe(true);

    await abrirJanela(page);
    await expect(janela(page)).toBeVisible();
    await expect.poll(() => ultimoPodePuxar(page)).toBe(false);

    await fecharJanela(page);
    await expect(janela(page)).toHaveCount(0);
    await expect.poll(() => ultimoPodePuxar(page)).toBe(true);
  });

  test('o puxar que chega com uma janela aberta não recarrega; sem ela, recarrega', async ({ page, loja }) => {
    void loja;
    await abrirInicio(page);
    const puxar = () => page.evaluate(() => window.dispatchEvent(new CustomEvent('livraria:puxar-para-actualizar')));
    await page.evaluate(() => { window.__mesmaPagina = true; });

    await abrirJanela(page);
    await expect(janela(page)).toBeVisible();
    await puxar();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__mesmaPagina === true)).toBe(true);

    await fecharJanela(page);
    await expect(janela(page)).toHaveCount(0);
    await Promise.all([page.waitForEvent('load'), puxar()]);
    expect(await page.evaluate(() => window.__mesmaPagina === true)).toBe(false);
  });

  test('dentro do app não há nada para descarregar', async ({ page, loja }) => {
    void loja;
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Já está a usar a app' })).toBeVisible();
    await expect(page.locator('a[data-descarregar]')).toHaveCount(0);
  });
});
