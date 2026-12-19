// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { test as base, expect } from '@playwright/test';
import { LojaFalsa } from './lojaFalsa.js';
import { CONTA_DA_ENCARREGADA, CONTA_DA_PROFESSORA, IDS } from './escolaFalsa.js';

// A sala de aula de ponta a ponta (Fase D, como o Google Classroom), no build de produção: a encarregada vê a sala da
// Ana, entrega o trabalho de Matemática com um ficheiro e anula a entrega; a professora vê quem entregou, corrige e
// dá a nota, publica um trabalho novo com um anexo, arquiva e apaga. A escola do outro lado é a de escolaFalsa.js;
// as regras a sério (quem publica, quem entrega, a nota até aos pontos, os ficheiros) estão provadas contra as
// migrações em scripts/pglite/sala-de-aula.mjs.

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
    expect(loja.rotasDesconhecidas, 'rotas da API e funções pedidas que a escola falsa não conhece').toEqual([]);
    expect(loja.telemetria.filter((e) => e.kind === 'error'), 'erros de JavaScript durante o teste').toEqual([]);
  },
});

const chamadas = (loja, nome) => loja.escola.chamadas.filter((c) => c.nome === nome);
const aviso = (page, titulo) => page.getByRole('region', { name: /^Notifications/ }).getByRole('listitem').filter({ hasText: titulo });
const TRABALHO = 'Fracções: exercícios 1 a 10 da página 42';
const FOTOGRAFIA = { name: 'Resposta da Ana.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]) };
const FICHA = { name: 'Ficha de revisões.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ficha') };

test.describe('a sala de aula', () => {
  test('a encarregada entrega o trabalho da Ana; a professora corrige e a nota aparece', async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DA_ENCARREGADA);
    // O resumo avisa do trabalho por entregar e leva à sala.
    await page.goto('/escola');
    await expect(page.getByRole('list', { name: 'Pede atenção' }).getByRole('button', { name: '1 trabalho por entregar.' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Trabalhos por entregar' })).toContainText(TRABALHO);
    await page.getByRole('list', { name: 'Pede atenção' }).getByRole('button', { name: '1 trabalho por entregar.' }).click();
    await expect(page.getByRole('tab', { name: 'Sala de aula' })).toHaveAttribute('aria-selected', 'true');

    // As três publicações da 7.ª A: o material fixado primeiro, depois as mais recentes.
    await expect(page.getByRole('article')).toHaveCount(3);
    await expect(page.getByRole('article').first()).toHaveAccessibleName('Resumo: os sinais de pontuação');
    const trabalho = page.getByRole('article', { name: TRABALHO });
    await expect(trabalho).toContainText('Trabalho · Matemática · Marta Chissola');
    await expect(trabalho).toContainText(/Entregar até .* às 18:00 · faltam 3 dias/);
    await expect(trabalho).toContainText('Por entregar');
    await expect(trabalho.getByRole('button', { name: 'Abrir Ficha de fracções.pdf' })).toBeVisible();

    // O anexo do professor abre numa ligação assinada (o bucket é privado).
    const [janela] = await Promise.all([
      page.waitForEvent('popup'),
      trabalho.getByRole('button', { name: 'Abrir Ficha de fracções.pdf' }).click(),
    ]);
    await expect.poll(() => janela.url()).toContain(`/storage/v1/object/sign/sala-de-aula/${IDS.turma7A}/professor/`);
    await janela.close();

    // A resposta: um texto e a fotografia, que vai logo para a pasta da Ana.
    await trabalho.getByRole('button', { name: 'A minha resposta' }).click();
    await trabalho.getByLabel('A minha resposta').fill('Fiz os 10 exercícios. O 7 está na fotografia.');
    await trabalho.getByLabel('Escolher ficheiros').setInputFiles(FOTOGRAFIA);
    await expect(trabalho.getByRole('button', { name: 'Abrir Resposta da Ana.jpg' })).toBeVisible();
    const enviado = loja.ficheiros.find((f) => f.accao === 'enviado');
    expect(enviado.bucket).toBe('sala-de-aula');
    expect(enviado.caminho).toMatch(new RegExp(`^${IDS.turma7A}/alunos/${IDS.ana}/[0-9a-z]+-resposta-da-ana\\.jpg$`));

    await trabalho.getByRole('button', { name: 'Entregar', exact: true }).click();
    await expect(aviso(page, 'Trabalho entregue.')).toBeVisible();
    await expect(trabalho).toContainText('Entregue');
    const [entrega] = chamadas(loja, 'escola_sala_entregar').map((c) => c.args);
    expect(entrega).toMatchObject({ p_publicacao: IDS.trabalhoDeMat, p_aluno: IDS.ana, p_texto: 'Fiz os 10 exercícios. O 7 está na fotografia.', p_entregar: true });
    expect(entrega.p_anexos).toEqual([{ nome: 'Resposta da Ana.jpg', caminho: enviado.caminho, tamanho: FOTOGRAFIA.buffer.length, tipo: 'image/jpeg' }]);

    // A professora: o trabalho tem agora 2 de 3 entregas por corrigir. Corrige a da Ana.
    await loja.entrarComo(page, CONTA_DA_PROFESSORA);
    await page.goto('/escola');
    await expect(page.getByRole('tab', { name: 'Sala de aula' })).toHaveAttribute('aria-selected', 'true');
    const doLadoDela = page.getByRole('article', { name: TRABALHO });
    await doLadoDela.getByRole('button', { name: '2 de 3 entregaram · 2 por corrigir' }).click();
    await doLadoDela.getByRole('button', { name: /Por corrigir \(2\)/ }).click();
    await doLadoDela.getByRole('button', { name: /Ana Kiala/ }).click();
    await expect(doLadoDela).toContainText('Fiz os 10 exercícios. O 7 está na fotografia.');
    await doLadoDela.getByLabel('Nota de Ana Kiala').fill('17,5');
    await doLadoDela.getByLabel('Comentário para Ana Kiala').fill('Muito bem. Reveja o 7.');
    await doLadoDela.getByRole('button', { name: 'Gravar a correcção' }).click();
    await expect(aviso(page, 'Correcção de Ana gravada.')).toBeVisible();
    expect(chamadas(loja, 'escola_sala_corrigir').map((c) => c.args)).toEqual([
      { p_publicacao: IDS.trabalhoDeMat, p_matricula: IDS.mAna, p_nota: 17.5, p_comentario: 'Muito bem. Reveja o 7.', p_refazer: false },
    ]);
    await expect(doLadoDela.getByRole('button', { name: '2 de 3 entregaram · 1 por corrigir' })).toBeVisible();

    // A encarregada vê a nota e o comentário.
    await loja.entrarComo(page, CONTA_DA_ENCARREGADA);
    await page.goto(`/escola?aluno=${IDS.ana}&aba=sala`);
    const corrigido = page.getByRole('article', { name: TRABALHO });
    await expect(corrigido).toContainText('Corrigido');
    await expect(corrigido).toContainText('17,5 / 20');
    await corrigido.getByRole('button', { name: 'Ver a correcção' }).click();
    await expect(corrigido).toContainText('Muito bem. Reveja o 7.');
    await expect(corrigido.getByRole('button', { name: 'Anular a entrega' })).toHaveCount(0);
  });

  test('a encarregada guarda um rascunho, entrega e anula a entrega', async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DA_ENCARREGADA);
    await page.goto(`/escola?aluno=${IDS.ana}&aba=sala`);
    const trabalho = page.getByRole('article', { name: TRABALHO });
    await trabalho.getByRole('button', { name: 'A minha resposta' }).click();
    // Entregar vazio não sai do navegador.
    await trabalho.getByRole('button', { name: 'Entregar', exact: true }).click();
    await expect(aviso(page, 'Escreva a resposta ou junte um ficheiro antes de entregar.')).toBeVisible();
    expect(chamadas(loja, 'escola_sala_entregar')).toHaveLength(0);

    await trabalho.getByLabel('A minha resposta').fill('Ainda vou acabar.');
    await trabalho.getByRole('button', { name: 'Guardar rascunho' }).click();
    await expect(aviso(page, 'Rascunho guardado.')).toBeVisible();
    await expect(trabalho).toContainText('Rascunho guardado');
    await trabalho.getByLabel('A minha resposta').fill('Acabei: 1/2, 3/4, 5/6.');
    await trabalho.getByRole('button', { name: 'Entregar', exact: true }).click();
    await expect(aviso(page, 'Trabalho entregue.')).toBeVisible();
    await trabalho.getByRole('button', { name: 'Anular a entrega' }).click();
    await expect(aviso(page, /A entrega foi anulada/)).toBeVisible();
    await expect(trabalho).toContainText('Rascunho guardado');
    expect(chamadas(loja, 'escola_sala_entregar').map((c) => c.args.p_entregar)).toEqual([false, true, false]);
    // A estatística da sala acompanha: continua por entregar.
    await expect(page.getByText('Por entregar', { exact: true }).locator('..')).toContainText('1');
  });

  test('a professora publica um trabalho com um anexo, arquiva o aviso e apaga o que publicou', async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DA_PROFESSORA);
    await page.goto('/escola');
    await expect(page.getByRole('tab')).toHaveText(['Sala de aula', 'Lançar notas', 'Registar aula', 'Pauta', 'Faltas da turma', 'Horário']);
    await expect(page.getByText('Entregas por corrigir', { exact: true }).locator('..')).toContainText('1');

    await page.getByRole('button', { name: /Publicar na sala/ }).click();
    const form = page.getByRole('form', { name: 'Publicar na sala' });
    await expect(form.getByRole('button', { name: 'Trabalho' })).toHaveAttribute('aria-pressed', 'true');
    await form.getByLabel('Título').fill('Revisões para a prova');
    await form.getByLabel('Instruções').fill('Resolvam a ficha e entreguem a fotografia.');
    await form.getByLabel('Pontos').fill('10');
    await form.getByLabel('Escolher ficheiros').setInputFiles(FICHA);
    await expect(form.getByRole('button', { name: 'Abrir Ficha de revisões.pdf' })).toBeVisible();
    await form.getByRole('button', { name: 'Publicar' }).click();
    await expect(aviso(page, 'Trabalho publicado na sala.')).toBeVisible();

    const [pub] = chamadas(loja, 'escola_sala_publicar').map((c) => c.args);
    expect(pub).toMatchObject({ p_id: null, p_turma: IDS.turma7A, p_disciplina: IDS.mat, p_tipo: 'trabalho', p_titulo: 'Revisões para a prova', p_pontos: 10 });
    expect(pub.p_prazo).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(pub.p_anexos[0].caminho).toMatch(new RegExp(`^${IDS.turma7A}/professor/[0-9a-z]+-ficha-de-revisoes\\.pdf$`));
    const novo = page.getByRole('article', { name: 'Revisões para a prova' });
    await expect(novo).toContainText('10 pontos');
    await expect(novo.getByRole('button', { name: '0 de 3 entregaram' })).toBeVisible();

    // Arquivar o aviso: sai da lista e fica no arquivo.
    await page.getByRole('button', { name: 'Arquivar «Tragam a régua e o compasso na quarta-feira»' }).click();
    await expect(aviso(page, 'Arquivado.')).toBeVisible();
    await expect(page.getByRole('article', { name: 'Tragam a régua e o compasso na quarta-feira' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Arquivo (1)' }).click();
    await expect(page.getByRole('article', { name: 'Tragam a régua e o compasso na quarta-feira' })).toBeVisible();
    await page.getByRole('button', { name: 'Arquivo (1)' }).click();

    // O trabalho com entregas não tem o botão de apagar; o novo, sem entregas, apaga-se (e o anexo sai do Storage).
    await expect(page.getByRole('button', { name: `Apagar «${TRABALHO}»` })).toHaveCount(0);
    page.once('dialog', (d) => d.accept());
    await novo.getByRole('button', { name: 'Apagar «Revisões para a prova»' }).click();
    await expect(aviso(page, 'Publicação apagada.')).toBeVisible();
    await expect(novo).toHaveCount(0);
    expect(loja.ficheiros.filter((f) => f.accao === 'apagado').map((f) => f.caminho)).toEqual([pub.p_anexos[0].caminho]);
  });
});
