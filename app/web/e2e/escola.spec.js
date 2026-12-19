// REDE — a página /escola de ponta a ponta, no build de produção, com a escola falsa (e2e/escolaFalsa.js).
//
// Três contas: a direcção (tudo), um professor (as suas turmas e disciplinas) e um encarregado (o boletim do
// seu educando, só com o que foi publicado). Com CAPTURAS=pasta, cada teste guarda uma captura do ecrã.
import { test as base, expect } from '@playwright/test';
import { LojaFalsa } from './lojaFalsa.js';
import { DIRECTORA, ENCARREGADO, EscolaFalsa, PROFESSOR } from './escolaFalsa.js';

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
    expect(loja.telemetria.filter((e) => e.kind === 'error'), 'erros de JavaScript durante o teste').toEqual([]);
  },
  escola: async ({ context, loja }, entregar) => {
    expect(loja).toBeTruthy();
    const escola = new EscolaFalsa();
    await escola.ligar(context);
    await entregar(escola);
  },
});

async function captura(page, testInfo, nome) {
  if (!process.env.CAPTURAS) return;
  // Uma janela da altura da página, em vez de fullPage: com fullPage, o cabeçalho fixo aparece a meio da imagem.
  const tamanho = page.viewportSize();
  await page.evaluate(() => window.scrollTo(0, 0));
  const altura = await page.evaluate(() => document.querySelector('main')?.getBoundingClientRect().bottom || document.body.scrollHeight);
  await page.setViewportSize({ width: tamanho.width, height: Math.ceil(altura) + 24 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.CAPTURAS}/${testInfo.project.name}-${nome}.png` });
  await page.setViewportSize(tamanho);
}

const separador = (page, nome) => page.getByRole('tab', { name: nome, exact: true });

test('a direcção vê a escola, os alunos, as disciplinas e a pauta da turma', async ({ page, loja, escola }, testInfo) => {
  expect(escola).toBeTruthy();
  await loja.entrarComo(page, DIRECTORA);
  await page.goto('/escola');
  await expect(page.locator('[data-escola-nome]')).toHaveText('Colégio Horizonte');
  for (const t of ['Alunos', 'As minhas turmas', 'Notas', 'Turmas', 'Disciplinas', 'Membros']) await expect(separador(page, t)).toBeVisible();
  await expect(page.locator('[data-aluno="Ana Neto"]')).toBeVisible();
  await captura(page, testInfo, '1-direccao-alunos');

  await separador(page, 'Disciplinas').click();
  await expect(page.locator('[data-disciplina="Matemática"]')).toBeVisible();
  await expect(page.getByLabel('Professor de Matemática')).toBeVisible();
  await captura(page, testInfo, '2-direccao-disciplinas');

  await separador(page, 'Notas').click();
  await page.getByRole('button', { name: 'Pauta da turma' }).click();
  await expect(page.locator('[data-pauta="Ana Neto"]')).toBeVisible();
  await expect(page.locator('[data-pauta]')).toHaveCount(8);
  await captura(page, testInfo, '3-direccao-pauta');
});

test('o professor lança as notas da sua disciplina, e o período fechado não se edita', async ({ page, loja, escola }, testInfo) => {
  await loja.entrarComo(page, PROFESSOR);
  await page.goto('/escola');
  await separador(page, 'Notas').click();
  // Abre no período aberto (o 2.º); só as suas disciplinas aparecem.
  await expect(page.getByLabel('Período')).toHaveValue('p2');
  const opcoes = await page.getByLabel('Turma e disciplina').locator('option').allTextContents();
  expect(opcoes).toEqual(['7.ª A · Física', '7.ª A · Matemática', '7.ª B · Matemática', '8.ª A · Matemática']);
  await page.getByLabel('Turma e disciplina').selectOption({ label: '7.ª A · Matemática' });
  const nota = page.getByLabel('2.º teste de Bruno Kiala');
  await nota.fill('16,5');
  await page.getByRole('button', { name: 'Guardar notas' }).click();
  await expect.poll(() => escola.escritas.find((e) => e.tabela === 'notas')?.corpo).toEqual([
    expect.objectContaining({ aluno_id: 'aluno-1', valor: 16.5, falta: false }),
  ]);
  await captura(page, testInfo, '4-professor-notas');

  await page.getByLabel('Período').selectOption('p1');
  await expect(page.getByText('Fechado: as notas já não mudam')).toBeVisible();
  await expect(page.getByLabel('1.º teste de Bruno Kiala')).toHaveCount(0);

  await separador(page, 'As minhas turmas').click();
  await expect(page.locator('[data-minha-turma]')).toHaveCount(3);
});

test('o encarregado vê o boletim do seu educando, e só o que foi publicado', async ({ page, loja, escola }, testInfo) => {
  expect(escola).toBeTruthy();
  await loja.entrarComo(page, ENCARREGADO);
  await page.goto('/escola');
  await expect(separador(page, 'Boletim')).toHaveAttribute('aria-selected', 'true');
  await expect(separador(page, 'Alunos')).toHaveCount(0);
  await expect(separador(page, 'Notas')).toHaveCount(0);
  const boletim = page.locator('[data-boletim="Ana Neto"]');
  await expect(boletim).toBeVisible();
  await expect(page.locator('[data-boletim]')).toHaveCount(1);
  await expect(boletim.locator('[data-boletim-disciplina]')).toHaveCount(7);
  // O Inglês do 2.º trimestre não foi publicado: a disciplina fica sem média nesse período.
  await expect(boletim.locator('[data-boletim-disciplina="Inglês"] [data-media-disciplina]')).toHaveText('—');
  await boletim.locator('[data-boletim-disciplina="Matemática"] button').click();
  await expect(boletim.locator('[data-boletim-disciplina="Matemática"]')).toContainText('2.º teste');
  await captura(page, testInfo, '5-encarregado-boletim');
});
