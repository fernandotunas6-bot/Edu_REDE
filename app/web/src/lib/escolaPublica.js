// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * O site público da escola (migração 20261206120000_escola_pre_inscricoes, docs/GESTAO-ESCOLAR.md §9): a oferta
 * formativa, que qualquer visitante lê, e o formulário de pré-inscrição, que segue pela Edge Function
 * (POST /escola/pre-inscricao). As regras a sério estão na base de dados; aqui ficam as mesmas, para avisar antes de
 * enviar, e a forma de mostrar a oferta.
 */
import { APP_API_URL, supabase } from '@/lib/supabaseClient';
import { idade, telefoneAngolano } from '@/lib/escola';

export const CICLOS = {
  pre_escolar: { nome: 'Pré-escolar', resumo: 'Brincar, descobrir e crescer em segurança.' },
  primario: { nome: 'Ensino primário', resumo: 'Da Iniciação à 6.ª classe: ler, escrever, contar e conhecer o mundo.' },
  i_ciclo: { nome: 'I ciclo do secundário', resumo: 'Da 7.ª à 9.ª classe: as bases de todas as áreas do saber.' },
  ii_ciclo: { nome: 'II ciclo do secundário', resumo: 'Da 10.ª classe em diante, por cursos, a caminho da universidade e da profissão.' },
};
const ORDEM_DOS_CICLOS = ['pre_escolar', 'primario', 'i_ciclo', 'ii_ciclo'];

export const TIPOS_DE_PRE_INSCRICAO = { novo: 'Primeira vez na escola', transferencia: 'Transferência de outra escola' };

export const ESTADOS_DA_PRE_INSCRICAO = {
  pendente: { label: 'Por tratar', tom: 'amber' },
  contactada: { label: 'Contactada', tom: 'blue' },
  aceite: { label: 'Aceite', tom: 'green' },
  convertida: { label: 'Já é aluno', tom: 'green' },
  recusada: { label: 'Recusada', tom: 'red' },
  desistiu: { label: 'Desistiu', tom: 'gray' },
};

const SEM_MIGRACAO = 'A oferta formativa ainda não está na base de dados (migração 20261206120000_escola_pre_inscricoes por aplicar).';
const SEM_SERVIDOR = 'O servidor ainda não recebe pré-inscrições (Edge Function por publicar).';

/** A oferta da escola: { escola, pre_inscricoes: { abertas, texto, ano }, classes, cursos, campus, precos }. */
export async function ofertaPublica() {
  const { data, error } = await supabase.rpc('escola_oferta_publica');
  if (error) {
    if (error.code === 'PGRST202' || /could not find the function/i.test(error.message || '')) throw new Error(SEM_MIGRACAO);
    throw new Error(error.message || 'Não foi possível ler a oferta formativa.');
  }
  return {
    escola: data?.escola || '',
    pre_inscricoes: { abertas: false, texto: '', ano: null, ...(data?.pre_inscricoes || {}) },
    classes: data?.classes || [],
    cursos: data?.cursos || [],
    campus: data?.campus || [],
    precos: data?.precos || [],
  };
}

/**
 * Os cursos de uma classe do II ciclo: os que chegam a ela (um curso geral acaba na 12.ª; a 13.ª é dos técnicos e da
 * formação de professores) e, desses, os que têm plano nela; sem plano nenhum, todos os que chegam lá.
 */
export function cursosDaClasse(classe, cursos = []) {
  if (classe?.ciclo !== 'ii_ciclo') return [];
  const chegam = cursos.filter((c) => !c.classe_final || Number(classe.ordem) <= Number(c.classe_final));
  const comPlano = new Set((classe.plano || []).map((p) => p.curso_id).filter(Boolean));
  const deles = chegam.filter((c) => comPlano.has(c.id));
  return deles.length ? deles : chegam;
}

/** O formulário pede o curso: II ciclo e a escola tem cursos (a base de dados recusa sem ele). */
export const precisaDeCurso = (classe, cursos = []) => classe?.ciclo === 'ii_ciclo' && cursos.length > 0;

/**
 * A oferta arrumada para a página: um bloco por ciclo, pela ordem das classes. Cada classe traz as disciplinas comuns
 * (sem curso), as de cada curso e o preço do ano (se a escola os mostra). O bloco do II ciclo traz também os cursos.
 */
export function ofertaPorCiclo(oferta) {
  const cursos = oferta?.cursos || [];
  const precos = new Map((oferta?.precos || []).map((p) => [p.classe_id, p]));
  const porCiclo = new Map();
  for (const c of [...(oferta?.classes || [])].sort((a, b) => a.ordem - b.ordem)) {
    const plano = c.plano || [];
    const classe = {
      ...c,
      comuns: plano.filter((p) => !p.curso_id),
      porCurso: cursos
        .map((curso) => ({ curso, disciplinas: plano.filter((p) => p.curso_id === curso.id) }))
        .filter((x) => x.disciplinas.length),
      preco: precos.get(c.id) || null,
    };
    if (!porCiclo.has(c.ciclo)) porCiclo.set(c.ciclo, []);
    porCiclo.get(c.ciclo).push(classe);
  }
  return ORDEM_DOS_CICLOS.filter((k) => porCiclo.has(k))
    .map((k) => ({ ciclo: k, ...CICLOS[k], classes: porCiclo.get(k), cursos: k === 'ii_ciclo' ? cursos : [] }));
}

/** Carga semanal total de uma lista de disciplinas do plano. */
export const cargaSemanal = (disciplinas = []) => disciplinas.reduce((t, d) => t + (Number(d.carga_semanal) || 0), 0);

export const FORMULARIO_VAZIO = {
  aluno_nome: '', data_nascimento: '', sexo: '', classe_id: '', curso_id: '', tipo: 'novo', escola_anterior: '',
  escola_id: '', necessidades_especiais: '', encarregado_nome: '', parentesco: 'mae', encarregado_telefone: '',
  encarregado_email: '', observacoes: '', consentimento: false, website: '',
};

/**
 * O que falta ou está errado no formulário, pela ordem em que aparece (vazio: pode seguir). As mesmas regras da base
 * de dados, para o encarregado não esperar pela resposta do servidor.
 */
export function erroDaPreInscricao(form, { classes = [], cursos = [], hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const nome = String(form.aluno_nome || '').trim();
  if (nome.length < 3) return 'Indique o nome completo do aluno.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.data_nascimento || '')) return 'Indique a data de nascimento do aluno.';
  const anos = idade(form.data_nascimento, hoje);
  if (form.data_nascimento > hoje || anos === null || anos < 2 || anos >= 100) return 'Data de nascimento inválida.';
  const classe = classes.find((c) => c.id === form.classe_id);
  if (!classe) return 'Escolha a classe pretendida.';
  if (precisaDeCurso(classe, cursos) && !cursosDaClasse(classe, cursos).some((c) => c.id === form.curso_id)) return 'Escolha o curso pretendido.';
  if (form.tipo === 'transferencia' && String(form.escola_anterior || '').trim().length < 3) return 'Indique a escola e a classe anteriores.';
  if (String(form.encarregado_nome || '').trim().length < 3) return 'Indique o nome do encarregado de educação.';
  const telefone = telefoneAngolano(form.encarregado_telefone);
  if (!telefone || !telefone.startsWith('+244 9')) return 'Telefone do encarregado inválido: 9 algarismos, a começar por 9.';
  const email = String(form.encarregado_email || '').trim();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return 'Email do encarregado inválido.';
  if (!form.consentimento) return 'Para continuar, aceite que a escola use estes dados para tratar a pré-inscrição.';
  return '';
}

/** Envia a pré-inscrição. Devolve { message, numero }. */
export async function enviarPreInscricao(form, classes = [], cursos = []) {
  const classe = classes.find((c) => c.id === form.classe_id);
  const corpo = {
    ...form,
    curso_id: precisaDeCurso(classe, cursos) ? form.curso_id : '',
    encarregado_telefone: telefoneAngolano(form.encarregado_telefone) || form.encarregado_telefone,
  };
  let res;
  try {
    res = await fetch(`${APP_API_URL}/escola/pre-inscricao`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new Error('Sem ligação. Verifique a internet e tente outra vez.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 && /rota não encontrada/i.test(data.message || '')) throw new Error(SEM_SERVIDOR);
  if (!res.ok) throw new Error(data.message || 'Não foi possível enviar a pré-inscrição.');
  return data;
}
