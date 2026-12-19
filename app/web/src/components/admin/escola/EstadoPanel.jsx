// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Info, RefreshCw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/admin/igreja/registryUi';
import { ADMIN_SECTIONS } from '@/lib/adminSections';
import { estadoDaEscola } from '@/lib/escolaApi';
import { cn } from '@/lib/utils';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const lista = (nomes, max = 4) => (nomes.length > max ? `${nomes.slice(0, max).join(', ')} e mais ${nomes.length - max}` : nomes.join(', '));
const dataCurta = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const pct = (v) => `${String(Math.round(Number(v) * 1000) / 10).replace('.', ',')}%`;

/** Há quanto tempo (para a última sincronização do KanGest). */
export function haQuanto(iso, agora = Date.now()) {
  if (!iso) return 'nunca';
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.round(h / 24)} dias`;
}

/**
 * Os pontos a ver, por grupo, a partir de escola_estado: cada um com o estado (ok, aviso, falta ou info), o detalhe
 * e onde se muda (`vista` da Gestão escolar, ou `seccao` de outra secção do painel).
 */
export function itensDoEstado(e, agora = Date.now()) {
  const ano = e.ano;
  const nomeDoAno = ano?.nome || 'o ano';
  const cfg = e.configuracao || {};
  const t = e.turmas;
  const al = e.alunos;
  const pr = e.professores;
  const kg = e.kangest || { postos: [] };
  const manda = kg.postos.find((p) => p.manda_escola);
  const avisos = [cfg.avisos_propinas && 'propinas', cfg.avisos_notas && 'notas', cfg.avisos_faltas && 'faltas', cfg.avisos_trabalhos && 'trabalhos'].filter(Boolean);

  const anoLectivo = !ano
    ? { estado: 'falta', detalhe: e.anos ? 'Nenhum ano está activo: active o ano em curso.' : 'Crie o primeiro ano lectivo.' }
    : { estado: ano.activo ? 'ok' : 'aviso', detalhe: `${ano.nome}${ano.activo ? ' (activo)' : ' (não é o activo)'}, de ${dataCurta(ano.inicio)} a ${dataCurta(ano.fim)}.` };

  const grupos = [
    {
      titulo: 'Ano lectivo e definições',
      itens: [
        { id: 'ano', titulo: 'Ano lectivo', vista: 'direccao', ...anoLectivo },
        ano && {
          id: 'trimestres', titulo: 'Trimestres', vista: 'direccao',
          estado: e.trimestres.com_datas < e.trimestres.total ? 'aviso' : 'ok',
          detalhe: `${e.trimestres.com_datas} de ${e.trimestres.total} com datas · ${plural(e.trimestres.fechados, 'fechado', 'fechados')} · ${plural(e.trimestres.publicados, 'publicado', 'publicados')} às famílias.`,
        },
        {
          id: 'definicoes', titulo: 'Definições da escola', vista: 'direccao', estado: 'ok',
          detalhe: `Propinas a vencer a dia ${cfg.dia_de_vencimento}, multa de ${String(cfg.multa_percentagem).replace('.', ',')}%${cfg.multa_tolerancia_dias ? ` após ${cfg.multa_tolerancia_dias} dias` : ''}; exame com ${pct(cfg.peso_exame)} na nota final.`,
        },
        {
          id: 'avisos', titulo: 'Avisos aos encarregados', vista: 'direccao',
          estado: avisos.length ? 'ok' : 'aviso',
          detalhe: avisos.length ? `Avisam-se ${avisos.join(', ')}${cfg.avisos_sms ? ', também por SMS' : ''}.` : 'Os avisos às famílias estão todos desligados.',
        },
        {
          id: 'identidade', titulo: 'Nome, logótipo e contactos', seccao: 'settings', vistaDaSeccao: 'brand', estado: 'info',
          detalhe: `${cfg.nome_da_escola}. O nome, o logótipo, as cores e os contactos do site mudam-se em Configurações.`,
        },
      ],
    },
    {
      titulo: 'Oferta e plano curricular',
      itens: [
        {
          id: 'oferta', titulo: 'Classes na oferta', vista: 'plano',
          estado: e.classes.na_oferta ? 'ok' : 'falta',
          detalhe: e.classes.na_oferta ? `${e.classes.na_oferta} de ${e.classes.total} classes na oferta do site.` : 'Nenhuma classe está na oferta: marque as que a escola tem.',
        },
        {
          id: 'plano', titulo: 'Plano curricular', vista: 'plano',
          estado: !e.plano.disciplinas_activas ? 'falta' : e.plano.classes_sem_plano.length ? 'aviso' : 'ok',
          detalhe: !e.plano.disciplinas_activas
            ? 'Ainda não há disciplinas.'
            : e.plano.classes_sem_plano.length
              ? `Sem disciplinas no plano: ${lista(e.plano.classes_sem_plano)}.`
              : `${plural(e.plano.disciplinas_activas, 'disciplina activa', 'disciplinas activas')}; todas as classes da oferta têm plano.`,
        },
        (e.classes.ii_ciclo_na_oferta > 0 || e.cursos.activos > 0) && {
          id: 'cursos', titulo: 'Cursos do ensino médio', vista: 'cursos',
          estado: !e.cursos.activos ? 'aviso' : e.cursos.sem_plano.length ? 'aviso' : 'ok',
          detalhe: !e.cursos.activos
            ? 'A escola tem o II ciclo e ainda não tem cursos.'
            : e.cursos.sem_plano.length
              ? `${plural(e.cursos.activos, 'curso activo', 'cursos activos')}; sem plano próprio: ${lista(e.cursos.sem_plano)}.`
              : `${plural(e.cursos.activos, 'curso activo', 'cursos activos')}, todos com plano.`,
        },
        { id: 'regras', titulo: 'Regras de avaliação', vista: 'avaliacao', estado: 'info', detalhe: 'A escala, os pesos, o exame, as faltas e o recurso de cada classe, com o simulador.' },
        ano && {
          id: 'precos', titulo: `Preços de ${nomeDoAno}`, vista: 'tesouraria',
          estado: e.precos.classes_sem_preco.length ? 'falta' : 'ok',
          detalhe: e.precos.classes_sem_preco.length
            ? `Sem tabela de preços (não se matricula): ${lista(e.precos.classes_sem_preco)}.`
            : 'Todas as classes com turmas têm a tabela de preços.',
        },
      ],
    },
    {
      titulo: 'Professores, turmas e salas',
      itens: [
        {
          id: 'salas', titulo: 'Salas', vista: 'salas',
          estado: e.salas.activas ? 'ok' : 'aviso',
          detalhe: e.salas.activas ? `${plural(e.salas.activas, 'sala activa', 'salas activas')}, ${e.salas.lugares} lugares.` : 'Ainda não há salas: crie-as para as escolher nas turmas e no horário.',
        },
        {
          id: 'professores', titulo: 'Professores', vista: 'turmas',
          estado: !pr.activos ? 'falta' : pr.acima_do_maximo ? 'aviso' : 'ok',
          detalhe: !pr.activos
            ? 'Ainda não há professores.'
            : `${plural(pr.activos, 'professor activo', 'professores activos')}, ${pr.com_conta} com conta no site${pr.acima_do_maximo ? `; ${plural(pr.acima_do_maximo, 'acima', 'acima')} da carga máxima` : ''}.`,
        },
        ano && {
          id: 'turmas', titulo: `Turmas de ${nomeDoAno}`, vista: 'turmas',
          estado: !t.total ? 'falta' : t.sem_director || t.sem_sala ? 'aviso' : 'ok',
          detalhe: !t.total
            ? 'Ainda não há turmas neste ano (crie-as, ou copie-as do ano anterior).'
            : [`${plural(t.total, 'turma', 'turmas')}, ${t.alunos} alunos em ${t.lugares} lugares`,
              t.cheias && plural(t.cheias, 'cheia', 'cheias'),
              t.sem_director && `${t.sem_director} sem director de turma`,
              t.sem_sala && `${t.sem_sala} sem sala`].filter(Boolean).join(' · ') + '.',
        },
        ano && t.total > 0 && {
          id: 'cargas', titulo: 'Professores e horários', vista: 'cargas',
          estado: t.disciplinas_sem_professor || t.sem_horario ? 'aviso' : 'ok',
          detalhe: t.disciplinas_sem_professor || t.sem_horario
            ? [t.disciplinas_sem_professor && `${plural(t.disciplinas_sem_professor, 'disciplina', 'disciplinas')} sem professor`,
              t.sem_horario && `${plural(t.sem_horario, 'turma', 'turmas')} sem horário`].filter(Boolean).join(' · ') + '.'
            : 'Todas as disciplinas têm professor e todas as turmas têm horário.',
        },
      ],
    },
    {
      titulo: 'Alunos',
      itens: [
        ano && {
          id: 'matriculas', titulo: `Matrículas de ${nomeDoAno}`, vista: 'matriculas',
          estado: al.sem_matricula ? 'aviso' : 'ok',
          detalhe: `${plural(al.matriculas, 'matrícula activa', 'matrículas activas')}${al.sem_matricula ? `; ${plural(al.sem_matricula, 'aluno activo', 'alunos activos')} sem matrícula neste ano` : ''}.`,
        },
        {
          id: 'encarregados', titulo: 'Encarregados', vista: 'alunos',
          estado: al.sem_encarregado ? 'aviso' : 'ok',
          detalhe: al.sem_encarregado ? `${plural(al.sem_encarregado, 'aluno activo', 'alunos activos')} sem encarregado na ficha (não recebem avisos).` : `Os ${al.activos} alunos activos têm encarregado.`,
        },
        {
          id: 'pre-inscricoes', titulo: 'Pré-inscrições do site', vista: 'pre-inscricoes',
          estado: e.pre_inscricoes.pendentes ? 'aviso' : 'ok',
          detalhe: e.pre_inscricoes.pendentes ? `${plural(e.pre_inscricoes.pendentes, 'pedido', 'pedidos')} por tratar.` : 'Nenhum pedido por tratar.',
        },
      ],
    },
    {
      titulo: 'Ligação ao KanGest',
      itens: !kg.postos.length
        ? [{ id: 'kangest', titulo: 'KanGest Escola', seccao: 'kangest', estado: 'info', detalhe: 'Nenhum KanGest ligado: a escola faz-se toda aqui, no site.' }]
        : kg.postos.map((p) => {
          const horas = p.ultima_sinc ? (agora - new Date(p.ultima_sinc).getTime()) / 3600000 : Infinity;
          const estado = p.estado !== 'activo' ? 'aviso' : p.ultimo_erro ? 'falta' : p.manda_escola && horas > 24 ? 'aviso' : 'ok';
          const partes = [
            p.estado === 'activo' ? `Sincronizou ${haQuanto(p.ultima_sinc, agora)}` : 'Por emparelhar',
            p.manda_escola ? 'manda na escola' : p.estado === 'activo' && 'não manda na escola',
            p.campus && `campus ${p.campus}`,
            p.versao_programa && `versão ${p.versao_programa}`,
          ].filter(Boolean);
          return {
            id: `kangest-${p.nome}`, titulo: `KanGest: ${p.nome}`, seccao: 'kangest', estado,
            detalhe: `${partes.join(' · ')}.${p.ultimo_erro ? ` Último erro: ${p.ultimo_erro}` : ''}`,
          };
        }).concat(manda ? [] : [{
          id: 'kangest-manda', titulo: 'Quem manda na escola', seccao: 'kangest', estado: 'info',
          detalhe: 'Nenhum KanGest manda na escola: os alunos, as turmas e as propinas fazem-se aqui, no site.',
        }]),
    },
  ];
  return grupos.map((g) => ({ ...g, itens: g.itens.filter(Boolean) }));
}

const ICONE = { ok: CheckCircle2, aviso: AlertTriangle, falta: XCircle, info: Info };
const COR = {
  ok: 'text-emerald-600 dark:text-emerald-400', aviso: 'text-amber-600 dark:text-amber-400',
  falta: 'text-red-600 dark:text-red-400', info: 'text-muted-foreground',
};

/** Onde se muda um ponto, se esta conta lá pode ir. */
function destino(item, perms) {
  if (item.vista) {
    const v = ADMIN_SECTIONS.escola.views.find((x) => x.id === item.vista);
    return v && (!v.allowed || v.allowed(perms)) ? { to: `/admin?tab=escola&vista=${item.vista}`, rotulo: v.label } : null;
  }
  const s = ADMIN_SECTIONS[item.seccao];
  if (!s || (s.allowed && !s.allowed(perms))) return null;
  return { to: `/admin?tab=${item.seccao}${item.vistaDaSeccao ? `&vista=${item.vistaDaSeccao}` : ''}`, rotulo: s.label };
}

/**
 * O estado da escola num olhar (docs/GESTAO-ESCOLAR.md §21): cada módulo da gestão escolar, se está pronto e o que
 * falta, com a ligação para onde se muda, e o estado de cada KanGest ligado.
 */
export default function EstadoPanel({ ano, perms }) {
  const [e, setE] = useState(null);
  const [erro, setErro] = useState('');
  const ler = useCallback(async () => {
    try {
      setE(await estadoDaEscola(ano?.id));
      setErro('');
    } catch (x) {
      setErro(x.message);
    }
  }, [ano?.id]);
  useEffect(() => { ler(); }, [ler]);

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!e) return <Spinner />;

  const grupos = itensDoEstado(e);
  const todos = grupos.flatMap((g) => g.itens);
  const faltas = todos.filter((i) => i.estado === 'falta').length;
  const avisos = todos.filter((i) => i.estado === 'aviso').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-4">
        <div>
          <p className="text-base font-semibold">
            {!faltas && !avisos ? 'A escola está pronta.' : [faltas && plural(faltas, 'ponto por fazer', 'pontos por fazer'), avisos && plural(avisos, 'ponto a ver', 'pontos a ver')].filter(Boolean).join(' · ')}
          </p>
          <p className="text-sm text-muted-foreground">
            O que está configurado em cada módulo da gestão escolar{e.ano ? ` em ${e.ano.nome}` : ''}, e a ligação ao KanGest.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={ler}><RefreshCw className="mr-1.5 h-4 w-4" />Ver de novo</Button>
      </div>
      {grupos.map((g) => (
        <section key={g.titulo} aria-label={g.titulo}>
          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{g.titulo}</h3>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {g.itens.map((i) => {
              const Icone = ICONE[i.estado];
              const d = destino(i, perms);
              return (
                <li key={i.id} className="flex items-start gap-3 px-4 py-3" data-estado={i.estado} data-item={i.id}>
                  <Icone className={cn('mt-0.5 h-5 w-5 shrink-0', COR[i.estado])} aria-label={{ ok: 'Pronto', aviso: 'A ver', falta: 'Por fazer', info: 'Informação' }[i.estado]} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{i.titulo}</p>
                    <p className="text-sm text-muted-foreground">{i.detalhe}</p>
                  </div>
                  {d && <Link to={d.to} className="shrink-0 text-sm text-primary hover:underline">{d.rotulo}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
