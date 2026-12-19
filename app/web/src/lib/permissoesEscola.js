// REDE — as permissões dentro de uma escola (migração escolas_multi_tenant).
//
// A mesma lista fechada de private.chaves_permissoes_escola(): o teste permissoesEscola.test.js
// falha se as duas divergirem. Quem decide o acesso é sempre a base de dados
// (private.pode_na_escola); aqui é só para o site mostrar, esconder e dar nomes.
//
// A direcção tem todas as permissões da sua escola. Encarregados e alunos não têm nenhuma: o que
// vêem decide-se pela ligação aos alunos.

export const PERMISSOES_ESCOLA = {
  gerir_escola: { label: 'Dados da escola', description: 'Nome, contactos e logótipo da escola' },
  gerir_membros: { label: 'Membros', description: 'Quem pertence à escola e com que papel (sem tocar na direcção nem dar o que não tem)' },
  gerir_alunos: { label: 'Alunos e encarregados', description: 'As fichas dos alunos e dos encarregados de educação' },
  gerir_turmas: { label: 'Turmas e matrículas', description: 'Anos lectivos, turmas, disciplinas e matrículas' },
  lancar_notas: { label: 'Lançar notas', description: 'Lançar e corrigir as notas das suas turmas' },
  ver_pautas: { label: 'Ver pautas', description: 'Ver as pautas de todas as turmas' },
  gerir_assiduidade: { label: 'Assiduidade', description: 'Marcar faltas e tratar as justificações' },
  gerir_propinas: { label: 'Propinas e facturas', description: 'A tabela de propinas e emolumentos, e as facturas' },
  confirmar_pagamentos: { label: 'Confirmar pagamentos', description: 'Confirmar, rejeitar e anular pagamentos' },
  ver_financas: { label: 'Finanças', description: 'Relatórios de caixa e dívidas' },
  enviar_comunicados: { label: 'Comunicados', description: 'Avisos e mensagens às famílias' },
};

export const CHAVES_PERMISSOES_ESCOLA = Object.keys(PERMISSOES_ESCOLA);

export const PAPEIS_ESCOLA = {
  direccao: { label: 'Direcção', gestao: true, todas: true },
  secretaria: { label: 'Secretaria', gestao: true },
  tesouraria: { label: 'Tesouraria', gestao: true },
  professor: { label: 'Professor', gestao: true },
  encarregado: { label: 'Encarregado de educação', gestao: false },
  aluno: { label: 'Aluno', gestao: false },
};

/**
 * As permissões que uma pertença dá, como a base de dados as conta: a direcção todas; os papéis de
 * família nenhuma; os outros só as que estão a `true` (booleano, não o texto "true").
 */
export function permissoesDoPapel(papel, permissoes = {}) {
  const p = PAPEIS_ESCOLA[papel];
  if (!p) return [];
  if (p.todas) return [...CHAVES_PERMISSOES_ESCOLA];
  if (!p.gestao) return [];
  return CHAVES_PERMISSOES_ESCOLA.filter((k) => permissoes?.[k] === true);
}

/** Para mostrar ou esconder no site; a resposta que vale é a da RLS. */
export function podeNaEscola(escola, chave) {
  return !!escola && Array.isArray(escola.permissoes) && escola.permissoes.includes(chave);
}
