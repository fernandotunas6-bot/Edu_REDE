// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * O motor de avaliação no navegador: as mesmas contas que a base de dados faz (migração 20261211090000,
 * private.escola_notas_da_matricula e private.escola_resultado; docs/GESTAO-ESCOLAR.md §18), para o simulador das
 * regras de avaliação e para mostrar as médias antes de gravar. A base volta sempre a fazer as contas.
 */

/** As regras de uma classe (as colunas de `classes`, com o peso do exame da escola quando a classe não tem o seu). */
export function regrasDaClasse(classe = {}, pesoExameDaEscola = 0.4) {
  const n = (v, omissao) => (v === null || v === undefined || v === '' ? omissao : Number(v));
  return {
    escala: n(classe.nota_maxima, 20),
    positiva: n(classe.nota_minima, n(classe.nota_maxima, 20) / 2),
    pesos: { mac: n(classe.peso_mac, 1), npp: n(classe.peso_npp, 1), npt: n(classe.peso_npt, 1) },
    casasMT: n(classe.casas_mt, 2),
    mfdInteira: classe.mfd_inteira !== false,
    pesoExame: n(classe.peso_exame, n(pesoExameDaEscola, 0.4)),
    pesoExameDaEscola: classe.peso_exame === null || classe.peso_exame === undefined || classe.peso_exame === '',
    maxNegativas: n(classe.max_negativas, 2),
    nuclearReprova: classe.nuclear_reprova !== false,
    faltasLimite: n(classe.faltas_limite, 0),
    recursoMax: n(classe.recurso_max, 2),
    recursoModo: classe.recurso_modo === 'cf' ? 'cf' : 'exame',
  };
}

/** As regras como a base as devolve (`private.escola_regras_json`, na pauta, no boletim e para o KanGest). */
export function regrasDoJson(j = {}) {
  return regrasDaClasse({
    nota_maxima: j.escala, nota_minima: j.positiva, peso_mac: j.pesos?.mac, peso_npp: j.pesos?.npp, peso_npt: j.pesos?.npt,
    casas_mt: j.casas_mt, mfd_inteira: j.mfd_inteira, peso_exame: j.peso_exame, max_negativas: j.max_negativas,
    nuclear_reprova: j.nuclear_reprova, faltas_limite: j.faltas_limite, recurso_max: j.recurso_max, recurso_modo: j.recurso_modo,
  });
}

/** Arredondar como o Postgres (`round(numeric, casas)`: metade para longe do zero), sem os erros da vírgula flutuante. */
export function arredondar(valor, casas = 0) {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) return null;
  const v = Number(valor);
  const r = Math.round(Number(`${Math.abs(v)}e${casas}`));
  return Math.sign(v) * Number(`${r}e-${casas}`);
}

const vazio = (v) => v === null || v === undefined || v === '';

/** A média do trimestre: MAC, NPP e NPT com os pesos e as casas da classe; null enquanto faltar uma com peso. */
export function mediaTrimestral({ mac, npp, npt } = {}, regras = regrasDaClasse()) {
  const comp = [[mac, regras.pesos.mac], [npp, regras.pesos.npp], [npt, regras.pesos.npt]];
  if (comp.some(([v, p]) => p > 0 && vazio(v))) return null;
  const soma = comp.reduce((s, [, p]) => s + p, 0);
  if (!(soma > 0)) return null;
  const total = comp.reduce((s, [v, p]) => s + (p > 0 ? Number(v) * p : 0), 0);
  return arredondar(total / soma, regras.casasMT);
}

/**
 * Uma disciplina no fim do ano: `{ trimestres: [{mac,npp,npt}×3], comExame, exame, recurso, faltas }` →
 * `{ mt: [3], mfd, cfAntes, cf, aprovado, faltasAMais }`. A CF usa a MFD exacta; com recurso fica a melhor das duas.
 */
export function disciplinaNoFimDoAno({ trimestres = [], comExame = false, exame = null, recurso = null, faltas = 0 } = {}, regras = regrasDaClasse()) {
  const mt = [0, 1, 2].map((i) => mediaTrimestral(trimestres[i] || {}, regras));
  const exacta = mt.every((m) => m !== null) ? (mt[0] + mt[1] + mt[2]) / 3 : null;
  const p = regras.pesoExame;
  let cfAntes = null;
  if (exacta !== null) {
    if (!comExame) cfAntes = arredondar(exacta, 0);
    else if (!vazio(exame)) cfAntes = arredondar(exacta * (1 - p) + Number(exame) * p, 0);
  }
  let cfRecurso = null;
  if (!vazio(recurso) && exacta !== null) {
    cfRecurso = !comExame || regras.recursoModo === 'cf' ? arredondar(Number(recurso), 0) : arredondar(exacta * (1 - p) + Number(recurso) * p, 0);
  }
  const cf = cfRecurso === null ? cfAntes : cfAntes === null ? cfRecurso : Math.max(cfAntes, cfRecurso);
  return {
    mt,
    mfd: exacta === null ? null : arredondar(exacta, regras.mfdInteira ? 0 : 1),
    cfAntes,
    cf,
    aprovado: cf === null ? null : cf >= regras.positiva,
    faltasAMais: regras.faltasLimite > 0 && Number(faltas || 0) >= regras.faltasLimite,
  };
}

/**
 * O resultado do ano a partir das disciplinas (`[{ id, nuclear, ...disciplinaNoFimDoAno }]`): a situação, o motivo e,
 * se o aluno pode ir a recurso, as disciplinas (como private.escola_resultado).
 */
export function resultadoDoAno(disciplinas = [], regras = regrasDaClasse()) {
  const total = disciplinas.length;
  const negativas = disciplinas.filter((d) => d.aprovado === false);
  const porFaltas = disciplinas.some((d) => d.faltasAMais);
  const nucleares = negativas.some((d) => d.nuclear);
  const negativasAntes = disciplinas.filter((d) => d.cfAntes !== null && d.cfAntes < regras.positiva);
  let situacao = 'transita';
  let motivo = null;
  if (!total) situacao = 'sem_disciplinas';
  else if (disciplinas.some((d) => d.cf === null)) situacao = 'incompleto';
  else if (porFaltas) [situacao, motivo] = ['nao_transita', 'faltas'];
  else if (regras.nuclearReprova && nucleares) [situacao, motivo] = ['nao_transita', 'nuclear'];
  else if (negativas.length > regras.maxNegativas) [situacao, motivo] = ['nao_transita', 'negativas'];
  const podeRecurso = regras.recursoMax > 0 && total > 0 && disciplinas.every((d) => d.cfAntes !== null) && !porFaltas
    && negativasAntes.length >= 1 && negativasAntes.length <= regras.recursoMax;
  return { situacao, motivo, negativas: negativas.length, recurso: podeRecurso ? negativasAntes.map((d) => d.id) : null };
}

/** O porquê de não transitar, por extenso. */
export const MOTIVOS = {
  faltas: 'faltas a mais',
  nuclear: 'negativa numa disciplina nuclear',
  negativas: 'negativas a mais',
};

/** As regras de uma classe numa frase curta, para a tabela e para o boletim. */
export function resumoDasRegras(r) {
  const partes = [
    `MT com ${r.casasMT === 0 ? 'arredondamento às unidades' : `${r.casasMT} casa${r.casasMT > 1 ? 's' : ''}`}`,
    `MFD ${r.mfdInteira ? 'às unidades' : 'com uma casa'}`,
    `exame ${Math.round(r.pesoExame * 100)}%`,
    `até ${r.maxNegativas} negativa${r.maxNegativas === 1 ? '' : 's'}${r.nuclearReprova ? ', nenhuma nuclear' : ''}`,
  ];
  if (r.faltasLimite > 0) partes.push(`reprova com ${r.faltasLimite} faltas injustificadas numa disciplina`);
  partes.push(r.recursoMax > 0 ? `recurso até ${r.recursoMax} disciplina${r.recursoMax === 1 ? '' : 's'}` : 'sem recurso');
  return partes.join(' · ');
}
