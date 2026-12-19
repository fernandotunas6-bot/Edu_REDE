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

// O separador dos comunicados leva o número por ler no nome acessível («Comunicados 2 por ler»).
const separador = (page, nome) => page.getByRole('tab', { name: nome === 'Comunicados' ? /^Comunicados/ : nome, exact: nome !== 'Comunicados' });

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
  // As suas disciplinas e, como director da 7.ª B, todas as dessa turma (acompanha; só lança as suas).
  expect(opcoes).toEqual(['7.ª A · Física', '7.ª A · Matemática', '7.ª B · Biologia', '7.ª B · Educação Física', '7.ª B · Física',
    '7.ª B · História', '7.ª B · Inglês', '7.ª B · Língua Portuguesa', '7.ª B · Matemática', '8.ª A · Matemática']);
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

test('o professor faz a chamada e, como director da 7.ª B, decide uma justificação', async ({ page, loja, escola }, testInfo) => {
  await loja.entrarComo(page, PROFESSOR);
  await page.goto('/escola');
  await separador(page, 'Assiduidade').click();
  const fila = page.getByRole('region', { name: 'Justificações por decidir' });
  // Só a 7.ª B, que dirige: a falta da 7.ª A (por justificar) não aparece; a pedida da Isabel sim.
  await expect(fila.locator('[data-justificacao]')).toHaveCount(1);
  await expect(fila.locator('[data-justificacao="Isabel Mendes"]')).toContainText('febre');

  await page.getByLabel('Aula', { exact: true }).selectOption({ label: '7.ª A · Matemática' });
  await expect(page.locator('[data-chamada-aluno]')).toHaveCount(8);
  await page.getByRole('button', { name: 'Falta: Bruno Kiala' }).click();
  await page.getByRole('button', { name: 'Atraso: Carla Domingos' }).click();
  await expect(page.locator('[data-total="falta"]')).toContainText('1');
  await expect(page.locator('[data-total="atraso"]')).toContainText('1');
  await captura(page, testInfo, '6-professor-chamada');
  await page.getByRole('button', { name: 'Gravar chamada' }).click();
  await expect.poll(() => escola.escritas.find((e) => e.tabela === 'faltas')?.corpo).toEqual([
    expect.objectContaining({ aluno_id: 'aluno-1', tipo: 'falta', turma_disciplina_id: 't7a-mat', tempo: 1 }),
    expect.objectContaining({ aluno_id: 'aluno-2', tipo: 'atraso', turma_disciplina_id: 't7a-mat', tempo: 1 }),
  ]);

  await fila.getByLabel('Nota para Isabel Mendes').fill('Atestado entregue na secretaria.');
  await fila.getByRole('button', { name: 'Aceitar' }).click();
  await expect.poll(() => escola.escritas.find((e) => e.tabela === 'rpc/decidir_justificacao')?.corpo)
    .toEqual({ p_falta: 'f4', p_aceite: true, p_nota: 'Atestado entregue na secretaria.' });
  await expect(fila.getByText('Nenhuma justificação à espera')).toBeVisible();
});

test('o encarregado lê os comunicados e pede a justificação de uma falta', async ({ page, loja, escola }, testInfo) => {
  await loja.entrarComo(page, ENCARREGADO);
  await page.goto('/escola');
  // A reunião (importante) e o teste da 7.ª A estão por ler; o da equipa nem chega à família.
  await expect(page.locator('[data-por-ler]')).toHaveText('2');
  await separador(page, 'Comunicados').click();
  await expect(page.locator('[data-comunicado]')).toHaveCount(3);
  await expect(page.locator('[data-comunicado="Conselho pedagógico"]')).toHaveCount(0);
  await expect(page.locator('[data-comunicado]').first()).toHaveAttribute('data-comunicado', 'Reunião de encarregados — 1.º trimestre');
  await captura(page, testInfo, '7-encarregado-comunicados');
  await page.locator('[data-comunicado="Reunião de encarregados — 1.º trimestre"] button').first().click();
  await expect(page.getByText('salão polivalente')).toBeVisible();
  await expect.poll(() => escola.escritas.find((e) => e.tabela === 'comunicado_leituras')?.corpo)
    .toEqual(expect.objectContaining({ comunicado_id: 'c1' }));
  await expect(page.locator('[data-por-ler]')).toHaveText('1');

  await separador(page, 'Assiduidade').click();
  const ana = page.locator('[data-faltas-aluno="Ana Neto"]');
  await expect(ana.locator('[data-total-familia="faltas"]')).toContainText('2');
  await expect(ana.locator('[data-total-familia="justificadas"]')).toContainText('1');
  const linha = ana.locator('[data-falta="2026-12-01|2"]');
  await linha.getByRole('button', { name: 'Pedir justificação' }).click();
  await linha.getByLabel('Motivo da falta').fill('Esteve doente com febre; levo a declaração médica.');
  await linha.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect.poll(() => escola.escritas.find((e) => e.tabela === 'rpc/pedir_justificacao')?.corpo)
    .toEqual({ p_falta: 'f1', p_texto: 'Esteve doente com febre; levo a declaração médica.' });
  await expect(linha.locator('[data-estado]')).toHaveAttribute('data-estado', 'pedida');
  await captura(page, testInfo, '8-encarregado-assiduidade');
});

test('a direcção envia um comunicado importante às famílias e vê quantos já leram', async ({ page, loja, escola }, testInfo) => {
  await loja.entrarComo(page, DIRECTORA);
  await page.goto('/escola');
  await separador(page, 'Comunicados').click();
  await page.locator('[data-comunicado="Férias de Natal"] button').first().click();
  await expect(page.locator('[data-comunicado="Férias de Natal"] [data-leituras]')).toHaveAttribute('data-leituras', '2');
  const form = page.getByRole('form', { name: 'Novo comunicado' });
  await form.getByLabel('Título').fill('Vacinação na escola');
  await form.getByLabel('Mensagem').fill('Na segunda-feira há vacinação contra o sarampo. Tragam o boletim de vacinas.');
  await form.getByLabel('Destino').selectOption('familias');
  await form.getByRole('switch', { name: 'Importante' }).click();
  await form.getByRole('button', { name: 'Enviar' }).click();
  await expect.poll(() => escola.escritas.find((e) => e.tabela === 'comunicados')?.corpo).toEqual(expect.objectContaining({
    escola_id: '00000000-0000-4000-8000-00000000e5c0', titulo: 'Vacinação na escola', destino: 'familias', importante: true, turma_id: null,
  }));
  await expect(page.locator('[data-comunicado="Vacinação na escola"]')).toBeVisible();
  await captura(page, testInfo, '9-direccao-comunicados');
});
