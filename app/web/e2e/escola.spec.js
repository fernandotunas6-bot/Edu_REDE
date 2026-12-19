// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import fs from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { CONTA_DE_CLIENTE, LojaFalsa } from './lojaFalsa.js';
import { CONTA_DA_ENCARREGADA, CONTA_DA_PROFESSORA, IDS, diaEmAngola } from './escolaFalsa.js';

// As páginas da escola de ponta a ponta, no build de produção: a oferta formativa e a pré-inscrição (sem conta), e
// «A minha escola» da encarregada (o portal do aluno: o resumo, as notas, as faltas com os pedidos de justificação, as
// propinas, o horário, o percurso e os professores) e da professora (lançar notas, registar a aula, a pauta, as faltas
// da turma e a resposta aos pedidos). A sala de aula tem os seus em sala-de-aula.spec.js. A escola do outro lado é a de escolaFalsa.js; as regras a sério estão provadas contra as
// migrações em scripts/pglite/. Aqui prova-se que os ecrãs se ligam e que o que sai do navegador é o que a base de
// dados espera.

const test = base.extend({
  loja: async ({ context }, entregar) => {
    const loja = new LojaFalsa();
    await loja.ligar(context);
    await entregar(loja);
    expect(loja.rotasDesconhecidas, 'rotas da API e funções pedidas que a escola falsa não conhece').toEqual([]);
    expect(loja.telemetria.filter((e) => e.kind === 'error'), 'erros de JavaScript durante o teste').toEqual([]);
  },
});

/** Os kwanzas como o site os escreve (o separador dos milhares é um espaço fino). */
const kz = (n) => new RegExp(`${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\\s')} Kz`);
const chamadas = (loja, nome) => loja.escola.chamadas.filter((c) => c.nome === nome);
/** Um aviso do canto do ecrã (sonner: a região «Notifications»). */
const aviso = (page, titulo) => page.getByRole('region', { name: /^Notifications/ }).getByRole('listitem').filter({ hasText: titulo });

// ---------------------------------------------------------------------------------------------------------------
// A oferta formativa e a pré-inscrição
// ---------------------------------------------------------------------------------------------------------------

test.describe('a oferta formativa', () => {
  test('as classes por ciclo, com as disciplinas, os cursos e os preços', async ({ page, loja }) => {
    void loja;
    await page.goto('/oferta-formativa');
    await expect(page.getByRole('heading', { level: 1, name: 'O que se aprende connosco' })).toBeVisible();
    await expect(page.getByText('Oferta formativa · 2027/2028')).toBeVisible();
    const ciclos = page.getByRole('navigation', { name: 'Ciclos' });
    await expect(ciclos.getByRole('link')).toHaveText(['Ensino primário', 'I ciclo do secundário', 'II ciclo do secundário']);

    const classe = (nome) => page.locator('article').filter({ has: page.getByRole('heading', { level: 3, name: nome, exact: true }) });
    const primeira = classe('1.ª classe');
    await expect(primeira).toContainText('17 tempos por semana');
    await expect(primeira.getByRole('listitem')).toHaveText(['Língua Portuguesa · 7t', 'Matemática · 7t', 'Estudo do Meio · 3t']);
    await expect(primeira).toContainText(kz(25000));
    await expect(primeira).toContainText(kz(15000));

    // Os cursos do II ciclo, com o tipo, as classes, as saídas e as vagas.
    const cursos = page.getByRole('list', { name: 'Cursos do ensino médio' });
    await expect(cursos.getByRole('listitem', { name: /^Ciências/ })).toHaveCount(2);
    const cfb = cursos.getByRole('listitem', { name: 'Ciências Físicas e Biológicas' });
    await expect(cfb).toContainText('Ensino geral');
    await expect(cfb).toContainText('10.ª à 12.ª classe');
    await expect(cfb).toContainText('Saídas:Medicina, Enfermagem, Engenharias');
    await expect(cfb).toContainText('Vagas na 10.ª classe:80');

    // A 10.ª classe: as disciplinas comuns e as de cada curso, com o exame onde o há.
    const decima = classe('10.ª classe');
    await expect(decima).toContainText('8 tempos por semana');
    await expect(decima).toContainText('Ciências Físicas e Biológicas (CFB)');
    await expect(decima).toContainText('Ciências Económicas e Jurídicas (CEJ)');
    await expect(decima.getByRole('listitem').filter({ hasText: 'Biologia' })).toContainText('exame');

    await decima.getByRole('link', { name: 'Pré-inscrever na 10.ª classe' }).click();
    await expect(page).toHaveURL(`/pre-inscricao?classe=${IDS.decima}`);
    await expect(page.getByLabel('Classe pretendida')).toHaveValue(IDS.decima);
    // II ciclo: o curso passa a ser pedido.
    await expect(page.getByLabel('Curso *', { exact: true }).locator('option')).toHaveText(['— escolher —', 'Ciências Económicas e Jurídicas', 'Ciências Físicas e Biológicas']);
  });

  test('com as pré-inscrições fechadas, nem a oferta nem o formulário as aceitam', async ({ page, loja }) => {
    Object.assign(loja.escola.configuracao, { pre_inscricoes_abertas: false, pre_inscricoes_texto: 'Abrem a 4 de Janeiro, para o ano lectivo 2027/2028.' });
    await page.goto('/oferta-formativa');
    await expect(page.getByRole('heading', { level: 3, name: '7.ª classe', exact: true })).toBeVisible();
    // O rodapé leva sempre à página da pré-inscrição (que diz quando abrem); a oferta não a oferece.
    await expect(page.getByRole('main').getByRole('link', { name: 'Fazer a pré-inscrição' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Pré-inscrever na/ })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('link', { name: 'Falar com a secretaria' })).toHaveAttribute('href', '/contact');

    await page.goto('/pre-inscricao');
    await expect(page.getByRole('heading', { name: 'Pré-inscrições fechadas de momento' })).toBeVisible();
    await expect(page.getByText('Abrem a 4 de Janeiro, para o ano lectivo 2027/2028.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar a pré-inscrição' })).toHaveCount(0);
  });
});

/** Preenche o encarregado e o consentimento (o que se repete em todas as pré-inscrições). */
async function preencherEncarregado(page, { nome = 'Rui Kapinga', telefone = '923 456 789', email = 'rui.kapinga@exemplo.invalid' } = {}) {
  await page.getByLabel('Nome completo *', { exact: true }).fill(nome);
  await page.getByLabel('Parentesco').selectOption('pai');
  await page.getByLabel('Telefone (WhatsApp)').fill(telefone);
  await page.getByLabel('Email (opcional)').fill(email);
  await page.locator('form').getByRole('checkbox').click();
}

test.describe('a pré-inscrição', () => {
  test('uma transferência para a 10.ª classe chega à secretaria com o curso, o campus e o telefone arrumado', async ({ page, loja }) => {
    await page.goto(`/pre-inscricao?classe=${IDS.decima}`);
    await expect(page.getByText('Pré-inscrição · ano lectivo 2027/2028')).toBeVisible();
    await expect(page.getByText('Pré-inscrições abertas até 31 de Janeiro.')).toBeVisible();

    await page.getByLabel('Nome completo do aluno').fill('Tiago Kapinga');
    await page.getByLabel('Data de nascimento').fill('2011-04-20');
    await page.getByLabel('Sexo').selectOption('M');
    await page.getByLabel('Curso *', { exact: true }).selectOption(IDS.cfb);
    await page.getByText('Transferência de outra escola').click();
    await preencherEncarregado(page);

    // Uma transferência sem a escola anterior não sai do navegador.
    const enviar = page.getByRole('button', { name: 'Enviar a pré-inscrição' });
    await enviar.click();
    await expect(page.getByRole('alert')).toHaveText('Indique a escola e a classe anteriores.');
    expect(loja.escola.pedidosDePreInscricao).toHaveLength(0);

    await page.getByLabel('Escola e classe anteriores').fill('Escola Secundária do Huambo, 9.ª classe');
    await enviar.click();
    await expect(page.getByRole('heading', { name: 'Pré-inscrição recebida' })).toBeVisible();
    await expect(page.getByText('Guarde o número PI-2027-00001')).toBeVisible();

    expect(loja.escola.preInscricoes).toHaveLength(1);
    expect(loja.escola.preInscricoes[0]).toMatchObject({
      numero: 'PI-2027-00001', classe_id: IDS.decima, curso_id: IDS.cfb, escola_id: 'campus-sede', tipo: 'transferencia',
      aluno_nome: 'Tiago Kapinga', data_nascimento: '2011-04-20', sexo: 'M',
      escola_anterior: 'Escola Secundária do Huambo, 9.ª classe',
      encarregado_nome: 'Rui Kapinga', parentesco: 'pai', encarregado_telefone: '+244 923 456 789',
      encarregado_email: 'rui.kapinga@exemplo.invalid', consentimento: true,
    });
    // O isco para robôs vai vazio.
    expect(loja.escola.pedidosDePreInscricao[0].website).toBe('');

    // Outro educando: o encarregado fica, o aluno não.
    await page.getByRole('button', { name: 'Pré-inscrever outro educando' }).click();
    await expect(page.getByLabel('Nome completo do aluno')).toHaveValue('');
    await expect(page.getByLabel('Nome completo *', { exact: true })).toHaveValue('Rui Kapinga');
    await expect(page.getByLabel('Telefone (WhatsApp)')).toHaveValue('923 456 789');
  });

  test('sem o nome do aluno, nada segue para o servidor', async ({ page, loja }) => {
    await page.goto('/pre-inscricao');
    await page.getByRole('button', { name: 'Enviar a pré-inscrição' }).click();
    await expect(page.getByRole('alert')).toHaveText('Indique o nome completo do aluno.');
    expect(loja.escola.pedidosDePreInscricao).toHaveLength(0);
  });

  test('o mesmo aluno outra vez: a recusa do servidor aparece e o formulário fica como estava', async ({ page, loja }) => {
    loja.escola.preInscrever({
      classe_id: IDS.setima, aluno_nome: 'Luísa Kapinga', data_nascimento: '2014-02-11', encarregado_nome: 'Rui Kapinga',
      encarregado_telefone: '+244 923 456 789', consentimento: true,
    });
    await page.goto('/pre-inscricao');
    await page.getByLabel('Nome completo do aluno').fill('Luísa Kapinga');
    await page.getByLabel('Data de nascimento').fill('2014-02-11');
    await page.getByLabel('Classe pretendida').selectOption(IDS.setima);
    // A 7.ª classe não tem cursos: o campo não aparece.
    await expect(page.getByLabel('Curso *', { exact: true })).toHaveCount(0);
    await preencherEncarregado(page, { telefone: '+244923456789' });
    await page.getByRole('button', { name: 'Enviar a pré-inscrição' }).click();

    await expect(page.getByRole('alert')).toHaveText('Já existe uma pré-inscrição deste aluno com este telefone. A secretaria vai contactá-lo.');
    expect(loja.escola.preInscricoes).toHaveLength(1);
    await expect(page.getByLabel('Nome completo do aluno')).toHaveValue('Luísa Kapinga');
    await expect(page.getByRole('button', { name: 'Enviar a pré-inscrição' })).toBeEnabled();
  });
});

// ---------------------------------------------------------------------------------------------------------------
// «A minha escola»: quem não está ligado à escola
// ---------------------------------------------------------------------------------------------------------------

test('sem sessão, «A minha escola» leva a entrar e volta para lá', async ({ page, loja }) => {
  void loja;
  await page.goto('/escola');
  await expect(page.getByText('Alunos, encarregados de educação e professores: entre na sua conta')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/login?redirect=%2Fescola');
});

test('uma conta que a secretaria ainda não ligou vê o que fazer', async ({ page, loja }) => {
  await loja.entrarComo(page, CONTA_DE_CLIENTE);
  await page.goto('/escola');
  await expect(page.getByRole('heading', { name: 'Esta conta ainda não está ligada à escola' })).toBeVisible();
  await expect(page.getByText('Peça à secretaria da escola para ligar esta conta')).toBeVisible();
  expect(chamadas(loja, 'escola_boletim')).toHaveLength(0);
});

// ---------------------------------------------------------------------------------------------------------------
// «A minha escola»: a encarregada de educação
// ---------------------------------------------------------------------------------------------------------------

test.describe('a encarregada de educação', () => {
  test.beforeEach(async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DA_ENCARREGADA);
  });

  test('vê o resumo, as notas publicadas, as propinas, os recibos e o horário de cada educando', async ({ page, loja }) => {
    await page.goto('/escola');
    await expect(page.getByRole('heading', { level: 1, name: 'A minha escola' })).toBeVisible();
    await expect(page.getByText('Ano lectivo 2026/2027', { exact: true })).toBeVisible();
    const quem = page.getByRole('tablist', { name: 'Quem' });
    await expect(quem.getByRole('tab')).toHaveText([/Ana.*7\.ª classe A/, /Pedro.*1\.ª classe B/]);
    await expect(quem.getByRole('tab', { name: /Ana/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Processo 2024-0012 · 7.ª classe A · 2026/2027 · Mãe')).toBeVisible();
    await expect(page.getByText('Direcção de turma: Marta Chissola')).toBeVisible();

    // O resumo: o que pede atenção primeiro (a propina vencida, a falta por justificar, o pedido à espera, o trabalho da
    // sala de aula por entregar) e os números do ano (8 aulas, 2 faltas: 75 % de presença).
    await expect(page.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('list', { name: 'Pede atenção' }).getByRole('button')).toHaveText([
      /20\s000 Kz em propinas já venceram\./,
      '1 falta por justificar. Se houve motivo, peça a justificação.',
      '1 pedido de justificação à espera do director de turma.',
      '1 trabalho por entregar.',
    ]);
    await expect(page.getByText('75 %')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Da escola', exact: true })).toContainText('Regresso às aulas');
    await expect(page.getByRole('switch', { name: /Receber os avisos/ })).toBeChecked();

    // O boletim: só o 1.º trimestre está publicado. A negativa a Matemática fica a vermelho.
    await page.getByRole('tab', { name: 'Notas' }).click();
    const matematica = page.getByRole('row', { name: /^Matemática/ });
    await expect(matematica.getByRole('cell')).toHaveText(['Matemática', '9', '·', '·', '—', '—', '—']);
    await expect(matematica.getByRole('cell').nth(1)).toHaveClass(/text-red-600/);
    await expect(page.getByRole('row', { name: /^Língua Portuguesa/ }).getByRole('cell').nth(1)).toHaveText('13');
    await expect(page.getByText('Notas por lançar')).toBeVisible();

    await page.getByRole('tab', { name: 'Propinas' }).click();
    await expect(page.getByText(kz(50000)).first()).toBeVisible();
    await expect(page.getByText(/20\s000 Kz já venceram/)).toBeVisible();
    const novembro = page.getByRole('row', { name: /Propina de Novembro/ });
    await expect(novembro).toContainText('Paga em parte');
    await expect(novembro.getByRole('cell').nth(3)).toHaveText(kz(20000));
    await expect(page.getByRole('row', { name: /Propina de Dezembro/ })).toContainText('Por pagar');
    // A de Outubro está paga: não aparece nas por pagar.
    await expect(page.getByRole('cell', { name: 'Propina de Outubro' })).toHaveCount(0);
    const recibo = page.getByRole('row', { name: /RE-2026-00031/ });
    await expect(recibo).toContainText('Multicaixa Express');
    await expect(recibo).toContainText(kz(30000));

    await page.getByRole('tab', { name: 'Horário' }).click();
    await expect(page.getByText('Segunda', { exact: true })).toBeVisible();
    const primeiraAula = page.getByRole('listitem').filter({ hasText: '07:00–07:45' });
    await expect(primeiraAula).toContainText('Matemática');
    await expect(primeiraAula).toContainText('Marta Chissola · Sala 12');
    await expect(page.getByRole('listitem').filter({ hasText: 'Física' })).toContainText('Sala Lab. 2');

    // O outro educando: o separador volta ao resumo, sem nada a pedir atenção; ainda sem notas publicadas.
    await quem.getByRole('tab', { name: /Pedro/ }).click();
    await expect(page.getByText('Processo 2025-0040 · 1.ª classe B · 2026/2027 · Mãe')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Direcção de turma: Rosa Ngueve')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Pede atenção' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Notas' }).click();
    await expect(page.getByText('A escola ainda não publicou as notas do 1.º trimestre.')).toBeVisible();

    // Só se pediram os boletins dos educandos dela.
    expect(new Set(chamadas(loja, 'escola_boletim').map((c) => c.args.p_matricula))).toEqual(new Set([IDS.mAna, IDS.mPedro]));
  });

  test('o aviso das propinas abre o educando certo no separador certo', async ({ page, loja }) => {
    void loja;
    await page.goto(`/escola?aluno=${IDS.pedro}&aba=propinas`);
    await expect(page.getByText('Pedro Kiala', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Propinas' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Nada vencido. Obrigado!')).toBeVisible();
    await expect(page.getByText('Sem propinas por pagar.')).toBeVisible();
  });

  test('pede a justificação de uma falta; a directora de turma recusa, e o pedido segue outra vez', async ({ page, loja }) => {
    // O aviso das faltas abre o educando no separador das faltas.
    await page.goto(`/escola?aluno=${IDS.ana}&aba=faltas`);
    await expect(page.getByRole('tab', { name: 'Faltas' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('row', { name: /^Matemática/ }).getByRole('cell')).toHaveText(['Matemática', '4', '1', '0', '0', '75 %']);
    const pedida = page.getByRole('row', { name: new RegExp(`^${diaEmAngola(-6)} · 2\\.º`) });
    await expect(pedida).toContainText('À espera de resposta');
    await expect(pedida).toContainText('«Esteve com febre e foi ao centro de saúde.»');
    await expect(pedida.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('row', { name: new RegExp(`^${diaEmAngola(-1)} · 3\\.º`) })).toContainText('Atraso');

    const falta = page.getByRole('row', { name: new RegExp(`^${diaEmAngola(-2)} · 2\\.º`) });
    await falta.getByRole('button', { name: 'Pedir a justificação' }).click();
    const dialogo = page.getByRole('dialog', { name: /^Justificar a falta de / });
    await expect(dialogo).toContainText('Matemática, 2.º tempo.');
    await expect(dialogo.getByRole('button', { name: 'Enviar o pedido' })).toBeDisabled();
    await dialogo.getByLabel('Motivo da falta').fill('Foi ao funeral da avó.');
    await dialogo.getByRole('button', { name: 'Enviar o pedido' }).click();
    await expect(aviso(page, 'Pedido enviado ao director de turma.')).toBeVisible();
    await expect(falta).toContainText('À espera de resposta');
    await expect(falta.getByRole('button')).toHaveCount(0);
    expect(chamadas(loja, 'escola_pedir_justificacao').map((c) => c.args)).toEqual([
      { p_aula: IDS.aulaDeAnteontem, p_matricula: IDS.mAna, p_texto: 'Foi ao funeral da avó.' },
    ]);

    // A directora de turma abre o aviso do pedido: as faltas da turma, com os dois pedidos da Ana. Recusa o novo.
    await loja.entrarComo(page, CONTA_DA_PROFESSORA);
    await page.goto(`/escola?turma=${IDS.turma7A}&aba=faltas`);
    await expect(page.getByRole('tab', { name: 'Faltas da turma' })).toHaveAttribute('aria-selected', 'true');
    const pedidos = page.getByRole('region', { name: 'Pedidos de justificação' }).getByRole('listitem');
    await expect(pedidos).toHaveCount(2);
    const novo = pedidos.filter({ hasText: 'Foi ao funeral da avó.' });
    await expect(novo).toContainText(`${diaEmAngola(-2)} · 2.º tempo · Matemática`);
    await novo.getByRole('button', { name: 'Recusar' }).click();
    const recusa = page.getByRole('dialog', { name: 'Recusar a justificação de Ana Kiala' });
    await recusa.getByLabel('Porque recusa').fill('Falta o comprovativo; traga-o à secretaria.');
    await recusa.getByRole('button', { name: 'Recusar' }).click();
    await expect(aviso(page, 'Justificação recusada')).toBeVisible();
    await expect(pedidos).toHaveCount(1);
    expect(chamadas(loja, 'escola_responder_justificacao').map((c) => c.args)).toEqual([
      { p_aula: IDS.aulaDeAnteontem, p_matricula: IDS.mAna, p_aceitar: false, p_resposta: 'Falta o comprovativo; traga-o à secretaria.' },
    ]);

    // A encarregada vê a resposta e pode pedir outra vez.
    await loja.entrarComo(page, CONTA_DA_ENCARREGADA);
    await page.goto(`/escola?aluno=${IDS.ana}&aba=faltas`);
    await expect(falta).toContainText('Justificação recusada');
    await expect(falta).toContainText('Resposta: Falta o comprovativo; traga-o à secretaria.');
    await expect(falta.getByRole('button', { name: 'Pedir outra vez' })).toBeVisible();
  });

  test('o percurso mostra o ano passado com o boletim, e os professores da turma', async ({ page, loja }) => {
    await page.goto(`/escola?aluno=${IDS.ana}&aba=percurso`);
    const passado = page.getByRole('row', { name: /^2025\/2026/ });
    await expect(passado.getByRole('cell')).toHaveText(['2025/2026', '6.ª classe', 'A', 'Transita', '7,7', 'Ver o boletim']);
    await expect(page.getByRole('row', { name: /^2026\/2027/ })).toContainText('Notas por lançar');
    await passado.getByRole('button', { name: 'Ver o boletim' }).click();
    await expect(page.getByRole('row', { name: /^Educação Moral e Cívica/ }).getByRole('cell').nth(1)).toHaveText('8');
    await expect(passado.getByRole('button', { name: 'Fechar o boletim' })).toHaveAttribute('aria-expanded', 'true');
    expect(chamadas(loja, 'escola_boletim').map((c) => c.args.p_matricula)).toEqual([IDS.mAnaPassado]);

    await page.getByRole('tab', { name: 'Professores' }).click();
    await expect(page.getByText('Direcção de turma · 7.ª classe A')).toBeVisible();
    const professores = page.getByRole('list', { name: 'As disciplinas e os professores' }).getByRole('listitem');
    await expect(professores).toHaveText([/Língua Portuguesa.*Domingos Sapalo/, /Matemática.*Marta Chissola/, /Física.*Ainda por atribuir/]);
  });

  test('desliga os avisos da escola no resumo', async ({ page, loja }) => {
    await page.goto('/escola');
    const avisos = page.getByRole('switch', { name: /Receber os avisos/ });
    await expect(avisos).toBeChecked();
    await avisos.click();
    await expect(aviso(page, 'Deixa de receber os avisos da escola.')).toBeVisible();
    await expect(avisos).not.toBeChecked();
    expect(chamadas(loja, 'escola_os_meus_avisos').map((c) => c.args)).toEqual([{ p_recebe: false }]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// «A minha escola»: a professora (Matemática na 7.ª A, e directora de turma)
// ---------------------------------------------------------------------------------------------------------------

test.describe('a professora', () => {
  test.beforeEach(async ({ page, loja }) => {
    await loja.entrarComo(page, CONTA_DA_PROFESSORA);
    await page.goto('/escola');
    await expect(page.getByRole('button', { name: '7.ª classe A · Matemática · Manhã' })).toBeVisible();
  });

  test('lança as notas do trimestre aberto, e a pauta mostra-as', async ({ page, loja }) => {
    // Abre na sala de aula (sala-de-aula.spec.js); as notas estão no separador seguinte.
    await expect(page.getByRole('tab')).toHaveText(['Sala de aula', 'Lançar notas', 'Registar aula', 'Pauta', 'Faltas da turma', 'Horário']);
    await expect(page.getByRole('tab', { name: 'Sala de aula' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Lançar notas' }).click();
    // O 1.º trimestre está fechado: abre no 2.º, com o que já lá estava.
    await expect(page.getByLabel('Período')).toHaveValue('2');
    await expect(page.getByLabel('MAC de Ana Kiala')).toHaveValue('12');

    // Uma nota fora da escala fica marcada e não se grava.
    await page.getByLabel('MAC de Carla Domingos').fill('25');
    await expect(page.getByLabel('MAC de Carla Domingos')).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Gravar notas' }).click();
    await expect(aviso(page, 'Há notas por corrigir')).toBeVisible();
    expect(chamadas(loja, 'escola_lancar_notas')).toHaveLength(0);
    await page.getByLabel('MAC de Carla Domingos').fill('');

    await page.getByLabel('MAC de Bruno Mateus').fill('12');
    await page.getByLabel('NPP de Bruno Mateus').fill('14');
    await page.getByLabel('NPT de Bruno Mateus').fill('16');
    const bruno = page.getByRole('row', { name: /Bruno Mateus/ });
    await expect(bruno.getByRole('cell').nth(5)).toHaveText('14');
    await expect(page.getByText('1 por gravar')).toBeVisible();
    await page.getByRole('button', { name: 'Gravar notas' }).click();
    await expect(aviso(page, '1 aluno gravado')).toBeVisible();
    expect(chamadas(loja, 'escola_lancar_notas').map((c) => c.args)).toEqual([{
      p_turma: IDS.turma7A, p_disciplina: IDS.mat, p_trimestre: 2,
      p_notas: [{ matricula_id: IDS.mBruno, mac: 12, npp: 14, npt: 16, observacao: '' }],
    }]);

    // O trimestre fechado mostra as notas, mas não deixa mudá-las.
    await page.getByLabel('Período').selectOption('1');
    await expect(page.getByText('Este trimestre está fechado: as notas já não se mudam.')).toBeVisible();
    await expect(page.getByLabel('MAC de Bruno Mateus')).toHaveValue('14');
    await expect(page.getByLabel('MAC de Bruno Mateus')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Gravar notas' })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Pauta' }).click();
    await page.getByLabel('Pauta', { exact: true }).selectOption('2');
    await expect(page.getByText('Pauta do 2.º trimestre — 7.ª classe A (2026/2027)')).toBeVisible();
    await expect(page.locator('td[title="Matemática: MAC 12 · NPP 14 · NPT 16"]')).toHaveText('14');

    // A pauta vai para o Excel (a pauta, o detalhe por disciplina e as siglas) e para CSV.
    await page.getByRole('button', { name: 'Exportar' }).click();
    const [excel] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Excel (.xlsx)' }).click()]);
    expect(excel.suggestedFilename()).toMatch(/^pauta-do-2-trimestre-7-classe-a-2026-2027-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const livro = fs.readFileSync(await excel.path()).toString('utf8');
    expect(livro).toContain('<sheet name="2.º trimestre"');
    expect(livro).toContain('<sheet name="Por disciplina"');
    expect(livro).toContain('Bruno Mateus');
    await page.getByRole('button', { name: 'Exportar' }).click();
    const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()]);
    const linhas = fs.readFileSync(await csv.path()).toString('utf8').split('\r\n');
    expect(linhas[0]).toMatch(/^\uFEFFN\.º;Nome;/);
    expect(linhas.find((l) => l.includes('Bruno Mateus'))).toMatch(/;14(;|$)/);
  });

  test('regista a aula com as faltas e os atrasos, e ela aparece nas últimas aulas', async ({ page, loja }) => {
    await page.getByRole('tab', { name: 'Registar aula' }).click();
    await expect(page.getByLabel('Dia', { exact: true })).toHaveValue(diaEmAngola());
    await expect(page.getByText('3 alunos · 0 faltas · 0 atrasos')).toBeVisible();

    // Sem sumário, a aula não se regista.
    await page.getByRole('button', { name: 'Registar aula' }).click();
    await expect(aviso(page, 'Escreva o sumário da aula')).toBeVisible();
    expect(chamadas(loja, 'escola_registar_aula')).toHaveLength(0);

    await page.getByLabel('Sumário').fill('Equações do 1.º grau: exercícios');
    await page.getByRole('group', { name: 'Presença de Bruno Mateus' }).getByRole('button', { name: 'A' }).click();
    await page.getByRole('group', { name: 'Presença de Carla Domingos' }).getByRole('button', { name: 'F' }).click();
    await expect(page.getByText('3 alunos · 1 faltas · 1 atrasos')).toBeVisible();
    await page.getByRole('button', { name: 'Registar aula' }).click();
    await expect(aviso(page, 'Aula registada')).toContainText('1 falta, 1 atraso.');

    const [registo] = chamadas(loja, 'escola_registar_aula');
    expect(registo.args).toMatchObject({ p_turma: IDS.turma7A, p_disciplina: IDS.mat, p_data: diaEmAngola(), p_tempo: 1, p_sumario: 'Equações do 1.º grau: exercícios' });
    expect(registo.args.p_presencas).toEqual(expect.arrayContaining([
      { matricula_id: IDS.mAna, estado: 'presente' },
      { matricula_id: IDS.mBruno, estado: 'atraso' },
      { matricula_id: IDS.mCarla, estado: 'falta' },
    ]));

    // O formulário fica pronto para o tempo seguinte, e a aula aparece em baixo.
    await expect(page.getByLabel('Sumário')).toHaveValue('');
    await expect(page.getByLabel('Tempo', { exact: true })).toHaveValue('2');
    const ultima = page.getByRole('row', { name: /Equações do 1\.º grau/ });
    await expect(ultima.getByRole('cell')).toHaveText([diaEmAngola(), '1.º', 'Equações do 1.º grau: exercícios', '1']);
  });

  test('como directora de turma, justifica a falta de uma aluna', async ({ page, loja }) => {
    await page.getByRole('tab', { name: 'Faltas da turma' }).click();
    const falta = page.getByRole('row', { name: /Carla Domingos/ });
    await expect(falta).toContainText('Língua Portuguesa');
    await expect(falta).toContainText(`${diaEmAngola(-1)} · 3.º`);
    await falta.getByRole('button', { name: 'Justificar' }).click();

    const dialogo = page.getByRole('dialog', { name: 'Justificar a falta de Carla Domingos' });
    const confirmar = dialogo.getByRole('button', { name: 'Justificar' });
    await expect(confirmar).toBeDisabled();
    await dialogo.getByLabel('Justificação').fill('Consulta médica, com atestado');
    await confirmar.click();
    await expect(aviso(page, 'Falta justificada')).toBeVisible();
    await expect(dialogo).toHaveCount(0);

    expect(chamadas(loja, 'escola_justificar_falta').map((c) => c.args)).toEqual([
      { p_aula: IDS.aulaDeOntem, p_matricula: IDS.mCarla, p_justificacao: 'Consulta médica, com atestado' },
    ]);
    await expect(falta).toContainText('Falta justificada');
    await expect(falta).toContainText('Consulta médica, com atestado');
    await expect(falta.getByRole('button', { name: 'Justificar' })).toHaveCount(0);
  });

  test('como directora de turma, aceita o pedido de justificação de uma encarregada', async ({ page, loja }) => {
    await page.getByRole('tab', { name: 'Faltas da turma' }).click();
    const pedido = page.getByRole('region', { name: 'Pedidos de justificação' }).getByRole('listitem', { name: 'Pedido de Ana Kiala' });
    await expect(pedido).toContainText(`${diaEmAngola(-6)} · 2.º tempo · Língua Portuguesa`);
    await expect(pedido).toContainText('«Esteve com febre e foi ao centro de saúde.»');
    const falta = page.getByRole('row', { name: new RegExp(`^Ana Kiala ${diaEmAngola(-6)} · 2\\.º`) });
    await expect(falta).toContainText('Pedido do encarregado');

    await pedido.getByRole('button', { name: 'Aceitar' }).click();
    await expect(aviso(page, 'Falta justificada')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Pedidos de justificação' })).toHaveCount(0);
    await expect(falta).toContainText('Falta justificada');
    await expect(falta).toContainText('Esteve com febre e foi ao centro de saúde.');
    await expect(falta).not.toContainText('Pedido do encarregado');
    expect(chamadas(loja, 'escola_responder_justificacao').map((c) => c.args)).toEqual([
      { p_aula: IDS.aulaDaSemana, p_matricula: IDS.mAna, p_aceitar: true, p_resposta: '' },
    ]);
  });
});
