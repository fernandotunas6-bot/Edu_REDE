import { test as base, expect } from '@playwright/test';
import { LojaFalsa } from './lojaFalsa.js';

// O site da escola (VITE_SITE_MODO=escola, src/lib/modoSite.js), construído e servido na porta
// 4175 (playwright.config.js). O mesmo cabeçalho, rodapé e faixa da marca do resto do site, com as
// páginas da escola, e sem a loja: nem carrinho, nem pesquisa do catálogo, nem os endereços dela.

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
  },
});

test.use({ baseURL: 'http://localhost:4175' });

test('o início é o da escola, sem nada da loja', async ({ page, loja, isMobile }) => {
  void loja;
  await page.goto('/');
  await expect(page).toHaveTitle('Escola Edu REDE');
  await expect(page.getByRole('heading', { level: 1, name: 'Escola Edu REDE' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Conteúdo de exemplo');
  await expect(page.getByRole('heading', { name: 'Últimas notícias' })).toBeVisible();

  await expect(page.getByRole('button', { name: /Carrinho/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /pesquisa/i })).toHaveCount(0);
  await expect(page.locator('a[href^="/shop"], a[href="/track"], a[href^="/product/"]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/Livraria|carrinho/i);

  if (isMobile) {
    const barra = page.getByRole('navigation', { name: 'Navegação principal' });
    await expect(barra.getByRole('link')).toHaveText(['Início', 'Cursos', 'Notícias', 'Horários', 'Transportes']);
  }
});

test('o menu leva aos cursos e à página de cada curso', async ({ page, loja, isMobile }) => {
  void loja;
  await page.goto('/noticias');
  await expect(page.getByRole('heading', { level: 1, name: 'Notícias' })).toBeVisible();
  if (isMobile) {
    await page.getByRole('button', { name: 'Abrir menu' }).first().click();
    await page.getByRole('navigation', { name: 'Navegação Móvel' }).getByRole('link', { name: 'Cursos' }).click();
  } else {
    await page.getByRole('navigation', { name: 'Navegação Principal' }).getByRole('link', { name: 'Cursos' }).click();
  }
  await expect(page).toHaveURL(/\/cursos$/);
  await page.getByRole('link', { name: 'Técnico de Informática' }).click();
  await expect(page).toHaveURL(/\/cursos\/informatica$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Técnico de Informática' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Disciplinas' })).toBeVisible();
  await expect(page).toHaveTitle('Técnico de Informática — Escola Edu REDE');
});

test('horários e transportes mostram as tabelas', async ({ page, loja }) => {
  void loja;
  await page.goto('/horarios');
  await expect(page.getByRole('table')).toHaveCount(2);
  await expect(page.getByRole('table').first()).toContainText('Intervalo');

  await page.goto('/transportes');
  await expect(page.getByRole('heading', { level: 1, name: 'Transportes' })).toBeVisible();
  await expect(page.getByRole('table', { name: /Rota Norte/ })).toContainText('Largo do Mercado');
});

test('os endereços da loja voltam ao início, e os outros dão 404 da escola', async ({ page, loja }) => {
  void loja;
  for (const caminho of ['/shop', '/shop/biblias', '/product/abc123', '/track', '/colecoes', '/lojas']) {
    await page.goto(caminho);
    await expect(page, caminho).toHaveURL(/localhost:4175\/$/);
  }
  await page.goto('/contact');
  await expect(page).toHaveURL(/\/contactos$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Contactos' })).toBeVisible();

  await page.goto('/nao-existe');
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Ver os cursos/ })).toBeVisible();
});

test('o cabeçalho cabe na largura sem barra de deslocamento', async ({ page, loja, isMobile }) => {
  void loja;
  test.skip(isMobile, 'a largura do computador é a que tem o menu inteiro');
  for (const largura of [1024, 1280]) {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.goto('/cursos/informatica');
    await page.mouse.wheel(0, 400);
    const excesso = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(excesso, `largura ${largura}`).toBeLessThanOrEqual(0);
  }
});
