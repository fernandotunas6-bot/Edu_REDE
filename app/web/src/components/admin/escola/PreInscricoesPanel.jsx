// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, MessageCircle, Phone, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import { PARENTESCOS, dataPorExtenso, idade, normalizar } from '@/lib/escola';
import { ESTADOS_DA_PRE_INSCRICAO, TIPOS_DE_PRE_INSCRICAO } from '@/lib/escolaPublica';
import {
  alunoPorId, apagarPreInscricao, converterPreInscricao, preInscricoes as lerPreInscricoes, tratarPreInscricao, turmasDoAno,
} from '@/lib/escolaApi';
import { DoKanGest, Numero } from './escolaUi';
import FichaDoAluno from './FichaDoAluno';

const EM_ABERTO = new Set(['pendente', 'contactada', 'aceite']);
const soAlgarismos = (t) => String(t || '').replace(/\D/g, '');

/**
 * As pré-inscrições que chegam pelo site (/pre-inscricao): a secretaria contacta a família, aceita ou recusa e passa a
 * pré-inscrição a aluno; a matrícula faz-se depois na ficha do aluno. A direcção vê tudo e apaga as que não seguiram.
 */
export default function PreInscricoesPanel({ referencia, ano, perms, correr }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [estado, setEstado] = useState('abertas');
  const [classeId, setClasseId] = useState('');
  const [aberta, setAberta] = useState(null);
  const [ficha, setFicha] = useState(null);

  const ler = useCallback(async () => {
    try {
      setLista(await lerPreInscricoes());
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, []);
  useEffect(() => { ler(); }, [ler]);

  const classePorId = useMemo(() => new Map(referencia.classes.map((c) => [c.id, c])), [referencia.classes]);
  const cursoPorId = useMemo(() => new Map(referencia.cursos.map((c) => [c.id, c])), [referencia.cursos]);
  const anoPorId = useMemo(() => new Map(referencia.anos.map((a) => [a.id, a])), [referencia.anos]);
  const contagem = useMemo(() => {
    const n = {};
    for (const p of lista || []) n[p.estado] = (n[p.estado] || 0) + 1;
    return n;
  }, [lista]);
  const visiveis = useMemo(() => {
    const q = normalizar(busca);
    const qTel = soAlgarismos(busca);
    return (lista || []).filter((p) => {
      if (estado === 'abertas' && !EM_ABERTO.has(p.estado)) return false;
      if (estado && estado !== 'abertas' && p.estado !== estado) return false;
      if (classeId && p.classe_id !== classeId) return false;
      if (!q) return true;
      return normalizar(p.aluno_nome).includes(q) || normalizar(p.encarregado_nome).includes(q) || normalizar(p.numero).includes(q)
        || (qTel.length >= 3 && soAlgarismos(p.encarregado_telefone).includes(qTel));
    });
  }, [lista, busca, estado, classeId]);

  const classeDe = (p) => [classePorId.get(p.classe_id)?.nome, cursoPorId.get(p.curso_id)?.sigla || cursoPorId.get(p.curso_id)?.nome]
    .filter(Boolean).join(' · ');

  /** Depois de passar a aluno: a ficha abre logo, no ano da pré-inscrição (para matricular). */
  const abrirFicha = async (alunoId, p) => {
    const anoDaFicha = anoPorId.get(p.ano_lectivo_id) || ano;
    const [aluno, turmas] = await Promise.all([alunoPorId(alunoId), anoDaFicha ? turmasDoAno(anoDaFicha.id) : []]);
    setFicha({ aluno, ano: anoDaFicha, turmas });
  };

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!lista) return <Spinner />;

  return (
    <div>
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <Numero label="Por tratar" valor={contagem.pendente || 0} tom={contagem.pendente ? 'red' : undefined} />
        <Numero label="Contactadas" valor={contagem.contactada || 0} />
        <Numero label="Aceites (por passar a aluno)" valor={contagem.aceite || 0} />
        <Numero label="Já são alunos" valor={contagem.convertida || 0} tom="green" />
      </div>
      {referencia.kangest && (
        <div className="mb-4">
          <DoKanGest>
            A escola trabalha com o KanGest: os alunos registam-se lá (é lá que nascem as propinas). As pré-inscrições seguem
            para o KanGest em «Escola › Pré-inscrições do site», onde a secretaria matricula o aluno com os dados já preenchidos.
            Quando o aluno chega ao site, na sincronização seguinte, a pré-inscrição passa sozinha a «Já é aluno».
          </DoKanGest>
        </div>
      )}
      <Toolbar>
        <SearchBox value={busca} onChange={setBusca} placeholder="Aluno, encarregado, telefone ou PI-…" />
        <NativeSelect value={estado} onChange={setEstado} className="w-44" aria-label="Estado">
          <option value="abertas">Em aberto</option>
          <option value="">Todas</option>
          {Object.entries(ESTADOS_DA_PRE_INSCRICAO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </NativeSelect>
        <NativeSelect value={classeId} onChange={setClasseId} className="w-40" aria-label="Classe">
          <option value="">Todas as classes</option>
          {referencia.classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </NativeSelect>
        <Button asChild variant="ghost" size="sm" className="ml-auto">
          <a href="/pre-inscricao" target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1.5 h-4 w-4" />Ver o formulário</a>
        </Button>
      </Toolbar>

      <DataTable
        head={['Número', 'Aluno', 'Classe', 'Encarregado', 'Estado', '']}
        count={visiveis.length}
        empty={lista.length ? 'Nenhuma pré-inscrição com estes filtros.' : 'Ainda não chegaram pré-inscrições. Abra-as em «Ano lectivo › Definições da escola».'}
      >
        {visiveis.map((p) => {
          const est = ESTADOS_DA_PRE_INSCRICAO[p.estado];
          const anos = idade(p.data_nascimento);
          return (
            <tr key={p.id} className="hover:bg-muted/40">
              <td className="px-3 py-2">
                <span className="tabular-nums">{p.numero}</span>
                <span className="block text-xs text-muted-foreground">{dataPorExtenso(p.created)}</span>
              </td>
              <td className="px-3 py-2">
                <button type="button" className="text-left font-medium hover:underline" onClick={() => setAberta(p.id)}>{p.aluno_nome}</button>
                <span className="block text-xs text-muted-foreground">
                  {anos !== null ? `${anos} anos` : ''}{p.tipo === 'transferencia' ? ' · transferência' : ''}
                </span>
              </td>
              <td className="px-3 py-2">{classeDe(p) || '—'}</td>
              <td className="px-3 py-2">
                {p.encarregado_nome}
                <a href={`tel:${soAlgarismos(p.encarregado_telefone)}`} className="block text-xs text-primary tabular-nums hover:underline">{p.encarregado_telefone}</a>
              </td>
              <td className="px-3 py-2"><Pill tone={est?.tom}>{est?.label || p.estado}</Pill></td>
              <td className="px-3 py-2 text-right"><Button variant="ghost" size="sm" onClick={() => setAberta(p.id)}>Abrir</Button></td>
            </tr>
          );
        })}
      </DataTable>

      {aberta && (
        <DetalheDaPreInscricao
          p={lista.find((x) => x.id === aberta)}
          classe={classeDe(lista.find((x) => x.id === aberta) || {})}
          anoNome={anoPorId.get(lista.find((x) => x.id === aberta)?.ano_lectivo_id)?.nome}
          campus={referencia.escolas.find((e) => e.id === lista.find((x) => x.id === aberta)?.escola_id)?.name}
          perms={perms}
          kangest={referencia.kangest}
          correr={correr}
          onMudou={ler}
          onConvertida={async (alunoId, p) => { setAberta(null); await ler(); await correr(() => abrirFicha(alunoId, p)); }}
          onFechar={() => setAberta(null)}
        />
      )}
      {ficha && (
        <FichaDoAluno
          alunoId={ficha.aluno.id}
          aluno={ficha.aluno}
          referencia={referencia}
          ano={ficha.ano}
          turmas={ficha.turmas}
          perms={perms}
          correr={correr}
          onMudou={async () => setFicha({ ...ficha, aluno: await alunoPorId(ficha.aluno.id) })}
          onCriado={() => {}}
          onFechar={() => setFicha(null)}
        />
      )}
    </div>
  );
}

function Linha({ rotulo, children }) {
  if (children === null || children === undefined || children === '') return null;
  return (
    <div className="grid grid-cols-3 gap-2 py-1 text-sm">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="col-span-2 whitespace-pre-line">{children}</dd>
    </div>
  );
}

function DetalheDaPreInscricao({ p, classe, anoNome, campus, perms, kangest, correr, onMudou, onConvertida, onFechar }) {
  const [nota, setNota] = useState(p?.nota_interna || '');
  const [aCorrer, setACorrer] = useState(false);
  if (!p) return null;
  const secretaria = perms.escolaSecretaria;
  const pode = secretaria || perms.escolaDireccao;
  const convertida = p.estado === 'convertida';
  const fechada = p.estado === 'recusada' || p.estado === 'desistiu';
  const anos = idade(p.data_nascimento);
  const tel = soAlgarismos(p.encarregado_telefone);

  const mudarEstado = async (estado, titulo) => {
    setACorrer(true);
    const out = await correr(() => tratarPreInscricao(p.id, estado, nota), titulo);
    setACorrer(false);
    if (out !== null) { await onMudou(); onFechar(); }
  };
  const gravarNota = async () => {
    setACorrer(true);
    const out = await correr(() => tratarPreInscricao(p.id, p.estado, nota), 'Nota gravada');
    setACorrer(false);
    if (out !== null) await onMudou();
  };
  const converter = async () => {
    setACorrer(true);
    const alunoId = await correr(() => converterPreInscricao(p.id), `${p.aluno_nome} passou a aluno. Matricule-o na ficha.`);
    setACorrer(false);
    if (alunoId && alunoId !== true) onConvertida(alunoId, p);
  };
  const apagar = async () => {
    if (!window.confirm(`Apagar a pré-inscrição ${p.numero}? Não se desfaz.`)) return;
    setACorrer(true);
    const out = await correr(() => apagarPreInscricao(p.id), 'Pré-inscrição apagada');
    setACorrer(false);
    if (out !== null) { await onMudou(); onFechar(); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{p.aluno_nome}</DialogTitle>
          <DialogDescription>
            {p.numero} · recebida a {dataPorExtenso(p.created)} · <Pill tone={ESTADOS_DA_PRE_INSCRICAO[p.estado]?.tom}>{ESTADOS_DA_PRE_INSCRICAO[p.estado]?.label || p.estado}</Pill>
          </DialogDescription>
        </DialogHeader>

        <dl className="divide-y divide-border">
          <Linha rotulo="Classe pretendida">{classe}{anoNome ? ` · ${anoNome}` : ''}</Linha>
          <Linha rotulo="Situação">{TIPOS_DE_PRE_INSCRICAO[p.tipo] || p.tipo}</Linha>
          <Linha rotulo="Nascimento">{p.data_nascimento ? `${dataPorExtenso(p.data_nascimento)}${anos !== null ? ` (${anos} anos)` : ''}` : ''}</Linha>
          <Linha rotulo="Sexo">{p.sexo === 'F' ? 'Feminino' : p.sexo === 'M' ? 'Masculino' : ''}</Linha>
          <Linha rotulo="Escola anterior">{p.escola_anterior}</Linha>
          <Linha rotulo="Campus">{campus}</Linha>
          <Linha rotulo="Necessidades especiais">{p.necessidades_especiais}</Linha>
          <Linha rotulo="Encarregado">{`${p.encarregado_nome} (${PARENTESCOS[p.parentesco] || p.parentesco})`}</Linha>
          <Linha rotulo="Telefone">
            <span className="flex flex-wrap items-center gap-3">
              <a href={`tel:${tel}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Phone className="h-3.5 w-3.5" />{p.encarregado_telefone}</a>
              <a href={`https://wa.me/${tel}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
            </span>
          </Linha>
          <Linha rotulo="Email">{p.encarregado_email ? <a href={`mailto:${p.encarregado_email}`} className="text-primary hover:underline">{p.encarregado_email}</a> : ''}</Linha>
          <Linha rotulo="Observações da família">{p.observacoes}</Linha>
        </dl>

        {!convertida && pode && (
          <FormField label="Nota interna (só a equipa vê)">
            <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={1000} placeholder="Ex.: ligou-se à mãe; entrevista quinta às 10h." />
          </FormField>
        )}
        {convertida && p.nota_interna && <p className="rounded-lg bg-muted/60 p-3 text-sm">{p.nota_interna}</p>}
        {convertida && <p className="text-sm text-muted-foreground">Já é aluno: a matrícula e o resto tratam-se na ficha, em «Alunos».</p>}

        {!convertida && pode && (
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {perms.escolaDireccao && fechada && (
                <Button variant="ghost" size="sm" className="text-destructive" onClick={apagar} disabled={aCorrer}><Trash2 className="mr-1.5 h-4 w-4" />Apagar</Button>
              )}
              {nota !== (p.nota_interna || '') && <Button variant="outline" size="sm" onClick={gravarNota} disabled={aCorrer}>Gravar a nota</Button>}
            </div>
            <div className="flex flex-wrap gap-2">
              {fechada ? (
                <Button variant="outline" size="sm" onClick={() => mudarEstado('pendente', 'Pré-inscrição reaberta')} disabled={aCorrer}>Reabrir</Button>
              ) : (
                <>
                  <Button variant="ghost" size="sm" onClick={() => mudarEstado('desistiu', 'Marcada como desistência')} disabled={aCorrer}>Desistiu</Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => mudarEstado('recusada', 'Pré-inscrição recusada')} disabled={aCorrer}>Recusar</Button>
                  {p.estado === 'pendente' && <Button variant="outline" size="sm" onClick={() => mudarEstado('contactada', 'Marcada como contactada')} disabled={aCorrer}>Contactada</Button>}
                  {p.estado !== 'aceite' && <Button variant="outline" size="sm" onClick={() => mudarEstado('aceite', 'Pré-inscrição aceite')} disabled={aCorrer}>Aceitar</Button>}
                  {secretaria && !kangest && (
                    <Button size="sm" onClick={converter} disabled={aCorrer}><UserPlus className="mr-1.5 h-4 w-4" />Passar a aluno</Button>
                  )}
                </>
              )}
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
