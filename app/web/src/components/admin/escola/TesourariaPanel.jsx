// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Gavel, Plus, Printer, Receipt, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import Recibo from '@/components/escola/Recibo';
import {
  ESTADOS_DA_COBRANCA, METODOS_DE_PAGAMENTO, PRECISA_DE_REFERENCIA, TIPOS_DE_COBRANCA, doKanGest, emDivida, emFalta, hojeEmAngola, kz,
  normalizar, repartirPagamento, resumoDaDivida, totaisDaCaixa,
} from '@/lib/escola';
import {
  alunos as lerAlunos, anularPagamento, aplicarMultas, cobrancasDoAluno, cobrancasEmDivida, encarregadosPrincipais, guardarPreco,
  isentarCobranca, lancarCobranca, precosDoAno, recibosDoAluno, recibosDoDia, registarPagamento,
} from '@/lib/escolaApi';
import { PAGINAS, imprimirElemento } from '@/lib/imprimirElemento';
import Exportar from '@/components/escola/Exportar';
import { DoKanGest, Numero, PedirMotivo, Separadores, Vazio } from './escolaUi';

/**
 * A tesouraria da escola: receber propinas e emitir recibos, a caixa do dia, os devedores, os preços do ano e as
 * multas por atraso. Todo o dinheiro passa pelas funções da base de dados (o recibo sai numerado, nada se apaga).
 */
export default function TesourariaPanel({ referencia, ano, perms, correr }) {
  const [aba, setAba] = useState('receber');
  const [alunoId, setAlunoId] = useState(null);
  const nomeDaEscola = referencia.configuracao?.nome_da_escola || '';
  return (
    <div>
      <Separadores activo={aba} onChange={setAba} itens={[
        { id: 'receber', label: 'Receber' }, { id: 'caixa', label: 'Caixa do dia' }, { id: 'devedores', label: 'Devedores' },
        { id: 'precos', label: `Preços de ${ano.nome}` },
      ]} />
      {aba === 'receber' && <Receber referencia={referencia} alunoId={alunoId} setAlunoId={setAlunoId} perms={perms} correr={correr} nomeDaEscola={nomeDaEscola} />}
      {aba === 'caixa' && <Caixa referencia={referencia} perms={perms} correr={correr} nomeDaEscola={nomeDaEscola} />}
      {aba === 'devedores' && <Devedores nomeDaEscola={nomeDaEscola} onAbrir={(id) => { setAlunoId(id); setAba('receber'); }} />}
      {aba === 'precos' && <Precos referencia={referencia} ano={ano} perms={perms} correr={correr} />}
    </div>
  );
}

function Receber({ referencia, alunoId, setAlunoId, perms, correr, nomeDaEscola }) {
  const [lista, setLista] = useState(null);
  const [busca, setBusca] = useState('');
  useEffect(() => { lerAlunos().then(setLista).catch(() => setLista([])); }, []);
  const achados = useMemo(() => {
    const q = normalizar(busca);
    if (!q || !lista) return [];
    return lista.filter((a) => normalizar(a.nome).includes(q) || normalizar(a.numero_processo).includes(q)).slice(0, 8);
  }, [busca, lista]);
  const aluno = lista?.find((a) => a.id === alunoId);

  if (!lista) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="relative">
        <SearchBox value={busca} onChange={setBusca} placeholder="Procurar aluno (nome ou processo)…" />
        {achados.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full max-w-md overflow-hidden rounded-lg border border-border bg-popover shadow-md">
            {achados.map((a) => (
              <li key={a.id}>
                <button type="button" className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { setAlunoId(a.id); setBusca(''); }}>
                  <span>{a.nome}</span><span className="tabular-nums text-muted-foreground">{a.numero_processo}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {aluno ? (
        <ContaCorrente key={aluno.id} aluno={aluno} referencia={referencia} perms={perms} correr={correr} nomeDaEscola={nomeDaEscola} onFechar={() => setAlunoId(null)} />
      ) : (
        <Vazio>Procure o aluno para ver o que deve, receber o pagamento e imprimir o recibo.</Vazio>
      )}
    </div>
  );
}

function ContaCorrente({ aluno, referencia, perms, correr, nomeDaEscola, onFechar }) {
  const [cobrancas, setCobrancas] = useState(null);
  const [recibos, setRecibos] = useState([]);
  const [escolhidas, setEscolhidas] = useState([]);
  const [receber, setReceber] = useState(false);
  const [lancar, setLancar] = useState(false);
  const [pedido, setPedido] = useState(null);
  const [mostrar, setMostrar] = useState(null);
  const [verTudo, setVerTudo] = useState(false);

  const ler = useCallback(async () => {
    const [c, r] = await Promise.all([cobrancasDoAluno(aluno.id), recibosDoAluno(aluno.id)]);
    setCobrancas(c);
    setRecibos(r);
    return r;
  }, [aluno.id]);
  useEffect(() => { ler().catch(() => setCobrancas([])); }, [ler]);

  const resumo = useMemo(() => resumoDaDivida(cobrancas || [], hojeEmAngola()), [cobrancas]);
  if (!cobrancas) return <Spinner />;
  // as facturas do KanGest da escola recebem-se lá, com o recibo fiscal: aqui só se vêem
  const doSite = cobrancas.filter((c) => !doKanGest(c, referencia));
  const abertas = emDivida(doSite);
  const visiveis = verTudo ? cobrancas : cobrancas.filter((c) => c.estado === 'por_pagar' || c.estado === 'parcial');
  const alunoDoKanGest = doKanGest(aluno, referencia);
  const alternar = (id) => setEscolhidas((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{aluno.nome}</p>
          <p className="text-sm text-muted-foreground">Processo {aluno.numero_processo}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onFechar}><X className="mr-1 h-4 w-4" />Fechar</Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Numero label="Em dívida" valor={kz(resumo.total)} detalhe={`${resumo.quantas} cobranças abertas`} tom={resumo.total > 0 ? 'red' : 'green'} />
        <Numero label="Já vencido" valor={kz(resumo.vencido)} tom={resumo.vencido > 0 ? 'red' : undefined} />
        <Numero label="Recibos" valor={recibos.filter((r) => !r.anulado).length} detalhe={kz(recibos.filter((r) => !r.anulado).reduce((s, r) => s + Number(r.valor), 0))} />
      </div>
      {(alunoDoKanGest || doSite.length < cobrancas.length) && (
        <DoKanGest>
          As facturas do KanGest da escola recebem-se lá, com o recibo fiscal, e chegam aqui pagas na sincronização seguinte.
          {alunoDoKanGest ? ' As cobranças deste aluno também se lançam lá.' : ''}
        </DoKanGest>
      )}
      <Toolbar>
        {perms.escolaTesouraria && (
          <>
            <Button size="sm" onClick={() => setReceber(true)} disabled={!abertas.length}><Receipt className="mr-1.5 h-4 w-4" />Receber pagamento</Button>
            {!alunoDoKanGest && <Button size="sm" variant="outline" onClick={() => setLancar(true)}><Plus className="mr-1.5 h-4 w-4" />Lançar cobrança</Button>}
          </>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={verTudo} onCheckedChange={(v) => setVerTudo(!!v)} />Ver também as pagas
        </label>
      </Toolbar>
      <DataTable head={['', 'Descrição', 'Vence', 'Valor', 'Em falta', 'Estado', '']} empty={verTudo ? 'Sem cobranças.' : 'Nada em dívida.'}>
        {visiveis.map((c) => {
          const aberta = c.estado === 'por_pagar' || c.estado === 'parcial';
          const vencida = aberta && c.vencimento < hojeEmAngola();
          const kg = doKanGest(c, referencia);
          return (
            <tr key={c.id}>
              <td className="w-8 px-3 py-2">
                {aberta && !kg && perms.escolaTesouraria && <Checkbox checked={escolhidas.includes(c.id)} onCheckedChange={() => alternar(c.id)} aria-label={`Escolher ${c.descricao}`} />}
              </td>
              <td className="px-3 py-2">
                {c.descricao}
                {c.motivo && <span className="block text-xs text-muted-foreground">{c.motivo}</span>}
                {c.kangest_numero && <span className="block text-xs text-muted-foreground">Factura {c.kangest_numero} · KanGest</span>}
              </td>
              <td className={`px-3 py-2 tabular-nums ${vencida ? 'font-medium text-red-600 dark:text-red-400' : ''}`}>{c.vencimento}</td>
              <td className="px-3 py-2 tabular-nums">{kz(c.valor)}</td>
              <td className="px-3 py-2 tabular-nums">{aberta ? kz(emFalta(c)) : '—'}</td>
              <td className="px-3 py-2"><Pill tone={ESTADOS_DA_COBRANCA[c.estado]?.tone}>{ESTADOS_DA_COBRANCA[c.estado]?.label}</Pill></td>
              <td className="px-3 py-2 text-right">
                {aberta && !kg && perms.escolaDireccao && (
                  <Button variant="ghost" size="sm" onClick={() => setPedido({
                    titulo: `Isentar «${c.descricao}»`, botao: 'Isentar', descricao: 'Fica registado quem isentou e porquê.',
                    accao: (m) => correr(() => isentarCobranca(c.id, m), 'Cobrança isenta').then((r) => { if (r !== null) ler(); return r; }),
                  })}>Isentar</Button>
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>

      {recibos.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Recibos</p>
          <DataTable head={['Recibo', 'Data', 'Forma', 'Valor', '']}>
            {recibos.map((r) => (
              <tr key={r.id} className={r.anulado ? 'opacity-60' : ''}>
                <td className="px-3 py-2 tabular-nums">{r.recibo} {r.kangest_id && <Pill>KanGest</Pill>} {r.anulado && <Pill tone="red">Anulado</Pill>}</td>
                <td className="px-3 py-2 tabular-nums">{new Date(r.recebido_em).toLocaleString('pt-AO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Luanda' })}</td>
                <td className="px-3 py-2">{METODOS_DE_PAGAMENTO[r.metodo]}{r.referencia ? ` · ${r.referencia}` : ''}</td>
                <td className="px-3 py-2 tabular-nums">{kz(r.valor)}</td>
                <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
                  <Button variant="ghost" size="sm" onClick={() => setMostrar(r)}><Printer className="mr-1 h-3.5 w-3.5" />Recibo</Button>
                  {/* um recibo do KanGest anula-se lá (a anulação chega na sincronização seguinte) */}
                  {!r.anulado && perms.escolaTesouraria && !doKanGest(r, referencia) && (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setPedido({
                      titulo: `Anular o recibo ${r.recibo}`, perigo: true, botao: 'Anular recibo',
                      descricao: 'O dinheiro volta a ficar em dívida nas cobranças que o recibo pagou. O recibo fica, marcado como anulado.',
                      accao: (m) => correr(() => anularPagamento(r.id, m), 'Recibo anulado').then((x) => { if (x !== null) ler(); return x; }),
                    })}><Ban className="mr-1 h-3.5 w-3.5" />Anular</Button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}

      {receber && (
        <ReceberPagamento aluno={aluno} cobrancas={doSite} escolhidas={escolhidas} correr={correr}
          onFeito={async (out) => {
            setReceber(false);
            setEscolhidas([]);
            const r = await ler();
            setMostrar(r.find((x) => x.id === out.id) || null);
          }}
          onFechar={() => setReceber(false)} />
      )}
      {lancar && <LancarCobranca aluno={aluno} correr={correr} onFeito={() => { setLancar(false); ler(); }} onFechar={() => setLancar(false)} />}
      {mostrar && <VerRecibo recibo={mostrar} aluno={aluno} nomeDaEscola={nomeDaEscola} onFechar={() => setMostrar(null)} />}
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}

function ReceberPagamento({ aluno, cobrancas, escolhidas, correr, onFeito, onFechar }) {
  const abertas = emDivida(cobrancas);
  const lista = escolhidas.length ? abertas.filter((c) => escolhidas.includes(c.id)) : abertas;
  const sugerido = escolhidas.length
    ? lista.reduce((s, c) => s + emFalta(c), 0)
    : (emFalta(abertas[0] || {}) || 0);
  const [valor, setValor] = useState(String(Math.round(sugerido * 100) / 100));
  const [metodo, setMetodo] = useState('numerario');
  const [referencia, setReferencia] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [aGravar, setAGravar] = useState(false);
  const plano = repartirPagamento(Number(valor || 0), cobrancas, escolhidas.length ? escolhidas : null);
  const faltaRef = PRECISA_DE_REFERENCIA.has(metodo) && !referencia.trim();

  const confirmar = async () => {
    setAGravar(true);
    const out = await correr(
      () => registarPagamento({ alunoId: aluno.id, valor, metodo, referencia, cobrancas: escolhidas, observacoes }),
      (r) => `Recibo ${r.recibo}: ${kz(r.valor)}`,
    );
    setAGravar(false);
    if (out) onFeito(out);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Receber de {aluno.nome}</DialogTitle>
          <DialogDescription>
            {escolhidas.length ? `Paga as ${escolhidas.length} cobranças escolhidas` : 'Paga primeiro as cobranças que venceram primeiro'}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Valor recebido (Kz) *"><Input type="number" min="1" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus /></FormField>
          <FormField label="Forma de pagamento">
            <NativeSelect value={metodo} onChange={setMetodo}>
              {Object.entries(METODOS_DE_PAGAMENTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </NativeSelect>
          </FormField>
          {(PRECISA_DE_REFERENCIA.has(metodo) || metodo === 'tpa') && (
            <FormField label={`N.º do comprovativo${PRECISA_DE_REFERENCIA.has(metodo) ? ' *' : ''}`} className="sm:col-span-2">
              <Input value={referencia} onChange={(e) => setReferencia(e.target.value)} maxLength={80} />
            </FormField>
          )}
          <FormField label="Observações" className="sm:col-span-2"><Input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} maxLength={500} /></FormField>
        </div>
        <div className="rounded-lg bg-muted/60 p-3 text-sm">
          <p className="mb-1 font-medium">O recibo vai pagar:</p>
          {plano.partes.length ? (
            <ul className="space-y-0.5">
              {plano.partes.map((p) => (
                <li key={p.cobranca_id} className="flex justify-between gap-2">
                  <span>{p.descricao}{p.completa ? '' : ' (em parte)'}</span><span className="tabular-nums">{kz(p.valor)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted-foreground">Escreva o valor.</p>}
          {plano.sobra > 0 && <p className="mt-2 text-destructive">Sobram {kz(plano.sobra)}: o valor é maior do que a dívida {escolhidas.length ? 'escolhida' : ''}. A base de dados recusa.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Voltar</Button>
          <Button onClick={confirmar} disabled={aGravar || !(Number(valor) > 0) || plano.sobra > 0 || faltaRef}>
            {aGravar ? 'A registar…' : `Registar ${kz(valor)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LancarCobranca({ aluno, correr, onFeito, onFechar }) {
  const [f, setF] = useState({ tipo: 'uniforme', descricao: '', valor: '', vencimento: hojeEmAngola() });
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const gravar = async (e) => {
    e.preventDefault();
    if (await correr(() => lancarCobranca({ alunoId: aluno.id, ...f }), 'Cobrança lançada')) onFeito();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Lançar cobrança</DialogTitle>
          <DialogDescription>Uniforme, material, exame ou outra despesa de {aluno.nome}. As propinas lançam-se sozinhas na matrícula.</DialogDescription>
        </DialogHeader>
        <form onSubmit={gravar} className="space-y-3">
          <FormField label="Tipo">
            <NativeSelect value={f.tipo} onChange={mudar('tipo')}>
              {['uniforme', 'material', 'exame', 'outro'].map((k) => <option key={k} value={k}>{TIPOS_DE_COBRANCA[k]}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Descrição *"><Input value={f.descricao} onChange={mudar('descricao')} required maxLength={200} placeholder="Ex.: 2 camisas do uniforme" /></FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Valor (Kz) *"><Input type="number" min="1" step="0.01" value={f.valor} onChange={mudar('valor')} required /></FormField>
            <FormField label="Vence em"><Input type="date" value={f.vencimento} onChange={mudar('vencimento')} /></FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>Voltar</Button>
            <Button type="submit">Lançar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function VerRecibo({ recibo, aluno, nomeDaEscola, onFechar }) {
  const papel = useRef(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-sm overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Recibo {recibo.recibo}</DialogTitle>
          <DialogDescription>Talão de 80 mm; também se guarda como PDF.</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-border"><Recibo ref={papel} recibo={recibo} aluno={aluno} nomeDaEscola={nomeDaEscola} /></div>
        <DialogFooter>
          <Button onClick={() => imprimirElemento(papel.current, { titulo: `Recibo ${recibo.recibo}`, pagina: PAGINAS.talao })}>
            <Printer className="mr-1.5 h-4 w-4" />Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Caixa({ referencia, perms, correr, nomeDaEscola }) {
  const [dia, setDia] = useState(hojeEmAngola());
  const [lista, setLista] = useState(null);
  const [pedido, setPedido] = useState(null);
  const [mostrar, setMostrar] = useState(null);
  const ler = useCallback(() => recibosDoDia(dia).then(setLista).catch(() => setLista([])), [dia]);
  useEffect(() => { setLista(null); ler(); }, [ler]);
  const totais = useMemo(() => totaisDaCaixa(lista || []), [lista]);
  return (
    <div className="space-y-4">
      <Toolbar>
        <Input type="date" value={dia} max={hojeEmAngola()} onChange={(e) => setDia(e.target.value)} className="w-44" aria-label="Dia" />
        <Exportar obter={(m) => m.folhaDaCaixa({ recibos: lista, dia })} nome={`Caixa ${dia}`} nomeDaEscola={nomeDaEscola}
          disabled={!lista?.length} className="ml-auto" />
      </Toolbar>
      {!lista ? <Spinner /> : (
        <>
          <div className="grid gap-2 sm:grid-cols-4">
            <Numero label="Total do dia" valor={kz(totais.total)} detalhe={`${totais.quantos} recibos`} tom="green" />
            {Object.entries(totais.porMetodo).map(([m, v]) => <Numero key={m} label={METODOS_DE_PAGAMENTO[m] || m} valor={kz(v)} />)}
          </div>
          <DataTable head={['Hora', 'Recibo', 'Aluno', 'Forma', 'Valor', '']} count={lista.length} empty="Sem recibos neste dia.">
            {lista.map((r) => (
              <tr key={r.id} className={r.anulado ? 'opacity-60' : ''}>
                <td className="px-3 py-2 tabular-nums">{new Date(r.recebido_em).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' })}</td>
                <td className="px-3 py-2 tabular-nums">{r.recibo} {r.anulado && <Pill tone="red">Anulado</Pill>}</td>
                <td className="px-3 py-2">{r.aluno?.nome}</td>
                <td className="px-3 py-2">{METODOS_DE_PAGAMENTO[r.metodo]}{r.origem === 'kangest' ? ' · KanGest' : ''}</td>
                <td className="px-3 py-2 tabular-nums">{kz(r.valor)}</td>
                <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
                  <Button variant="ghost" size="sm" onClick={async () => {
                    const doAluno = await correr(() => recibosDoAluno(r.aluno_id));
                    if (doAluno && doAluno !== true) setMostrar({ recibo: doAluno.find((x) => x.id === r.id) || r, aluno: r.aluno });
                  }}><Printer className="h-3.5 w-3.5" /></Button>
                  {!r.anulado && perms.escolaTesouraria && !doKanGest(r, referencia) && (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setPedido({
                      titulo: `Anular o recibo ${r.recibo}`, perigo: true, botao: 'Anular recibo',
                      accao: (m) => correr(() => anularPagamento(r.id, m), 'Recibo anulado').then((x) => { if (x !== null) ler(); return x; }),
                    })}>Anular</Button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
      {mostrar && <VerRecibo recibo={mostrar.recibo} aluno={mostrar.aluno} nomeDaEscola={nomeDaEscola} onFechar={() => setMostrar(null)} />}
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}

function Devedores({ nomeDaEscola, onAbrir }) {
  const [linhas, setLinhas] = useState(null);
  const [busca, setBusca] = useState('');
  const [soVencidas, setSoVencidas] = useState(true);
  useEffect(() => { cobrancasEmDivida().then(setLinhas).catch(() => setLinhas([])); }, []);
  const porAluno = useMemo(() => {
    const hoje = hojeEmAngola();
    const m = new Map();
    for (const c of linhas || []) {
      const a = m.get(c.aluno_id) || { aluno: c.aluno, total: 0, vencido: 0, quantas: 0, desde: c.vencimento };
      a.total += emFalta(c);
      if (c.vencimento < hoje) a.vencido += emFalta(c);
      a.quantas += 1;
      if (c.vencimento < a.desde) a.desde = c.vencimento;
      m.set(c.aluno_id, a);
    }
    const q = normalizar(busca);
    return [...m.entries()]
      .map(([id, a]) => ({ id, ...a }))
      .filter((a) => (!soVencidas || a.vencido > 0) && (!q || normalizar(a.aluno?.nome).includes(q) || normalizar(a.aluno?.numero_processo).includes(q)))
      .sort((a, b) => b.vencido - a.vencido || b.total - a.total);
  }, [linhas, busca, soVencidas]);

  if (!linhas) return <Spinner />;
  const totalVencido = porAluno.reduce((s, a) => s + a.vencido, 0);
  return (
    <div className="space-y-4">
      <Toolbar>
        <SearchBox value={busca} onChange={setBusca} placeholder="Aluno…" />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={soVencidas} onCheckedChange={(v) => setSoVencidas(!!v)} />Só com dívida vencida
        </label>
        <span className="ml-auto text-sm">Vencido: <strong className="text-red-600 dark:text-red-400">{kz(totalVencido)}</strong></span>
        {/* com o encarregado principal de cada aluno, para a tesouraria lhe telefonar */}
        <Exportar
          obter={async (m) => m.folhaDosDevedores({ devedores: porAluno, encarregados: await encarregadosPrincipais().catch(() => ({})), soVencidas, hoje: hojeEmAngola() })}
          nome="Devedores" nomeDaEscola={nomeDaEscola} disabled={!porAluno.length}
        />
      </Toolbar>
      <DataTable head={['Aluno', 'Processo', 'Vencido', 'Total em dívida', 'Desde', '']} count={porAluno.length} empty="Ninguém em dívida.">
        {porAluno.map((a) => (
          <tr key={a.id}>
            <td className="px-3 py-2">{a.aluno?.nome}</td>
            <td className="px-3 py-2 tabular-nums text-muted-foreground">{a.aluno?.numero_processo}</td>
            <td className="px-3 py-2 tabular-nums font-medium text-red-600 dark:text-red-400">{kz(a.vencido)}</td>
            <td className="px-3 py-2 tabular-nums">{kz(a.total)} <span className="text-xs text-muted-foreground">({a.quantas})</span></td>
            <td className="px-3 py-2 tabular-nums">{a.desde}</td>
            <td className="px-3 py-2 text-right"><Button variant="ghost" size="sm" onClick={() => onAbrir(a.id)}>Abrir</Button></td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}

function Precos({ referencia, ano, perms, correr }) {
  const [linhas, setLinhas] = useState(null);
  const pode = perms.escolaTesouraria || perms.escolaDireccao;
  const cfg = referencia.configuracao || {};
  const ler = useCallback(async () => {
    const p = await precosDoAno(ano.id);
    setLinhas(Object.fromEntries(referencia.classes.map((c) => {
      const x = p.find((y) => y.classe_id === c.id);
      return [c.id, { propina: x?.propina ?? '', taxa_matricula: x?.taxa_matricula ?? '', taxa_confirmacao: x?.taxa_confirmacao ?? '', existe: !!x }];
    })));
  }, [ano.id, referencia.classes]);
  useEffect(() => { ler().catch(() => setLinhas({})); }, [ler]);
  if (!linhas) return <Spinner />;
  const mudar = (id, k, v) => setLinhas((l) => ({ ...l, [id]: { ...l[id], [k]: v } }));

  return (
    <div className="space-y-4">
      <DataTable head={['Classe', 'Propina mensal (Kz)', 'Taxa de matrícula', 'Taxa de confirmação', '']}>
        {referencia.classes.map((c) => {
          const l = linhas[c.id] || {};
          return (
            <tr key={c.id}>
              <td className="px-3 py-1.5 font-medium">{c.nome} {!l.existe && <Pill tone="amber">Sem preço</Pill>}</td>
              {['propina', 'taxa_matricula', 'taxa_confirmacao'].map((k) => (
                <td key={k} className="px-3 py-1.5">
                  <Input type="number" min="0" step="0.01" value={l[k]} disabled={!pode} onChange={(e) => mudar(c.id, k, e.target.value)} className="h-9 w-32" aria-label={`${k} da ${c.nome}`} />
                </td>
              ))}
              <td className="px-3 py-1.5 text-right">
                {pode && (
                  <Button variant="ghost" size="sm" disabled={l.propina === ''} onClick={async () => {
                    if (await correr(() => guardarPreco({ ano_lectivo_id: ano.id, classe_id: c.id, ...l }), `Preços da ${c.nome} gravados`)) ler();
                  }}><Save className="mr-1 h-3.5 w-3.5" />Gravar</Button>
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>
      <p className="text-xs text-muted-foreground">Mudar um preço não muda as propinas já lançadas: vale para as matrículas que se fizerem depois.</p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
        <p>
          <strong>Multa por atraso:</strong> {Number(cfg.multa_percentagem ?? 0)}% da propina, {Number(cfg.multa_tolerancia_dias ?? 0)} dias depois do vencimento.
          <span className="block text-xs text-muted-foreground">A base de dados aplica-as sozinha todos os dias às 06:15. A direcção muda as regras em «Ano lectivo».</span>
        </p>
        {perms.escolaTesouraria && (
          <Button variant="outline" size="sm" onClick={() => correr(() => aplicarMultas(), (n) => (n ? `${n} multas lançadas` : 'Nenhuma multa nova'))}>
            <Gavel className="mr-1.5 h-4 w-4" />Aplicar multas agora
          </Button>
        )}
      </div>
    </div>
  );
}
