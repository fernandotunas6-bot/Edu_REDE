// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import {
  caminhoDoFicheiro, disciplinasDasPublicacoes, doCampoDeData, estadoDaEntrega, filtrarPublicacoes, ligacaoValida,
  nomeSeguro, notaDoTrabalho, paraCampoDeData, prazoDoTrabalho, problemaDoFicheiro, resumoDasContas, tamanhoLegivel,
  textoDosPendentes, tipoDoFicheiro,
} from './salaDeAula';

const TURMA = '00000000-0000-4000-8000-000000000051';
const ALUNO = '00000000-0000-4000-8000-000000000071';

describe('os ficheiros da sala', () => {
  it('o tipo vem do navegador ou, sem ele, da extensão', () => {
    expect(tipoDoFicheiro({ name: 'a.PDF', type: '' })).toBe('application/pdf');
    expect(tipoDoFicheiro({ name: 'foto.jpg', type: 'image/jpeg' })).toBe('image/jpeg');
    expect(tipoDoFicheiro({ name: 'sem-extensao', type: '' })).toBe('');
  });

  it('recusa os tipos que o bucket não aceita, os grandes e os vazios', () => {
    expect(problemaDoFicheiro({ name: 'ficha.pdf', type: 'application/pdf', size: 1000 })).toBe('');
    expect(problemaDoFicheiro({ name: 'resposta.docx', type: '', size: 1000 })).toBe('');
    expect(problemaDoFicheiro({ name: 'virus.exe', type: 'application/x-msdownload', size: 10 })).toMatch(/não é de um tipo aceite/);
    expect(problemaDoFicheiro({ name: 'filme.mp4', type: 'video/mp4', size: 26 * 1024 * 1024 })).toMatch(/mais de 25 MB/);
    expect(problemaDoFicheiro({ name: 'vazio.pdf', type: 'application/pdf', size: 0 })).toMatch(/vazio/);
  });

  it('o nome no Storage fica sem acentos, espaços nem barras', () => {
    expect(nomeSeguro('Ficha de Exercícios nº 3.PDF')).toBe('ficha-de-exercicios-n-3.pdf');
    expect(nomeSeguro('../../etc/passwd')).toBe('passwd');
    expect(nomeSeguro('.bashrc')).toBe('bashrc');
    expect(nomeSeguro('')).toBe('ficheiro');
  });

  it('o caminho é a pasta do professor ou a do aluno na turma', () => {
    const p = caminhoDoFicheiro({ turmaId: TURMA, nome: 'Ficha 1.pdf', agora: 0, acaso: 0 });
    expect(p).toBe(`${TURMA}/professor/0000-ficha-1.pdf`);
    const a = caminhoDoFicheiro({ turmaId: TURMA, alunoId: ALUNO, nome: 'Resposta.jpg', agora: 36, acaso: 0.5 });
    expect(a).toMatch(new RegExp(`^${TURMA}/alunos/${ALUNO}/10[0-9a-z]{3}-resposta\\.jpg$`));
  });

  it('o tamanho dito para pessoas', () => {
    expect(tamanhoLegivel(120)).toBe('120 B');
    expect(tamanhoLegivel(830 * 1024)).toBe('830 KB');
    expect(tamanhoLegivel(2.45 * 1024 * 1024)).toBe('2,5 MB');
  });

  it('a ligação: http(s), e sem esquema ganha https', () => {
    expect(ligacaoValida('https://www.youtube.com/watch?v=x')).toBe('https://www.youtube.com/watch?v=x');
    expect(ligacaoValida('exemplo.ao/ficha')).toBe('https://exemplo.ao/ficha');
    expect(ligacaoValida('javascript:alert(1)')).toBe('');
    expect(ligacaoValida('não é uma ligação')).toBe('');
  });
});

describe('os prazos e as entregas', () => {
  const agora = new Date('2026-12-19T10:00:00Z'); // 11:00 em Luanda, um sábado

  it('o prazo dito para pessoas', () => {
    expect(prazoDoTrabalho(null, agora)).toEqual({ texto: 'Sem prazo', tom: 'muted', passou: false });
    expect(prazoDoTrabalho('2026-12-19T17:00:00Z', agora)).toEqual({ texto: 'Entregar até hoje às 18:00', tom: 'amber', passou: false });
    expect(prazoDoTrabalho('2026-12-20T07:00:00Z', agora).texto).toBe('Entregar até amanhã às 08:00');
    const longe = prazoDoTrabalho('2026-12-23T17:00:00Z', agora);
    expect(longe.texto).toMatch(/^Entregar até .*23\/12 às 18:00 · faltam 4 dias$/);
    expect(longe.tom).toBe('blue');
    expect(prazoDoTrabalho('2026-12-18T17:00:00Z', agora)).toEqual({ texto: 'Passou do prazo (ontem às 18:00)', tom: 'red', passou: true });
  });

  it('o estado de cada entrega', () => {
    const futuro = '2026-12-23T17:00:00Z';
    const passado = '2026-12-18T17:00:00Z';
    expect(estadoDaEntrega(null, futuro, agora).chave).toBe('por_entregar');
    expect(estadoDaEntrega(null, passado, agora).label).toBe('Atrasado');
    expect(estadoDaEntrega({ estado: 'rascunho' }, futuro, agora).chave).toBe('rascunho');
    expect(estadoDaEntrega({ estado: 'rascunho' }, passado, agora)).toMatchObject({ chave: 'atrasado', detalhe: 'Tem um rascunho por entregar.' });
    expect(estadoDaEntrega({ estado: 'refazer', refazer: true }, passado, agora).chave).toBe('refazer');
    const entregue = estadoDaEntrega({ estado: 'entregue', entregue_em: '2026-12-17T09:30:00Z', atrasada: false }, futuro, agora);
    expect(entregue).toMatchObject({ chave: 'entregue', tone: 'blue', detalhe: 'Entregue a 17/12/2026, 10:30' });
    expect(estadoDaEntrega({ estado: 'entregue', entregue_em: '2026-12-19T09:00:00Z', atrasada: true }, passado, agora).label).toBe('Entregue com atraso');
    expect(estadoDaEntrega({ estado: 'corrigido', corrigido_em: '2026-12-19T09:00:00Z', nota: 15 }, passado, agora).tone).toBe('green');
  });

  it('a nota com vírgula e os pontos', () => {
    expect(notaDoTrabalho(17.3, 20)).toBe('17,3 / 20');
    expect(notaDoTrabalho('12', 20)).toBe('12 / 20');
    expect(notaDoTrabalho(null, 20)).toBe('');
    expect(notaDoTrabalho(8, null)).toBe('8');
  });

  it('as contas do professor numa linha', () => {
    expect(resumoDasContas({ entregues: 12, por_corrigir: 4, corrigidas: 8, atrasadas: 1 }, 30)).toBe('12 de 30 entregaram · 4 por corrigir · 1 com atraso');
    expect(resumoDasContas({ entregues: 1, por_corrigir: 0, corrigidas: 1, atrasadas: 0 }, 30)).toBe('1 de 30 entregou');
    expect(resumoDasContas(null, 30)).toBe('');
  });

  it('os pendentes do resumo', () => {
    expect(textoDosPendentes([])).toBe('');
    expect(textoDosPendentes([{ atrasado: false }])).toBe('1 trabalho por entregar.');
    expect(textoDosPendentes([{ atrasado: true }, { atrasado: false, refazer: true }, { atrasado: true }]))
      .toBe('3 trabalhos por entregar (2 atrasados, 1 a refazer).');
  });
});

describe('a lista da sala', () => {
  const pubs = [
    { id: '1', tipo: 'trabalho', disciplina_id: 'mat', disciplina: 'Matemática', arquivada: false },
    { id: '2', tipo: 'material', disciplina_id: 'lp', disciplina: 'Língua Portuguesa', arquivada: false },
    { id: '3', tipo: 'trabalho', disciplina_id: 'mat', disciplina: 'Matemática', arquivada: true },
    { id: '4', tipo: 'aviso', disciplina_id: 'mat', disciplina: 'Matemática', arquivada: false },
  ];

  it('filtra pela disciplina, pelo tipo e pelo arquivo', () => {
    expect(filtrarPublicacoes(pubs).map((p) => p.id)).toEqual(['1', '2', '4']);
    expect(filtrarPublicacoes(pubs, { disciplinaId: 'mat' }).map((p) => p.id)).toEqual(['1', '4']);
    expect(filtrarPublicacoes(pubs, { tipo: 'trabalho' }).map((p) => p.id)).toEqual(['1']);
    expect(filtrarPublicacoes(pubs, { arquivo: true }).map((p) => p.id)).toEqual(['3']);
  });

  it('as disciplinas que aparecem, pelo nome, sem contar as arquivadas', () => {
    expect(disciplinasDasPublicacoes(pubs)).toEqual([
      { id: 'lp', nome: 'Língua Portuguesa', quantas: 1 },
      { id: 'mat', nome: 'Matemática', quantas: 2 },
    ]);
  });

  it('o campo de data e hora vai e volta', () => {
    const iso = '2026-12-23T17:00:00.000Z';
    expect(doCampoDeData(paraCampoDeData(iso))).toBe(iso);
    expect(doCampoDeData('')).toBe(null);
    expect(paraCampoDeData(null)).toBe('');
  });
});
