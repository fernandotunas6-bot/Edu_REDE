// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link2, Pencil, Plus, Search, Unlink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, Spinner } from '@/components/admin/igreja/registryUi';
import Boletim from '@/components/escola/Boletim';
import {
  ESTADOS_DA_COBRANCA, ESTADOS_DA_MATRICULA, ESTADOS_DO_ALUNO, PARENTESCOS, SITUACOES, TIPOS_DE_MATRICULA,
  dataPorExtenso, doKanGest, hojeEmAngola, idade, kz, nomeDaTurma, resumoDaDivida,
} from '@/lib/escola';
import {
  anularMatricula, boletim as lerBoletim, cobrancasDoAluno, desligarEncarregado, encarregadosDoAluno, guardarAluno,
  guardarEncarregado, ligarConta, matricular, matriculasDoAluno, mudarDeTurma, precosDoAno, procurarEncarregado,
} from '@/lib/escolaApi';
import { CampoTelefone, DoKanGest, Numero, PedirMotivo, Separadores, Vazio } from './escolaUi';

const ALUNO_NOVO = {
  nome: '', numero_processo: '', data_nascimento: '', sexo: '', documento: '', naturalidade: '', provincia: '', municipio: '',
  morada: '', telefone: '', email: '', escola_id: '', estado: 'activo', necessidades_especiais: '', observacoes: '',
};

/** A ficha de um aluno no painel, em separadores. Sem `alunoId`, é a ficha nova (só os dados). */
export default function FichaDoAluno({ alunoId, aluno, referencia, ano, turmas, perms, correr, onMudou, onCriado, onFechar }) {
  const [aba, setAba] = useState('dados');
  // um aluno do KanGest: a ficha, os encarregados, as matrículas e as propinas mudam-se lá; aqui, a conta e as notas
  const kg = doKanGest(aluno, referencia);
  const podeEscrever = perms.escolaSecretaria;
  const veDinheiro = perms.escolaSecretaria || perms.escolaTesouraria || perms.escolaDireccao;

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{aluno ? aluno.nome : 'Novo aluno'}</DialogTitle>
          <DialogDescription>
            {aluno
              ? `Processo ${aluno.numero_processo}${aluno.data_nascimento ? ` · ${idade(aluno.data_nascimento)} anos` : ''}`
              : 'O número de processo é dado ao gravar (ANO/00001), se não escrever outro.'}
          </DialogDescription>
        </DialogHeader>
        {kg && (
          <DoKanGest>
            Este aluno vem do KanGest da escola: a ficha, os encarregados, as matrículas e as propinas mudam-se e recebem-se
            lá, e chegam aqui na sincronização seguinte. Aqui ligam-se as contas do site e lançam-se as notas e as presenças.
          </DoKanGest>
        )}
        {alunoId && (
          <Separadores
            activo={aba}
            onChange={setAba}
            itens={[
              { id: 'dados', label: 'Dados' },
              { id: 'encarregados', label: 'Encarregados' },
              { id: 'matriculas', label: 'Matrículas e notas' },
              veDinheiro && { id: 'propinas', label: 'Propinas' },
              { id: 'conta', label: 'Conta do site' },
            ]}
          />
        )}
        {aba === 'dados' && (
          <DadosDoAluno aluno={aluno} referencia={referencia} podeEscrever={podeEscrever && !kg} correr={correr}
            onGravado={(novo) => (aluno ? onMudou() : onCriado(novo))} />
        )}
        {alunoId && aba === 'encarregados' && <Encarregados alunoId={alunoId} podeEscrever={podeEscrever} soLeitura={kg} correr={correr} />}
        {alunoId && aba === 'matriculas' && (
          <Matriculas alunoId={alunoId} ano={ano} turmas={turmas} perms={perms} soLeitura={kg} correr={correr} onMudou={onMudou}
            nomeDaEscola={referencia.configuracao?.nome_da_escola} />
        )}
        {alunoId && aba === 'propinas' && <Propinas alunoId={alunoId} />}
        {alunoId && aba === 'conta' && (
          <ContaDoSite tipo="aluno" id={alunoId} ligada={!!aluno?.profile_id} emailSugerido={aluno?.email} podeEscrever={podeEscrever}
            correr={correr} onMudou={onMudou} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DadosDoAluno({ aluno, referencia, podeEscrever, correr, onGravado }) {
  const [f, setF] = useState(() => ({ ...ALUNO_NOVO, ...(aluno || {}) }));
  const [aGravar, setAGravar] = useState(false);
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const escolas = referencia.escolas.filter((e) => e.active !== false);

  const gravar = async (e) => {
    e.preventDefault();
    setAGravar(true);
    const out = await correr(() => guardarAluno(f), aluno ? 'Ficha gravada' : (n) => `Aluno criado: processo ${n.numero_processo}`);
    setAGravar(false);
    if (out) onGravado(out);
  };

  return (
    <form onSubmit={gravar} className="space-y-3">
      <fieldset disabled={!podeEscrever} className="grid gap-3 sm:grid-cols-2">
        <FormField label="Nome completo *" className="sm:col-span-2"><Input value={f.nome} onChange={mudar('nome')} required minLength={3} maxLength={120} /></FormField>
        {!aluno && (
          <FormField label="N.º de processo" hint="Vazio: a base de dados dá o próximo."><Input value={f.numero_processo} onChange={mudar('numero_processo')} maxLength={20} /></FormField>
        )}
        <FormField label="Data de nascimento"><Input type="date" value={f.data_nascimento || ''} onChange={mudar('data_nascimento')} max={hojeEmAngola()} /></FormField>
        <FormField label="Sexo">
          <NativeSelect value={f.sexo || ''} onChange={mudar('sexo')}>
            <option value="">—</option><option value="F">Feminino</option><option value="M">Masculino</option>
          </NativeSelect>
        </FormField>
        <FormField label="BI / cédula"><Input value={f.documento} onChange={mudar('documento')} maxLength={30} /></FormField>
        <FormField label="Naturalidade"><Input value={f.naturalidade} onChange={mudar('naturalidade')} maxLength={80} /></FormField>
        <FormField label="Província"><Input value={f.provincia} onChange={mudar('provincia')} maxLength={60} /></FormField>
        <FormField label="Município"><Input value={f.municipio} onChange={mudar('municipio')} maxLength={80} /></FormField>
        <FormField label="Morada" className="sm:col-span-2"><Input value={f.morada} onChange={mudar('morada')} maxLength={300} /></FormField>
        <FormField label="Telefone do aluno"><CampoTelefone value={f.telefone} onChange={mudar('telefone')} /></FormField>
        <FormField label="Email do aluno"><Input type="email" value={f.email} onChange={mudar('email')} /></FormField>
        {escolas.length > 1 && (
          <FormField label="Escola / campus">
            <NativeSelect value={f.escola_id || ''} onChange={mudar('escola_id')}>
              <option value="">—</option>
              {escolas.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </NativeSelect>
          </FormField>
        )}
        {aluno && (
          <FormField label="Estado">
            <NativeSelect value={f.estado} onChange={mudar('estado')}>
              {Object.entries(ESTADOS_DO_ALUNO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </NativeSelect>
          </FormField>
        )}
        <FormField label="Necessidades educativas especiais / saúde" className="sm:col-span-2">
          <Textarea value={f.necessidades_especiais} onChange={mudar('necessidades_especiais')} rows={2} maxLength={1000} />
        </FormField>
        <FormField label="Observações" className="sm:col-span-2">
          <Textarea value={f.observacoes} onChange={mudar('observacoes')} rows={2} maxLength={2000} />
        </FormField>
      </fieldset>
      {podeEscrever && (
        <div className="flex justify-end">
          <Button type="submit" disabled={aGravar}>{aGravar ? 'A gravar…' : aluno ? 'Gravar ficha' : 'Criar aluno'}</Button>
        </div>
      )}
    </form>
  );
}

const ENCARREGADO_NOVO = { nome: '', telefone: '', telefone_alternativo: '', email: '', documento: '', profissao: '', morada: '', parentesco: 'encarregado', principal: false };

function Encarregados({ alunoId, podeEscrever, soLeitura = false, correr }) {
  const [lista, setLista] = useState(null);
  const [editar, setEditar] = useState(null);
  const [conta, setConta] = useState(null);
  const ler = useCallback(() => encarregadosDoAluno(alunoId).then(setLista).catch(() => setLista([])), [alunoId]);
  useEffect(() => { ler(); }, [ler]);

  if (!lista) return <Spinner />;
  if (editar) {
    return <FormDoEncarregado alunoId={alunoId} inicial={editar} correr={correr} onFeito={() => { setEditar(null); ler(); }} onVoltar={() => setEditar(null)} />;
  }
  if (conta) {
    return (
      <div>
        <p className="mb-3 text-sm">Conta do site de <strong>{conta.nome}</strong> ({PARENTESCOS[conta.parentesco] || conta.parentesco}).</p>
        <ContaDoSite tipo="encarregado" id={conta.id} ligada={!!conta.profile_id} emailSugerido={conta.email} podeEscrever={podeEscrever}
          correr={correr} onMudou={() => { setConta(null); ler(); }} />
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setConta(null)}>Voltar</Button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {!lista.length && <Vazio>Este aluno ainda não tem encarregado de educação.</Vazio>}
      {lista.map((e) => (
        <div key={e.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border p-3">
          <div className="text-sm">
            <p className="font-medium">
              {e.nome} <span className="font-normal text-muted-foreground">· {PARENTESCOS[e.parentesco] || e.parentesco}</span>
              {e.principal && <span className="ml-2"><Pill tone="blue">Principal</Pill></span>}
              {e.profile_id && <span className="ml-1"><Pill tone="green">Tem conta</Pill></span>}
              {e.recebe_avisos === false && <span className="ml-1"><Pill tone="amber">Sem avisos</Pill></span>}
            </p>
            <p className="text-muted-foreground">{[e.telefone, e.telefone_alternativo, e.email].filter(Boolean).join(' · ')}</p>
            {(e.profissao || e.morada) && <p className="text-xs text-muted-foreground">{[e.profissao, e.morada].filter(Boolean).join(' · ')}</p>}
          </div>
          {podeEscrever && (
            <div className="flex gap-1">
              {!soLeitura && <Button variant="ghost" size="sm" onClick={() => setEditar(e)}><Pencil className="mr-1 h-3.5 w-3.5" />Editar</Button>}
              <Button variant="ghost" size="sm" onClick={() => setConta(e)}><Link2 className="mr-1 h-3.5 w-3.5" />Conta</Button>
              {!soLeitura && (
                <Button variant="ghost" size="sm" onClick={async () => {
                  if (!window.confirm(`Desligar ${e.nome} deste aluno? A ficha do encarregado fica (pode ter outros educandos).`)) return;
                  if (await correr(() => desligarEncarregado(alunoId, e.id), 'Encarregado desligado')) ler();
                }}><Unlink className="mr-1 h-3.5 w-3.5" />Desligar</Button>
              )}
            </div>
          )}
        </div>
      ))}
      {podeEscrever && !soLeitura && (
        <Button size="sm" variant="outline" onClick={() => setEditar({ ...ENCARREGADO_NOVO, principal: !lista.length })}>
          <Plus className="mr-1.5 h-4 w-4" />Juntar encarregado
        </Button>
      )}
    </div>
  );
}

function FormDoEncarregado({ alunoId, inicial, correr, onFeito, onVoltar }) {
  const [f, setF] = useState(inicial);
  const [aviso, setAviso] = useState('');
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? (v.target.type === 'checkbox' ? v.target.checked : v.target.value) : v }));

  const procurar = async () => {
    const achado = await correr(() => procurarEncarregado(f.telefone));
    if (achado && achado !== true) {
      setF((x) => ({ ...x, ...achado, parentesco: x.parentesco, principal: x.principal }));
      setAviso(`Já existe: ${achado.nome}. Grave para o ligar também a este aluno (irmãos ficam com o mesmo encarregado).`);
    } else {
      setAviso('Não há nenhum encarregado com este telefone: preencha os dados.');
    }
  };

  const gravar = async (e) => {
    e.preventDefault();
    if (await correr(() => guardarEncarregado(alunoId, f), 'Encarregado gravado')) onFeito();
  };

  return (
    <form onSubmit={gravar} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Telefone *">
          <div className="flex gap-2">
            <div className="flex-1"><CampoTelefone value={f.telefone} onChange={mudar('telefone')} obrigatorio required /></div>
            {!f.id && <Button type="button" variant="outline" size="icon" onClick={procurar} aria-label="Procurar pelo telefone"><Search className="h-4 w-4" /></Button>}
          </div>
        </FormField>
        <FormField label="Nome *"><Input value={f.nome} onChange={mudar('nome')} required minLength={3} maxLength={120} /></FormField>
        <FormField label="Parentesco">
          <NativeSelect value={f.parentesco} onChange={mudar('parentesco')}>
            {Object.entries(PARENTESCOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Outro telefone"><CampoTelefone value={f.telefone_alternativo} onChange={mudar('telefone_alternativo')} /></FormField>
        <FormField label="Email"><Input type="email" value={f.email} onChange={mudar('email')} /></FormField>
        <FormField label="BI"><Input value={f.documento} onChange={mudar('documento')} maxLength={30} /></FormField>
        <FormField label="Profissão"><Input value={f.profissao} onChange={mudar('profissao')} maxLength={80} /></FormField>
        <FormField label="Morada"><Input value={f.morada} onChange={mudar('morada')} maxLength={300} /></FormField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={!!f.principal} onCheckedChange={(v) => setF((x) => ({ ...x, principal: !!v }))} />
        Encarregado principal (responde pelas propinas e recebe os avisos delas)
      </label>
      {'recebe_avisos' in f && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={f.recebe_avisos !== false} onCheckedChange={(v) => setF((x) => ({ ...x, recebe_avisos: !!v }))} />
          Recebe os avisos da escola (propinas, notas publicadas e faltas, por email, SMS e no site)
        </label>
      )}
      {aviso && <p className="rounded-md bg-muted px-3 py-2 text-xs">{aviso}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onVoltar}>Voltar</Button>
        <Button type="submit">Gravar encarregado</Button>
      </div>
    </form>
  );
}

function Matriculas({ alunoId, ano, turmas, perms, soLeitura = false, correr, onMudou, nomeDaEscola }) {
  const [lista, setLista] = useState(null);
  const [precos, setPrecos] = useState([]);
  const [pedido, setPedido] = useState(null);
  const [mudar, setMudar] = useState(null);
  const [verBoletim, setVerBoletim] = useState(null);
  const ler = useCallback(async () => {
    const [m, p] = await Promise.all([matriculasDoAluno(alunoId), precosDoAno(ano.id).catch(() => [])]);
    setLista(m);
    setPrecos(p);
  }, [alunoId, ano.id]);
  useEffect(() => { ler().catch(() => setLista([])); }, [ler]);

  if (!lista) return <Spinner />;
  const doAno = lista.find((m) => m.ano_lectivo_id === ano.id && m.estado !== 'anulada');
  const depois = () => { ler(); onMudou(); };

  return (
    <div className="space-y-4">
      <DataTable head={['Ano', 'Turma', 'Tipo', 'Estado', 'Resultado', '']} empty="Este aluno ainda não foi matriculado.">
        {lista.map((m) => (
          <tr key={m.id}>
            <td className="px-3 py-2">{m.ano?.nome}</td>
            <td className="px-3 py-2">{nomeDaTurma(m.turma)}</td>
            <td className="px-3 py-2 text-xs">
              {(TIPOS_DE_MATRICULA[m.tipo] || m.tipo).split(' (')[0]}
              {Number(m.desconto_percentagem) > 0 && <span className="block text-muted-foreground">desconto {Number(m.desconto_percentagem)}%</span>}
            </td>
            <td className="px-3 py-2"><Pill tone={ESTADOS_DA_MATRICULA[m.estado]?.tone}>{ESTADOS_DA_MATRICULA[m.estado]?.label}</Pill></td>
            <td className="px-3 py-2">{m.resultado ? <Pill tone={SITUACOES[m.resultado]?.tone}>{SITUACOES[m.resultado]?.label}</Pill> : '—'}</td>
            <td className="space-x-1 whitespace-nowrap px-3 py-2 text-right">
              {m.estado !== 'anulada' && <Button variant="ghost" size="sm" onClick={async () => setVerBoletim(await correr(() => lerBoletim(m.id)))}>Boletim</Button>}
              {perms.escolaSecretaria && !soLeitura && m.estado === 'activa' && m.ano_lectivo_id === ano.id && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setMudar(m)}>Mudar turma</Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setPedido({
                    titulo: 'Anular a matrícula', perigo: true, botao: 'Anular matrícula',
                    descricao: 'As cobranças por pagar desta matrícula são anuladas. As que já têm pagamentos ficam.',
                    accao: (motivo) => correr(() => anularMatricula(m.id, motivo), (n) => `Matrícula anulada (${n} cobranças anuladas)`).then((r) => { if (r !== null) depois(); return r; }),
                  })}>Anular</Button>
                </>
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      {mudar && <MudarDeTurma matricula={mudar} turmas={turmas} correr={correr} onFeito={() => { setMudar(null); depois(); }} onVoltar={() => setMudar(null)} />}
      {!doAno && perms.escolaSecretaria && !soLeitura && !mudar && (
        <NovaMatricula alunoId={alunoId} ano={ano} turmas={turmas} precos={precos} jaEsteve={lista.some((m) => m.estado !== 'anulada')}
          correr={correr} onFeito={depois} />
      )}
      {verBoletim && verBoletim !== true && <Boletim boletim={verBoletim} nomeDaEscola={nomeDaEscola} />}
      <PedirMotivo pedido={pedido} onFechar={() => setPedido(null)} />
    </div>
  );
}

export function NovaMatricula({ alunoId, ano, turmas, precos, jaEsteve, correr, onFeito }) {
  const [turmaId, setTurmaId] = useState('');
  const [tipo, setTipo] = useState(jaEsteve ? 'confirmacao' : 'matricula');
  const [desconto, setDesconto] = useState('0');
  const [motivo, setMotivo] = useState('');
  const [data, setData] = useState(hojeEmAngola());
  const turma = turmas.find((t) => t.id === turmaId);
  const preco = turma && precos.find((p) => p.classe_id === turma.classe_id);
  const taxa = preco && (tipo === 'confirmacao' ? preco.taxa_confirmacao : preco.taxa_matricula);

  const gravar = async (e) => {
    e.preventDefault();
    const out = await correr(() => matricular({ alunoId, turmaId, tipo, desconto, motivoDesconto: motivo, data }), 'Matrícula feita: as propinas do ano foram lançadas');
    if (out) onFeito();
  };

  return (
    <form onSubmit={gravar} className="space-y-3 rounded-xl border border-border p-3">
      <p className="text-sm font-semibold">Matricular em {ano.nome}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Turma *">
          <NativeSelect value={turmaId} onChange={setTurmaId} required>
            <option value="">— escolher —</option>
            {turmas.map((t) => (
              <option key={t.id} value={t.id} disabled={t.alunos >= t.capacidade}>
                {nomeDaTurma(t)} ({t.alunos}/{t.capacidade}{t.alunos >= t.capacidade ? ', cheia' : ''})
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Tipo">
          <NativeSelect value={tipo} onChange={setTipo}>
            {Object.entries(TIPOS_DE_MATRICULA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </FormField>
        <FormField label="Desconto na propina (%)" hint="Bolsa, irmãos, filho de funcionário…">
          <Input type="number" min="0" max="100" step="0.5" value={desconto} onChange={(e) => setDesconto(e.target.value)} />
        </FormField>
        <FormField label={Number(desconto) > 0 ? 'Motivo do desconto *' : 'Motivo do desconto'}>
          <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} required={Number(desconto) > 0} />
        </FormField>
        <FormField label="Data da matrícula"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} min={ano.inicio} max={ano.fim} /></FormField>
      </div>
      {turma && (
        <p className="text-xs text-muted-foreground">
          {preco
            ? `Taxa de ${tipo === 'confirmacao' ? 'confirmação' : 'matrícula'}: ${kz(taxa)} · propina: ${kz(preco.propina * (1 - Number(desconto || 0) / 100))} por mês, de ${dataPorExtenso(data).replace(/^\d+ de /, '')} até ao fim do ano lectivo.`
            : `Ainda não há preços para a ${turma.classe?.nome} em ${ano.nome}: a tesouraria define-os em «Tesouraria → Preços».`}
        </p>
      )}
      <div className="flex justify-end"><Button type="submit" disabled={!turmaId}>Matricular</Button></div>
    </form>
  );
}

export function MudarDeTurma({ matricula, turmas, correr, onFeito, onVoltar }) {
  const actual = turmas.find((t) => t.id === matricula.turma_id);
  const opcoes = turmas.filter((t) => t.id !== matricula.turma_id && t.classe_id === actual?.classe_id && (t.curso_id || null) === (actual?.curso_id || null));
  const [turmaId, setTurmaId] = useState('');
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border p-3">
      <FormField label={`Passar de ${nomeDaTurma(actual)} para`} className="min-w-[16rem] flex-1">
        <NativeSelect value={turmaId} onChange={setTurmaId}>
          <option value="">— escolher —</option>
          {opcoes.map((t) => <option key={t.id} value={t.id} disabled={t.alunos >= t.capacidade}>{nomeDaTurma(t)} ({t.alunos}/{t.capacidade})</option>)}
        </NativeSelect>
      </FormField>
      <Button variant="outline" onClick={onVoltar}>Voltar</Button>
      <Button disabled={!turmaId} onClick={async () => { if (await correr(() => mudarDeTurma(matricula.id, turmaId), 'Aluno mudado de turma')) onFeito(); }}>Mudar</Button>
      {!opcoes.length && <p className="w-full text-xs text-muted-foreground">Não há outra turma da mesma classe (e curso) neste ano.</p>}
    </div>
  );
}

function Propinas({ alunoId }) {
  const [lista, setLista] = useState(null);
  useEffect(() => { cobrancasDoAluno(alunoId).then(setLista).catch(() => setLista([])); }, [alunoId]);
  const resumo = useMemo(() => resumoDaDivida(lista || [], hojeEmAngola()), [lista]);
  if (!lista) return <Spinner />;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Numero label="Em dívida" valor={kz(resumo.total)} detalhe={`${resumo.quantas} cobranças`} tom={resumo.total > 0 ? 'red' : 'green'} />
        <Numero label="Já vencido" valor={kz(resumo.vencido)} tom={resumo.vencido > 0 ? 'red' : undefined} />
        <Numero label="Pago no total" valor={kz(lista.reduce((s, c) => s + Number(c.valor_pago || 0), 0))} />
      </div>
      <DataTable head={['Descrição', 'Vence', 'Valor', 'Pago', 'Estado']} empty="Sem cobranças.">
        {lista.map((c) => (
          <tr key={c.id}>
            <td className="px-3 py-2">
              {c.descricao}
              {c.kangest_numero && <span className="block text-xs text-muted-foreground">Factura {c.kangest_numero} · KanGest</span>}
            </td>
            <td className="px-3 py-2 tabular-nums">{c.vencimento}</td>
            <td className="px-3 py-2 tabular-nums">{kz(c.valor)}</td>
            <td className="px-3 py-2 tabular-nums">{kz(c.valor_pago)}</td>
            <td className="px-3 py-2"><Pill tone={ESTADOS_DA_COBRANCA[c.estado]?.tone}>{ESTADOS_DA_COBRANCA[c.estado]?.label}</Pill></td>
          </tr>
        ))}
      </DataTable>
      <p className="text-xs text-muted-foreground">Receber pagamentos e emitir recibos: «Tesouraria».</p>
    </div>
  );
}

/** Ligar a conta do site (pelo email) a uma ficha: a pessoa entra e vê a sua área em «A minha escola». */
export function ContaDoSite({ tipo, id, ligada, emailSugerido = '', podeEscrever, correr, onMudou }) {
  const [email, setEmail] = useState(emailSugerido || '');
  const quem = { aluno: 'O aluno', encarregado: 'O encarregado', professor: 'O professor' }[tipo];
  return (
    <div className="space-y-3 text-sm">
      <p>
        {ligada ? <Pill tone="green">Conta ligada</Pill> : <Pill>Sem conta ligada</Pill>}
        <span className="ml-2 text-muted-foreground">
          {quem} cria a conta no site com o seu email; depois liga-se aqui e passa a ver «A minha escola»
          {tipo === 'professor' ? ' (as suas turmas, lançar notas e faltas).' : ' (notas publicadas, faltas, propinas e recibos).'}
        </span>
      </p>
      {podeEscrever && (
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Email da conta" className="min-w-[16rem] flex-1">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" />
          </FormField>
          <Button disabled={!email.trim()} onClick={async () => { if (await correr(() => ligarConta(tipo, id, email), 'Conta ligada')) onMudou(); }}>
            <Link2 className="mr-1.5 h-4 w-4" />Ligar
          </Button>
          {ligada && (
            <Button variant="outline" onClick={async () => { if (await correr(() => ligarConta(tipo, id, ''), 'Conta desligada')) onMudou(); }}>
              <Unlink className="mr-1.5 h-4 w-4" />Desligar
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
