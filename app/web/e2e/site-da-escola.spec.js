// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { LojaFalsa } from './lojaFalsa.js';
import { diaEmAngola } from './escolaFalsa.js';

// O site do colégio (Fase B) de ponta a ponta, no build de produção: a página inicial (o acesso rápido, as notícias e os
// próximos eventos), o menu, /noticias, uma notícia, /calendario (com o ficheiro .ics) e o «Site da escola» no painel,
// onde a secretaria escreve uma notícia e marca um evento que o site mostra logo. As notícias e os eventos são os de
// escolaFalsa.js; as regras a sério (só as publicadas, só os eventos públicos, quem escreve) estão provadas contra as
// migrações em scripts/pglite/site-do-colegio.mjs.

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
    expect(loja.rotasDesconhecidas, 'rotas da API e funções pedidas que a escola falsa não conhece').toEqual([]);
    expect(loja.telemetria.filter((e) => e.kind === 'error'), 'erros de JavaScript durante o teste').toEqual([]);
  },
});

/** A secretária da escola: só a secretaria, que escreve no site da escola. */
const CONTA_DA_SECRETARIA = {
  id: '00000000-0000-4000-8000-000000009003', name: 'Rosa Chilala', email: 'secretaria@e2e.invalid', role: 'manager',
  permissions: { escola_secretaria: true },
};

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const mesDe = (dia) => ({ param: dia.slice(0, 7), nome: MESES[Number(dia.slice(5, 7)) - 1] });

test.describe('a página inicial do colégio', () => {
  test('o acesso rápido, as últimas notícias, os próximos eventos e a faixa das inscrições', async ({ page, loja }) => {
    void loja;
    await page.goto('/');
    const rapido = page.getByRole('region', { name: 'Acesso rápido' });
    await expect(rapido.getByRole('link')).toHaveText([/A minha escola/, /Pré-inscrição/, /Calendário escolar/, /Loja escolar/]);

    await expect(page.getByRole('heading', { level: 2, name: 'Educação Adventista, rumo à excelência' })).toBeVisible();

    // As três mais recentes das publicadas; o rascunho nunca.
    const noticias = page.getByRole('region', { name: 'Notícias e calendário' });
    await expect(noticias.getByRole('article').getByRole('heading', { level: 3 })).toHaveText([
      'Visita de estudo ao Centro Médico Adventista', 'Transporte escolar: inscrições e rotas',
      'Regresso às aulas: boas-vindas ao ano lectivo 2026/2027',
    ]);
    await expect(page.getByText('Festa de fim de ano')).toHaveCount(0);

    // Os próximos eventos: os públicos que ainda não acabaram (nem a visita de ontem, nem o conselho interno).
    const eventos = page.getByRole('complementary', { name: 'Próximos eventos' });
    // (o fim do trimestre, uma data fixa do ano lectivo, também pode estar entre eles)
    await expect(eventos.getByRole('listitem').filter({ hasText: 'Reunião de encarregados de educação' })).toContainText('às 15:00');
    await expect(eventos).not.toContainText('Conselho pedagógico');
    await expect(eventos).not.toContainText('Visita de estudo da 7.ª classe');

    const faixa = page.getByRole('region', { name: 'Matrículas e pré-inscrições' });
    await expect(faixa.getByRole('link', { name: 'Fazer a pré-inscrição' })).toHaveAttribute('href', '/pre-inscricao');

    await noticias.getByRole('link', { name: 'Visita de estudo ao Centro Médico Adventista' }).click();
    await expect(page).toHaveURL('/noticias/visita-de-estudo-ao-centro-medico-adventista');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Visita de estudo ao Centro Médico Adventista');
  });

  test('o menu leva às notícias e ao calendário', async ({ page, loja, isMobile }) => {
    void loja;
    await page.goto('/');
    if (isMobile) {
      // No telemóvel, a barra de baixo: «Categorias» abre a folha com «Mais no site» logo ao primeiro toque (antes, o
      // assistente a carregar escondia a barra e o primeiro toque perdia-se).
      await page.getByRole('button', { name: 'Categorias' }).click();
      await page.getByRole('dialog').getByRole('link', { name: 'Calendário escolar', exact: true }).click();
    } else {
      const menu = page.getByRole('navigation', { name: 'Navegação Principal' });
      await expect(menu.getByRole('link')).toHaveText(['Início', 'A escola', 'Notícias', 'Calendário', 'A minha escola', 'Loja escolar']);
      await menu.getByRole('link', { name: 'Notícias', exact: true }).click();
      await expect(page).toHaveURL('/noticias');
      await expect(menu.getByRole('link', { name: 'Notícias', exact: true })).toHaveAttribute('aria-current', 'page');
      await menu.getByRole('link', { name: 'Calendário', exact: true }).click();
    }
    await expect(page).toHaveURL('/calendario');
    await expect(page.getByRole('heading', { level: 1, name: 'As datas do ano lectivo' })).toBeVisible();
  });
});

test.describe('as notícias', () => {
  test('a lista, os filtros, uma notícia com o texto, a partilha e «Mais notícias»', async ({ page, loja }) => {
    await page.goto('/noticias');
    await expect(page.getByRole('heading', { level: 1, name: 'A vida da escola' })).toBeVisible();
    const titulos = page.getByRole('main').getByRole('article').getByRole('heading', { level: 3 });
    await expect(titulos).toHaveCount(4);
    await expect(page.getByText('Festa de fim de ano')).toHaveCount(0);

    await page.getByRole('button', { name: 'Comunicados' }).click();
    await expect(page).toHaveURL('/noticias?categoria=comunicado');
    await expect(titulos).toHaveText([
      'Transporte escolar: inscrições e rotas', 'Regresso às aulas: boas-vindas ao ano lectivo 2026/2027',
      'Matrículas abertas para o ano lectivo 2025-2026',
    ]);
    expect(loja.escola.chamadas.filter((c) => c.nome === 'escola_noticias_publicas').at(-1).args).toMatchObject({ p_categoria: 'comunicado' });
    await page.getByRole('button', { name: 'Eventos' }).click();
    await expect(titulos).toHaveText(['Visita de estudo ao Centro Médico Adventista']);
    await page.getByRole('button', { name: 'Todas' }).click();
    await expect(titulos).toHaveCount(4);

    await page.getByRole('link', { name: 'Regresso às aulas: boas-vindas ao ano lectivo 2026/2027' }).click();
    await expect(page).toHaveURL('/noticias/regresso-as-aulas-2026-2027');
    const artigo = page.getByRole('main').getByRole('article').first();
    await expect(artigo.getByRole('heading', { level: 2, name: 'No primeiro dia' })).toBeVisible();
    await expect(artigo.getByRole('listitem')).toHaveText(['o uniforme completo da escola;', 'o material escolar da lista da classe;', 'o lanche e a garrafa de água.']);
    await expect(artigo.getByText('24 de Agosto de 2026')).toBeVisible();
    const whatsapp = artigo.getByRole('link', { name: 'WhatsApp' });
    await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=Regresso%20%C3%A0s%20aulas/);
    await expect(whatsapp).toHaveAttribute('href', /%2Fnoticias%2Fregresso-as-aulas-2026-2027$/);

    // Os dados para a Google: um NewsArticle com a imagem e a data.
    const dados = JSON.parse(await page.locator('script[type="application/ld+json"]').last().textContent());
    const artigoLd = (Array.isArray(dados) ? dados : [dados]).find((d) => d['@type'] === 'NewsArticle');
    expect(artigoLd).toMatchObject({ headline: 'Regresso às aulas: boas-vindas ao ano lectivo 2026/2027', datePublished: '2026-08-24T08:00:00.000Z' });
    expect(artigoLd.image[0]).toMatch(/\/images\/site\/noticia-regresso\.webp$/);

    const mais = page.getByRole('region', { name: 'Mais notícias' });
    await expect(mais.getByRole('article')).toHaveCount(3);
    await expect(mais).not.toContainText('Regresso às aulas');
  });

  test('uma notícia que não existe, ou ainda por publicar, e o endereço no singular', async ({ page, loja }) => {
    void loja;
    await page.goto('/noticias/festa-de-fim-de-ano');
    await expect(page.getByRole('heading', { level: 1, name: 'Esta notícia não existe' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver todas as notícias' })).toHaveAttribute('href', '/noticias');
    await page.goto('/noticia/transporte-escolar');
    await expect(page).toHaveURL('/noticias/transporte-escolar');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transporte escolar: inscrições e rotas');
  });
});

test.describe('o calendário escolar', () => {
  test('o mês com os eventos públicos, os filtros por tipo e o ficheiro para o telemóvel', async ({ page, loja }) => {
    const reuniao = diaEmAngola(5);
    const mes = mesDe(reuniao);
    await page.goto(`/calendario?mes=${mes.param}`);
    await expect(page.getByRole('heading', { level: 2, name: `${mes.nome} de ${reuniao.slice(0, 4)}` })).toBeVisible();

    const doMes = page.getByRole('main').locator('ul').filter({ hasText: 'Reunião de encarregados de educação' });
    await expect(doMes).toContainText('às 15:00');
    await expect(doMes).toContainText('Salão da escola');
    await expect(page.getByRole('main')).not.toContainText('Conselho pedagógico');
    // A grelha marca o dia da reunião (o texto da célula é para os leitores de ecrã).
    await expect(page.getByRole('table', { name: `${mes.nome} de ${reuniao.slice(0, 4)}` }).getByRole('cell').filter({ hasText: 'Reunião de encarregados' })).toHaveCount(1);

    // Esconder as reuniões tira-as da lista e da grelha.
    await page.getByRole('group', { name: 'Mostrar os tipos de evento' }).getByRole('button', { name: 'Reunião' }).click();
    await expect(page.getByRole('main')).not.toContainText('Reunião de encarregados de educação');

    // O mês seguinte pede outro período.
    const antes = loja.escola.chamadas.filter((c) => c.nome === 'escola_calendario_publico').length;
    await page.getByRole('button', { name: 'Mês seguinte' }).click();
    await expect.poll(() => loja.escola.chamadas.filter((c) => c.nome === 'escola_calendario_publico').length).toBeGreaterThan(antes);

    // O .ics: um ano de eventos públicos, de dia inteiro.
    const [ficheiro] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Descarregar (.ics)' }).click(),
    ]);
    expect(ficheiro.suggestedFilename()).toBe('calendario-escolar.ics');
    const ics = readFileSync(await ficheiro.path(), 'utf8');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Reunião de encarregados de educação');
    expect(ics).toContain(`DTSTART;VALUE=DATE:${reuniao.replace(/-/g, '')}`);
    expect(ics).toContain('SUMMARY:Férias escolares');
    expect(ics).not.toContain('Conselho pedagógico');
  });
});

test.describe('o «Site da escola» no painel', () => {
  test('a secretaria publica uma notícia e marca um evento, e o site mostra-os', async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DA_SECRETARIA);
    await page.goto('/admin?tab=site-escola');
    await expect(page.getByRole('heading', { name: 'Notícias', exact: true })).toBeVisible();
    const lista = page.getByRole('main').getByRole('list').filter({ hasText: 'Festa de fim de ano' });
    await expect(lista.getByRole('listitem').filter({ hasText: 'Festa de fim de ano' })).toContainText('Rascunho');

    await page.getByRole('button', { name: 'Nova notícia' }).click();
    const editor = page.getByRole('dialog', { name: 'Nova notícia' });
    await editor.getByLabel('Título').fill('Dia aberto da escola: venha conhecer-nos!');
    await expect(editor.getByLabel('Endereço')).toHaveValue('dia-aberto-da-escola-venha-conhecer-nos');
    await editor.getByLabel(/^Resumo/).fill('As portas abertas às famílias, com visitas às salas.');
    await editor.getByLabel('Texto').fill('Venha conhecer a escola.\n\n## O programa\n\n- 9h: boas-vindas\n- 10h: visita às salas');
    await editor.getByLabel('Publicar').check();
    await editor.getByRole('button', { name: 'Gravar e publicar' }).click();
    await expect(editor).toBeHidden();
    await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: 'Dia aberto da escola: venha conhecer-nos!' })).toContainText('Publicada');
    const gravada = loja.escola.noticias.find((n) => n.slug === 'dia-aberto-da-escola-venha-conhecer-nos');
    expect(gravada).toMatchObject({ publicada: true, categoria: 'noticia', resumo: 'As portas abertas às famílias, com visitas às salas.' });

    await page.getByRole('button', { name: /^Calendário/ }).click();
    await page.getByRole('button', { name: 'Novo evento' }).click();
    const evento = page.getByRole('dialog', { name: 'Novo evento' });
    await evento.getByLabel('Título').fill('Feira de ciências');
    await evento.getByLabel('Tipo').selectOption('evento');
    await evento.getByLabel('Dia (ou o primeiro dia)').fill(diaEmAngola(3));
    await evento.getByLabel(/^Hora/).fill('10:00');
    await evento.getByLabel(/^Local/).fill('Pátio da escola');
    await evento.getByRole('button', { name: 'Gravar' }).click();
    await expect(evento).toBeHidden();
    await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: 'Feira de ciências' })).toContainText('Pátio da escola');
    expect(loja.escola.eventos.find((e) => e.titulo === 'Feira de ciências')).toMatchObject({ tipo: 'evento', hora: '10:00', publico: true, fim: null });

    // O site: a notícia é a primeira, e o evento está nos próximos.
    await page.goto('/noticias');
    await expect(page.getByRole('main').getByRole('article').first()).toContainText('Dia aberto da escola: venha conhecer-nos!');
    await page.goto('/');
    await expect(page.getByRole('complementary', { name: 'Próximos eventos' })).toContainText('Feira de ciências');
  });
});
