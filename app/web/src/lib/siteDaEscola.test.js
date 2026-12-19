// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabaseClient', () => ({ supabase: {} }));
vi.mock('@/lib/mediaUpload', () => ({ uploadPublicImage: vi.fn() }));

const {
  blocosDoTexto, calendarioIcs, dataDaNoticia, doCampoDeData, estadoDaNoticia, eventosDoDia, grelhaDoMes, limitesDoMes,
  outroMes, paraOCampoDeData, proximosEventos, quandoEEvento, slugDoTitulo,
} = await import('@/lib/siteDaEscola');

describe('o endereço de uma notícia', () => {
  it('sem acentos, em minúsculas e com hífenes', () => {
    expect(slugDoTitulo('Dia Aberto 2027: venha conhecer a escola!')).toBe('dia-aberto-2027-venha-conhecer-a-escola');
    expect(slugDoTitulo('  Medalha de ouro nas Olimpíadas de Matemática  ')).toBe('medalha-de-ouro-nas-olimpiadas-de-matematica');
  });

  it('até 80 letras, sem cortar uma palavra a meio', () => {
    const s = slugDoTitulo('palavra '.repeat(20));
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith('palavra')).toBe(true);
  });
});

describe('as datas', () => {
  it('a data de publicação no dia de Angola (UTC+1)', () => {
    expect(dataDaNoticia('2027-03-14T23:30:00Z')).toBe('15 de Março de 2027');
    expect(dataDaNoticia(null)).toBe('');
  });

  it('quando é um evento: um dia, com hora, vários dias, dois meses, dois anos', () => {
    expect(quandoEEvento({ inicio: '2027-02-10', hora: '15:30' })).toBe('10 de Fevereiro de 2027, às 15:30');
    expect(quandoEEvento({ inicio: '2027-02-08', fim: '2027-02-09' })).toBe('8 a 9 de Fevereiro de 2027');
    expect(quandoEEvento({ inicio: '2027-02-28', fim: '2027-03-03' })).toBe('28 de Fevereiro a 3 de Março de 2027');
    expect(quandoEEvento({ inicio: '2026-12-30', fim: '2027-01-02' })).toBe('30 de Dezembro de 2026 a 2 de Janeiro de 2027');
  });
});

describe('a grelha do mês', () => {
  it('de segunda a domingo, com os dias dos meses vizinhos a completar as semanas', () => {
    const g = grelhaDoMes(2027, 1); // Fevereiro de 2027: começa numa segunda e acaba num domingo
    expect(g).toHaveLength(4);
    expect(g[0][0]).toEqual({ dia: '2027-02-01', doMes: true });
    expect(g[3][6]).toEqual({ dia: '2027-02-28', doMes: true });
    const m = grelhaDoMes(2027, 2); // Março de 2027: começa numa segunda, acaba numa quarta
    expect(m[4].map((d) => d.dia)).toEqual(['2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01', '2027-04-02', '2027-04-03', '2027-04-04']);
    expect(m[4][3].doMes).toBe(false);
    const d = grelhaDoMes(2026, 11); // Dezembro de 2026: começa numa terça
    expect(d[0][0]).toEqual({ dia: '2026-11-30', doMes: false });
  });

  it('os limites e os meses vizinhos', () => {
    expect(limitesDoMes(2028, 1)).toEqual({ de: '2028-02-01', ate: '2028-02-29' });
    expect(outroMes({ ano: 2026, mes: 11 }, 1)).toEqual({ ano: 2027, mes: 0 });
    expect(outroMes({ ano: 2027, mes: 0 }, -1)).toEqual({ ano: 2026, mes: 11 });
  });
});

describe('os eventos', () => {
  const EV = [
    { id: 'a', titulo: 'Férias', tipo: 'ferias', inicio: '2027-02-08', fim: '2027-02-09', hora: '' },
    { id: 'b', titulo: 'Reunião', tipo: 'reuniao', inicio: '2027-02-10', fim: null, hora: '15:30', local: 'Salão' },
    { id: 'c', titulo: 'Feriado', tipo: 'feriado', inicio: '2027-02-04', fim: null, hora: '' },
  ];

  it('os de vários dias aparecem em todos', () => {
    expect(eventosDoDia(EV, '2027-02-09').map((e) => e.id)).toEqual(['a']);
    expect(eventosDoDia(EV, '2027-02-05')).toEqual([]);
  });

  it('os próximos: os que ainda não acabaram, por data', () => {
    expect(proximosEventos(EV, '2027-02-09').map((e) => e.id)).toEqual(['a', 'b']);
    expect(proximosEventos(EV, '2027-02-01', 2).map((e) => e.id)).toEqual(['c', 'a']);
  });

  it('o ficheiro .ics: dias inteiros, o fim no dia a seguir, e os textos escapados', () => {
    const ics = calendarioIcs(EV, 'Colégio, Huambo', new Date('2027-01-01T10:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('X-WR-CALNAME:Calendário — Colégio\\, Huambo');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270208\r\nDTEND;VALUE=DATE:20270210');
    expect(ics).toContain('DESCRIPTION:Às 15:30.');
    expect(ics).toContain('LOCATION:Salão');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });
});

describe('o texto de uma notícia', () => {
  it('parágrafos, subtítulos e listas, sem HTML', () => {
    const blocos = blocosDoTexto('Primeiro parágrafo\ncom duas linhas.\n\n## O programa\n\n- 9h: abertura\n- 10h: visita\n\n<b>não</b> é HTML');
    expect(blocos).toEqual([
      { tipo: 'paragrafo', linhas: ['Primeiro parágrafo', 'com duas linhas.'] },
      { tipo: 'subtitulo', texto: 'O programa' },
      { tipo: 'lista', itens: ['9h: abertura', '10h: visita'] },
      { tipo: 'paragrafo', linhas: ['<b>não</b> é HTML'] },
    ]);
    expect(blocosDoTexto('')).toEqual([]);
  });
});

describe('o painel das notícias', () => {
  const AGORA = new Date('2027-03-14T10:00:00Z');

  it('rascunho, agendada ou publicada', () => {
    expect(estadoDaNoticia({ publicada: false, publicada_em: '2027-01-01T00:00:00Z' }, AGORA)).toBe('rascunho');
    expect(estadoDaNoticia({ publicada: true, publicada_em: '2027-03-20T08:00:00Z' }, AGORA)).toBe('agendada');
    expect(estadoDaNoticia({ publicada: true, publicada_em: '2027-03-14T09:00:00Z' }, AGORA)).toBe('publicada');
    expect(estadoDaNoticia({ publicada: true, publicada_em: null }, AGORA)).toBe('publicada');
  });

  it('a data de publicação no campo do painel, na hora de Angola, e de volta', () => {
    expect(paraOCampoDeData('2027-03-14T08:30:00Z')).toBe('2027-03-14T09:30');
    expect(paraOCampoDeData('2027-03-14T23:30:00Z')).toBe('2027-03-15T00:30');
    expect(doCampoDeData('2027-03-14T09:30')).toBe('2027-03-14T08:30:00.000Z');
    expect(doCampoDeData(paraOCampoDeData('2026-12-31T23:59:00Z'))).toBe('2026-12-31T23:59:00.000Z');
    expect(paraOCampoDeData(null)).toBe('');
    expect(doCampoDeData('')).toBeNull();
    expect(doCampoDeData('14/03/2027')).toBeNull();
  });
});
