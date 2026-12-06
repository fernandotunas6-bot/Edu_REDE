// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import { arredondar, disciplinaNoFimDoAno, mediaTrimestral, regrasDaClasse, regrasDoJson, resultadoDoAno, resumoDasRegras } from './motorDeAvaliacao';

// Os mesmos casos de scripts/pglite/motor-de-avaliacao.mjs: as contas do navegador têm de dar o mesmo que as da base.
const CLASSE7 = { nota_maxima: 20, nota_minima: 10, peso_mac: 1, peso_npp: 1, peso_npt: 1, max_negativas: 2 };
const tres = (mac, npp = mac, npt = npp) => [0, 1, 2].map(() => ({ mac, npp, npt }));

describe('regrasDaClasse', () => {
  it('por omissão, as contas de sempre: MT com duas casas, MFD às unidades, o exame da escola, recurso até 2', () => {
    const r = regrasDaClasse(CLASSE7, 0.4);
    expect(r).toMatchObject({ casasMT: 2, mfdInteira: true, pesoExame: 0.4, pesoExameDaEscola: true, recursoMax: 2, recursoModo: 'exame', nuclearReprova: true, faltasLimite: 0 });
  });

  it('o peso do exame da classe ganha ao da escola', () => {
    expect(regrasDaClasse({ ...CLASSE7, peso_exame: 0 }, 0.4)).toMatchObject({ pesoExame: 0, pesoExameDaEscola: false });
  });
});

describe('regrasDoJson', () => {
  it('lê as regras como a base as devolve (private.escola_regras_json)', () => {
    const j = { escala: 20, positiva: 10, pesos: { mac: 1, npp: 1, npt: 2 }, casas_mt: 1, mfd_inteira: false, peso_exame: 0.5, peso_exame_da_escola: false,
      max_negativas: 1, nuclear_reprova: false, faltas_limite: 6, recurso_max: 0, recurso_modo: 'cf' };
    expect(regrasDoJson(j)).toMatchObject({ escala: 20, pesos: { mac: 1, npp: 1, npt: 2 }, casasMT: 1, mfdInteira: false, pesoExame: 0.5, maxNegativas: 1, nuclearReprova: false, faltasLimite: 6, recursoMax: 0, recursoModo: 'cf' });
  });
});

describe('arredondar', () => {
  it('como o Postgres: metade para cima, sem erros da vírgula flutuante', () => {
    expect(arredondar(12.665, 2)).toBe(12.67);
    expect(arredondar(14.5, 0)).toBe(15);
    expect(arredondar(1.005, 2)).toBe(1.01);
    expect(arredondar(null)).toBeNull();
  });
});

describe('as contas', () => {
  const r = regrasDaClasse(CLASSE7, 0.4);

  it('MT, MFD e CF da Ana', () => {
    expect(mediaTrimestral({ mac: 12, npp: 13, npt: 13 }, r)).toBe(12.67);
    const lp = disciplinaNoFimDoAno({ trimestres: tres(12, 13, 13) }, r);
    expect(lp.mfd).toBe(13);
    const mat = disciplinaNoFimDoAno({ trimestres: tres(14), comExame: true, exame: 16 }, r);
    expect(mat.cf).toBe(15);
  });

  it('as casas e a MFD com uma casa; o exame com peso 0', () => {
    const r1 = regrasDaClasse({ ...CLASSE7, casas_mt: 1, mfd_inteira: false, peso_exame: 0 }, 0.4);
    expect(mediaTrimestral({ mac: 12, npp: 13, npt: 13 }, r1)).toBe(12.7);
    expect(disciplinaNoFimDoAno({ trimestres: tres(12, 13, 13) }, r1).mfd).toBe(12.7);
    expect(disciplinaNoFimDoAno({ trimestres: tres(14), comExame: true, exame: 16 }, r1).cf).toBe(14);
    expect(mediaTrimestral({ mac: 12, npp: 13, npt: 13 }, regrasDaClasse({ ...CLASSE7, casas_mt: 0 }))).toBe(13);
  });

  it('sem uma componente com peso, não há MT; com peso 0, não faz falta', () => {
    expect(mediaTrimestral({ mac: 12, npp: 13 }, r)).toBeNull();
    expect(mediaTrimestral({ mac: 12, npp: 13 }, regrasDaClasse({ ...CLASSE7, peso_npt: 0 }))).toBe(12.5);
  });

  it('com exame, sem a nota do exame, ainda não há CF', () => {
    expect(disciplinaNoFimDoAno({ trimestres: tres(14), comExame: true }, r).cf).toBeNull();
  });
});

describe('o resultado do ano', () => {
  const r = regrasDaClasse(CLASSE7, 0.4);
  const disc = (id, nuclear, dados) => ({ id, nuclear, ...disciplinaNoFimDoAno(dados, r) });

  it('o Beto: negativa só numa nuclear não transita, mas pode ir a recurso', () => {
    const ds = [disc('LP', true, { trimestres: tres(8) }), disc('MAT', true, { trimestres: tres(12), comExame: true, exame: 12 }), disc('HIST', false, { trimestres: tres(12) })];
    expect(resultadoDoAno(ds, r)).toEqual({ situacao: 'nao_transita', motivo: 'nuclear', negativas: 1, recurso: ['LP'] });
    expect(resultadoDoAno(ds, { ...r, nuclearReprova: false }).situacao).toBe('transita');
  });

  it('o recurso na LP (sem exame) é a CF, e fica a melhor', () => {
    const lp = disciplinaNoFimDoAno({ trimestres: tres(8), recurso: 12 }, r);
    expect([lp.cfAntes, lp.cf, lp.aprovado]).toEqual([8, 12, true]);
    expect(disciplinaNoFimDoAno({ trimestres: tres(8), recurso: 5 }, r).cf).toBe(8);
  });

  it('o recurso de MAT no lugar do exame, ou como CF', () => {
    const d = { trimestres: tres(9), comExame: true, exame: 8, recurso: 12 };
    expect(disciplinaNoFimDoAno({ ...d, recurso: null }, r).cf).toBe(9);
    expect(disciplinaNoFimDoAno(d, r).cf).toBe(10);
    expect(disciplinaNoFimDoAno(d, { ...r, recursoModo: 'cf' }).cf).toBe(12);
  });

  it('a Carla: três negativas, sem recurso; com faltas a mais, o motivo são as faltas', () => {
    const ds = [
      disc('LP', true, { trimestres: tres(12) }),
      disc('MAT', true, { trimestres: tres(9), comExame: true, exame: 8 }),
      disc('HIST', false, { trimestres: tres(9), faltas: 3 }),
      disc('EF', false, { trimestres: tres(9) }),
    ];
    expect(resultadoDoAno(ds, r)).toMatchObject({ situacao: 'nao_transita', motivo: 'nuclear', negativas: 3, recurso: null });
    const comLimite = { ...r, faltasLimite: 3 };
    const ds3 = ds.map((d) => (d.id === 'HIST' ? { ...d, ...disciplinaNoFimDoAno({ trimestres: tres(9), faltas: 3 }, comLimite) } : d));
    expect(resultadoDoAno(ds3, comLimite).motivo).toBe('faltas');
  });

  it('sem recurso na classe, nada a oferecer; notas por lançar, incompleto', () => {
    const ds = [disc('LP', true, { trimestres: tres(8) })];
    expect(resultadoDoAno(ds, { ...r, recursoMax: 0 }).recurso).toBeNull();
    expect(resultadoDoAno([disc('LP', true, { trimestres: [{ mac: 8, npp: 8, npt: 8 }] })], r).situacao).toBe('incompleto');
    expect(resultadoDoAno([], r).situacao).toBe('sem_disciplinas');
  });

  it('as regras numa frase', () => {
    expect(resumoDasRegras(r)).toBe('MT com 2 casas · MFD às unidades · exame 40% · até 2 negativas, nenhuma nuclear · recurso até 2 disciplinas');
    expect(resumoDasRegras({ ...r, casasMT: 0, faltasLimite: 5, recursoMax: 0 })).toContain('reprova com 5 faltas injustificadas numa disciplina · sem recurso');
  });
});
