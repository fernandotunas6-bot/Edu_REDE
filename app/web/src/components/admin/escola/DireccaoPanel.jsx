// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Lock, LockOpen, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DataTable, FormField, NativeSelect, Pill, Spinner } from '@/components/admin/igreja/registryUi';
import { hojeEmAngola, nomeDaTurma, ordenarAnos } from '@/lib/escola';
import {
  activarAnoLectivo, datasDoTrimestre, definirTrimestre, fecharTurma, guardarAnoLectivo, guardarConfiguracao,
  trimestres as lerTrimestres, turmasDoAno,
} from '@/lib/escolaApi';
import { Separadores, Vazio } from './escolaUi';
import { nomeDoSite } from '@/lib/brand';

/**
 * O ano lectivo: os anos (e qual está activo), os trimestres (abrir, fechar, publicar as notas), o fecho do ano das
 * turmas e as definições da escola (nome, vencimento das propinas, multa, peso do exame).
 */
export default function DireccaoPanel({ referencia, ano, perms, correr, recarregar }) {
  const [aba, setAba] = useState(ano ? 'trimestres' : 'anos');
  const dir = perms.escolaDireccao;
  return (
    <div>
      <Separadores activo={aba} onChange={setAba} itens={[
        ano && { id: 'trimestres', label: `Trimestres de ${ano.nome}` },
        { id: 'anos', label: 'Anos lectivos' },
        ano && { id: 'fecho', label: 'Fecho do ano' },
        { id: 'definicoes', label: 'Definições da escola' },
      ]} />
      {aba === 'trimestres' && ano && <Trimestres ano={ano} correr={correr} />}
      {aba === 'anos' && <Anos anos={referencia.anos} pode={dir} correr={correr} onMudou={recarregar} />}
      {aba === 'fecho' && ano && <Fecho ano={ano} pode={dir} correr={correr} />}
      {aba === 'definicoes' && <Definicoes cfg={referencia.configuracao || {}} anos={referencia.anos} pode={dir} correr={correr} onMudou={recarregar} />}
    </div>
  );
}

function Trimestres({ ano, correr }) {
  const [lista, setLista] = useState(null);
  const ler = useCallback(() => lerTrimestres(ano.id).then(setLista).catch(() => setLista([])), [ano.id]);
  useEffect(() => { ler(); }, [ler]);
  if (!lista) return <Spinner />;
  const mudar = async (t, opcoes, msg) => { if (await correr(() => definirTrimestre(ano.id, t.numero, opcoes), msg)) ler(); };
  return (
    <div className="space-y-3">
      <DataTable head={['Trimestre', 'Início', 'Fim', 'Lançamento', 'Alunos e encarregados', '']}>
        {lista.map((t) => (
          <LinhaDoTrimestre key={t.id} t={t} correr={correr} onMudou={ler}
            onAbrirFechar={() => mudar(t, { estado: t.estado === 'aberto' ? 'fechado' : 'aberto' }, t.estado === 'aberto' ? `${t.numero}.º trimestre fechado` : `${t.numero}.º trimestre reaberto`)}
            onPublicar={() => mudar(t, { publicar: !t.notas_publicadas }, t.notas_publicadas ? 'Notas retiradas' : 'Notas publicadas aos alunos e encarregados')} />
        ))}
      </DataTable>
      <p className="text-xs text-muted-foreground">
        Aberto: os professores lançam notas. Fechado: ninguém muda as notas. Publicado: os alunos e os encarregados vêem as notas deste trimestre em «A minha escola».
      </p>
    </div>
  );
}

function LinhaDoTrimestre({ t, correr, onMudou, onAbrirFechar, onPublicar }) {
  const [inicio, setInicio] = useState(t.inicio || '');
  const [fim, setFim] = useState(t.fim || '');
  const mudou = inicio !== (t.inicio || '') || fim !== (t.fim || '');
  return (
    <tr>
      <td className="px-3 py-2 font-medium">{t.numero}.º</td>
      <td className="px-3 py-2"><Input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className="h-9 w-40" aria-label="Início" /></td>
      <td className="px-3 py-2"><Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} className="h-9 w-40" aria-label="Fim" /></td>
      <td className="px-3 py-2"><Pill tone={t.estado === 'aberto' ? 'green' : 'muted'}>{t.estado === 'aberto' ? 'Aberto' : 'Fechado'}</Pill></td>
      <td className="px-3 py-2"><Pill tone={t.notas_publicadas ? 'blue' : 'muted'}>{t.notas_publicadas ? 'Publicadas' : 'Por publicar'}</Pill></td>
      <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
        {mudou && <Button variant="ghost" size="sm" onClick={async () => { if (await correr(() => datasDoTrimestre(t.id, inicio, fim), 'Datas gravadas')) onMudou(); }}>Gravar datas</Button>}
        <Button variant="ghost" size="sm" onClick={onAbrirFechar}>
          {t.estado === 'aberto' ? <><Lock className="mr-1 h-3.5 w-3.5" />Fechar</> : <><LockOpen className="mr-1 h-3.5 w-3.5" />Reabrir</>}
        </Button>
        <Button variant="ghost" size="sm" onClick={onPublicar}>
          {t.notas_publicadas ? <><EyeOff className="mr-1 h-3.5 w-3.5" />Retirar</> : <><Eye className="mr-1 h-3.5 w-3.5" />Publicar</>}
        </Button>
      </td>
    </tr>
  );
}

function Anos({ anos, pode, correr, onMudou }) {
  const [editar, setEditar] = useState(null);
  const sugestao = () => {
    const y = new Date().getFullYear();
    return { nome: `${y}/${y + 1}`, inicio: `${y}-09-01`, fim: `${y + 1}-07-31` };
  };
  return (
    <div className="space-y-3">
      <DataTable head={['Ano', 'Início', 'Fim', 'Estado', '']} empty="Ainda não há anos lectivos.">
        {ordenarAnos(anos).map((a) => (
          <tr key={a.id}>
            <td className="px-3 py-2 font-medium">{a.nome}</td>
            <td className="px-3 py-2 tabular-nums">{a.inicio}</td>
            <td className="px-3 py-2 tabular-nums">{a.fim}</td>
            <td className="px-3 py-2">{a.activo ? <Pill tone="green">Activo</Pill> : <Pill>—</Pill>}</td>
            <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
              {pode && !a.activo && (
                <Button variant="ghost" size="sm" onClick={async () => { if (await correr(() => activarAnoLectivo(a.id), `${a.nome} é agora o ano activo`)) onMudou(); }}>
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />Tornar activo
                </Button>
              )}
              {pode && <Button variant="ghost" size="sm" onClick={() => setEditar({ ...a })}>Editar</Button>}
            </td>
          </tr>
        ))}
      </DataTable>
      {pode && !editar && <Button size="sm" variant="outline" onClick={() => setEditar(sugestao())}><Plus className="mr-1.5 h-4 w-4" />Novo ano lectivo</Button>}
      {editar && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await correr(() => guardarAnoLectivo(editar), editar.id ? 'Ano gravado' : 'Ano criado, com os três trimestres')) { setEditar(null); onMudou(); }
          }}
        >
          <FormField label="Nome *" hint="Ex.: 2026/2027"><Input value={editar.nome} onChange={(e) => setEditar((x) => ({ ...x, nome: e.target.value }))} required pattern="[0-9]{4}(/[0-9]{4})?" className="w-32" /></FormField>
          <FormField label="Início *"><Input type="date" value={editar.inicio} onChange={(e) => setEditar((x) => ({ ...x, inicio: e.target.value }))} required /></FormField>
          <FormField label="Fim *"><Input type="date" value={editar.fim} onChange={(e) => setEditar((x) => ({ ...x, fim: e.target.value }))} required /></FormField>
          <Button type="button" variant="outline" onClick={() => setEditar(null)}>Voltar</Button>
          <Button type="submit">Gravar</Button>
        </form>
      )}
      {!pode && <p className="text-xs text-muted-foreground">Só a direcção cria e activa anos lectivos.</p>}
    </div>
  );
}

function Fecho({ ano, pode, correr }) {
  const [turmas, setTurmas] = useState(null);
  const ler = useCallback(() => turmasDoAno(ano.id).then(setTurmas).catch(() => setTurmas([])), [ano.id]);
  useEffect(() => { ler(); }, [ler]);
  if (!turmas) return <Spinner />;
  if (!turmas.length) return <Vazio>Não há turmas em {ano.nome}.</Vazio>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        No fim do ano, cada turma fecha-se uma vez: grava «Transita» ou «Não transita» em cada aluno e dá as matrículas por concluídas.
        Precisa do 3.º trimestre fechado e da pauta completa (incluindo os exames).
      </p>
      <DataTable head={['Turma', 'Alunos por fechar', '']}>
        {turmas.map((t) => (
          <tr key={t.id}>
            <td className="px-3 py-2">{nomeDaTurma(t)}</td>
            <td className="px-3 py-2 tabular-nums">{t.alunos ? t.alunos : <Pill tone="blue">Fechada</Pill>}</td>
            <td className="px-3 py-2 text-right">
              {pode && t.alunos > 0 && (
                <Button variant="outline" size="sm" onClick={async () => {
                  if (!window.confirm(`Fechar o ano da turma ${nomeDaTurma(t)}? O resultado de cada aluno fica gravado.`)) return;
                  if (await correr(() => fecharTurma(t.id), (r) => `Turma fechada: ${r.alunos} alunos`)) ler();
                }}>Fechar o ano</Button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}

function Definicoes({ cfg, anos, pode, correr, onMudou }) {
  const [f, setF] = useState({
    nome_da_escola: cfg.nome_da_escola || nomeDoSite(), dia_de_vencimento: cfg.dia_de_vencimento ?? 10, multa_percentagem: cfg.multa_percentagem ?? 10,
    multa_tolerancia_dias: cfg.multa_tolerancia_dias ?? 0, peso_exame: cfg.peso_exame ?? 0.4,
    pre_inscricoes_abertas: !!cfg.pre_inscricoes_abertas, pre_inscricoes_ano_id: cfg.pre_inscricoes_ano_id || '',
    pre_inscricoes_texto: cfg.pre_inscricoes_texto || '', oferta_mostrar_precos: !!cfg.oferta_mostrar_precos,
    avisos_propinas: cfg.avisos_propinas ?? true, avisos_propinas_dias: cfg.avisos_propinas_dias ?? 3,
    avisos_notas: cfg.avisos_notas ?? true, avisos_faltas: cfg.avisos_faltas ?? true, avisos_sms: !!cfg.avisos_sms,
    avisos_trabalhos: cfg.avisos_trabalhos ?? true,
  });
  // sem a migração 20261206120000 as colunas do site não existem: a secção não aparece nem se grava
  const comSite = 'pre_inscricoes_abertas' in cfg;
  // o mesmo para os avisos aos encarregados (migração 20261206150000)
  const comAvisos = 'avisos_propinas' in cfg;
  // e para os avisos dos trabalhos da sala de aula (migração 20261219100000)
  const comSala = 'avisos_trabalhos' in cfg;
  const marcar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.checked }));
  const anosFuturos = ordenarAnos(anos).filter((a) => a.activo || a.fim >= hojeEmAngola());
  const mudar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      className="max-w-2xl space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const linha = {
          nome_da_escola: f.nome_da_escola.trim(), dia_de_vencimento: Number(f.dia_de_vencimento), multa_percentagem: Number(f.multa_percentagem),
          multa_tolerancia_dias: Number(f.multa_tolerancia_dias), peso_exame: Number(f.peso_exame),
          ...(comSite ? {
            pre_inscricoes_abertas: f.pre_inscricoes_abertas, pre_inscricoes_ano_id: f.pre_inscricoes_ano_id || null,
            pre_inscricoes_texto: f.pre_inscricoes_texto.trim(), oferta_mostrar_precos: f.oferta_mostrar_precos,
          } : {}),
          ...(comAvisos ? {
            avisos_propinas: f.avisos_propinas, avisos_propinas_dias: Math.min(15, Math.max(1, Number(f.avisos_propinas_dias) || 3)),
            avisos_notas: f.avisos_notas, avisos_faltas: f.avisos_faltas, avisos_sms: f.avisos_sms,
          } : {}),
          ...(comSala ? { avisos_trabalhos: f.avisos_trabalhos } : {}),
        };
        if (await correr(() => guardarConfiguracao(linha), 'Definições gravadas')) onMudou();
      }}
    >
      <fieldset disabled={!pode} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Nome da escola *" className="sm:col-span-2" hint="O nome oficial nos recibos, boletins e pautas. O logotipo e os contactos que lá aparecem são os de Configurações (Marca, Imagens e Contactos)."><Input value={f.nome_da_escola} onChange={mudar('nome_da_escola')} required minLength={3} maxLength={160} /></FormField>
        <FormField label="Dia de vencimento da propina" hint="Dia do mês (1 a 28)."><Input type="number" min="1" max="28" value={f.dia_de_vencimento} onChange={mudar('dia_de_vencimento')} /></FormField>
        <FormField label="Peso do exame na nota final" hint="Ex.: 0,4 = 40% exame, 60% MFD."><Input type="number" min="0" max="1" step="0.05" value={f.peso_exame} onChange={mudar('peso_exame')} /></FormField>
        <FormField label="Multa por atraso (%)" hint="Da propina em atraso. 0 = sem multa."><Input type="number" min="0" max="100" step="0.5" value={f.multa_percentagem} onChange={mudar('multa_percentagem')} /></FormField>
        <FormField label="Tolerância (dias)" hint="Dias depois do vencimento antes da multa."><Input type="number" min="0" max="60" value={f.multa_tolerancia_dias} onChange={mudar('multa_tolerancia_dias')} /></FormField>
      </fieldset>
      {comSite && (
        <fieldset disabled={!pode} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">No site: oferta formativa e pré-inscrições</legend>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={f.pre_inscricoes_abertas} onChange={(e) => setF((x) => ({ ...x, pre_inscricoes_abertas: e.target.checked }))} />
            <span><strong>Pré-inscrições abertas.</strong> O formulário em <a href="/pre-inscricao" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">/pre-inscricao</a> aceita pedidos, e a secretaria é avisada de cada um.</span>
          </label>
          <FormField label="Ano lectivo das pré-inscrições" hint="Vazio: o ano activo.">
            <NativeSelect value={f.pre_inscricoes_ano_id} onChange={(v) => setF((x) => ({ ...x, pre_inscricoes_ano_id: v }))}>
              <option value="">O ano activo</option>
              {anosFuturos.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.activo ? ' (activo)' : ''}</option>)}
            </NativeSelect>
          </FormField>
          <label className="flex items-start gap-2 self-end pb-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={f.oferta_mostrar_precos} onChange={(e) => setF((x) => ({ ...x, oferta_mostrar_precos: e.target.checked }))} />
            <span>Mostrar a propina e a taxa de matrícula desse ano na <a href="/oferta-formativa" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">oferta formativa</a>.</span>
          </label>
          <FormField label="Nota no formulário" className="sm:col-span-2" hint="Datas, documentos a trazer, reuniões. Com as pré-inscrições fechadas, é o que o site mostra.">
            <Textarea value={f.pre_inscricoes_texto} onChange={(e) => setF((x) => ({ ...x, pre_inscricoes_texto: e.target.value }))} rows={3} maxLength={2000} />
          </FormField>
          <p className="text-xs text-muted-foreground sm:col-span-2">As classes que a escola tem escolhem-se em «Plano curricular › Classes e avaliação»; as disciplinas de cada uma, no plano.</p>
        </fieldset>
      )}
      {comAvisos && (
        <fieldset disabled={!pode} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Avisos aos encarregados</legend>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Saem por email, push e no sino do site, das 7 h às 21 h. Cada encarregado pode deixar de os receber (ficha do aluno › Encarregados).
            O que saiu, e por onde, está em «Avisos».
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={f.avisos_propinas} onChange={marcar('avisos_propinas')} />
            <span><strong>Propinas.</strong> Antes do vencimento e, se ficar por pagar, no dia seguinte. Ao encarregado principal.</span>
          </label>
          <FormField label="Quantos dias antes" hint="De 1 a 15.">
            <Input type="number" min="1" max="15" value={f.avisos_propinas_dias} onChange={mudar('avisos_propinas_dias')} disabled={!f.avisos_propinas} />
          </FormField>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={f.avisos_notas} onChange={marcar('avisos_notas')} />
            <span><strong>Notas publicadas.</strong> Quando a direcção publica um trimestre, com as negativas. A todos os encarregados.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={f.avisos_faltas} onChange={marcar('avisos_faltas')} />
            <span><strong>Faltas.</strong> Às 17 h 30, as faltas por justificar do dia. A todos os encarregados.</span>
          </label>
          {comSala && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5" checked={f.avisos_trabalhos} onChange={marcar('avisos_trabalhos')} />
              <span><strong>Trabalhos por entregar.</strong> Quando um trabalho da sala de aula passa do prazo sem entrega, uma vez. A todos os encarregados.</span>
            </label>
          )}
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={f.avisos_sms} onChange={marcar('avisos_sms')} />
            <span>
              <strong>Também por SMS.</strong> Chega a quem não tem email nem conta, mas cada SMS é paga: conta para o teto diário de
              «Integrações › PRO2SMS», que tem de estar ligada.
            </span>
          </label>
        </fieldset>
      )}
      {pode ? <div className="flex justify-end"><Button type="submit">Gravar definições</Button></div> : <p className="text-xs text-muted-foreground">Só a direcção muda as definições.</p>}
    </form>
  );
}
