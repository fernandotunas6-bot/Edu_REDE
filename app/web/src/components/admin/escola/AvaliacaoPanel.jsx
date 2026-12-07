// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useMemo, useState } from 'react';
import { Calculator, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataTable, FormField, NativeSelect, Pill } from '@/components/admin/igreja/registryUi';
import { SITUACOES, formatarNota, lerNota } from '@/lib/escola';
import { guardarClasse } from '@/lib/escolaApi';
import { MOTIVOS, disciplinaNoFimDoAno, regrasDaClasse, resultadoDoAno, resumoDasRegras } from '@/lib/motorDeAvaliacao';
import { Vazio } from './escolaUi';

const CICLOS = { pre_escolar: 'Pré-escolar', primario: 'Primário', i_ciclo: 'I ciclo', ii_ciclo: 'II ciclo' };
const CAMPOS = ['nota_maxima', 'nota_minima', 'peso_mac', 'peso_npp', 'peso_npt', 'casas_mt', 'mfd_inteira', 'peso_exame',
  'max_negativas', 'nuclear_reprova', 'faltas_limite', 'recurso_max', 'recurso_modo'];

/**
 * O motor de avaliação (migração 20261211090000, docs/GESTAO-ESCOLAR.md §18): as regras com que cada classe faz as
 * contas (a escala, a MT, a MFD, o exame, transitar, as faltas e o recurso) e um simulador para as experimentar. As
 * mesmas regras valem nas pautas, nos boletins, no portal da família e no KanGest. Muda-as a área pedagógica e a
 * direcção; a secretaria vê-as.
 */
export default function AvaliacaoPanel({ referencia, perms, correr }) {
  const pode = perms.escolaPedagogico || perms.escolaDireccao;
  const pesoDaEscola = Number(referencia.configuracao?.peso_exame ?? 0.4);
  const classes = referencia.classes;
  const [editar, setEditar] = useState(null);
  const [aoCiclo, setAoCiclo] = useState(false);
  if (!classes.length) return <Vazio>Sem classes.</Vazio>;
  const temMotor = 'casas_mt' in classes[0];

  const gravar = async (e) => {
    e.preventDefault();
    const regras = Object.fromEntries(CAMPOS.filter((k) => k in editar).map((k) => [k, editar[k]]));
    const alvo = aoCiclo ? classes.filter((c) => c.ciclo === editar.ciclo) : [editar];
    const ok = await correr(async () => {
      for (const c of alvo) await guardarClasse({ id: c.id, ...regras });
    }, aoCiclo ? `Regras gravadas nas ${alvo.length} classes do ${CICLOS[editar.ciclo] || 'ciclo'}` : `Regras da ${editar.nome} gravadas`, { recarregarReferencia: true });
    if (ok) { setEditar(null); setAoCiclo(false); }
  };
  const mudar = (k, conv = (v) => v) => (e) => { const v = e?.target ? e.target.value : e; setEditar((x) => ({ ...x, [k]: conv(v) })); };

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        As contas de cada classe: a escala, a média do trimestre (MT), a média final da disciplina (MFD), o peso do exame, o que
        deixa transitar, o limite de faltas e o exame de recurso. Valem nas pautas, nos boletins, no portal da família e no
        KanGest. O peso do exame que fica vazio é o da escola ({Math.round(pesoDaEscola * 100)}%, em «Ano lectivo › Definições da escola»).
      </p>
      {!temMotor && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">Falta aplicar a migração 20261211090000_motor_de_avaliacao: só se mudam a escala, os pesos e as negativas.</p>}

      <DataTable head={['Classe', 'Escala', 'MT (pesos · casas)', 'MFD', 'Exame', 'Transitar', 'Faltas', 'Recurso', '']}>
        {classes.map((c) => {
          const r = regrasDaClasse(c, pesoDaEscola);
          return (
            <tr key={c.id}>
              <td className="px-3 py-2"><p className="font-medium">{c.nome}</p><p className="text-xs text-muted-foreground">{CICLOS[c.ciclo] || c.ciclo}</p></td>
              <td className="px-3 py-2 tabular-nums">0–{r.escala} · ≥ {formatarNota(r.positiva)}</td>
              <td className="px-3 py-2 tabular-nums">{r.pesos.mac}/{r.pesos.npp}/{r.pesos.npt} · {r.casasMT === 0 ? 'unidades' : `${r.casasMT} casa${r.casasMT > 1 ? 's' : ''}`}</td>
              <td className="px-3 py-2">{r.mfdInteira ? 'Unidades' : '1 casa'}</td>
              <td className="px-3 py-2 tabular-nums">{Math.round(r.pesoExame * 100)}%{r.pesoExameDaEscola && <span className="block text-xs text-muted-foreground">o da escola</span>}</td>
              <td className="px-3 py-2">até {r.maxNegativas} negativa{r.maxNegativas === 1 ? '' : 's'}{r.nuclearReprova && <span className="block text-xs text-muted-foreground">nenhuma nuclear</span>}</td>
              <td className="px-3 py-2 tabular-nums">{r.faltasLimite > 0 ? `reprova com ${r.faltasLimite}` : <span className="text-muted-foreground">sem limite</span>}</td>
              <td className="px-3 py-2">{r.recursoMax > 0 ? <>até {r.recursoMax}<span className="block text-xs text-muted-foreground">{r.recursoModo === 'cf' ? 'é a CF' : 'no lugar do exame'}</span></> : <Pill tone="muted">Sem recurso</Pill>}</td>
              <td className="px-3 py-2 text-right">
                {pode && <Button variant="ghost" size="icon" aria-label={`Editar as regras da ${c.nome}`} onClick={() => setEditar({ ...c, peso_exame: c.peso_exame ?? '' })}><Pencil className="h-4 w-4" /></Button>}
              </td>
            </tr>
          );
        })}
      </DataTable>
      {!pode && <p className="text-xs text-muted-foreground">Só a área pedagógica e a direcção mudam as regras.</p>}

      <Simulador classes={classes} pesoDaEscola={pesoDaEscola} />

      <Dialog open={!!editar} onOpenChange={(o) => { if (!o) { setEditar(null); setAoCiclo(false); } }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {editar && (
            <form onSubmit={gravar} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Regras da {editar.nome}</DialogTitle>
                <DialogDescription>{resumoDasRegras(regrasDaClasse(editar, pesoDaEscola))}</DialogDescription>
              </DialogHeader>
              <fieldset className="grid gap-3 sm:grid-cols-4">
                <legend className="mb-1 text-sm font-semibold">A escala</legend>
                <FormField label="Escala">
                  <NativeSelect value={String(editar.nota_maxima)} onChange={(v) => setEditar((x) => ({ ...x, nota_maxima: Number(v), nota_minima: Number(v) / 2 }))}>
                    <option value="10">0 a 10</option><option value="20">0 a 20</option>
                  </NativeSelect>
                </FormField>
                <FormField label="Positiva a partir de"><Input type="number" step="0.5" min="0.5" value={editar.nota_minima} onChange={mudar('nota_minima')} /></FormField>
              </fieldset>
              <fieldset className="grid gap-3 sm:grid-cols-4">
                <legend className="mb-1 text-sm font-semibold">A média do trimestre (MT)</legend>
                {['peso_mac', 'peso_npp', 'peso_npt'].map((k) => (
                  <FormField key={k} label={`Peso ${k.slice(5).toUpperCase()}`}><Input type="number" step="0.5" min="0" value={editar[k]} onChange={mudar(k)} /></FormField>
                ))}
                {temMotor && (
                  <FormField label="Casas decimais da MT">
                    <NativeSelect value={String(editar.casas_mt)} onChange={mudar('casas_mt', Number)}>
                      <option value="0">Unidades</option><option value="1">1 casa</option><option value="2">2 casas</option>
                    </NativeSelect>
                  </FormField>
                )}
              </fieldset>
              {temMotor && (
                <fieldset className="grid gap-3 sm:grid-cols-4">
                  <legend className="mb-1 text-sm font-semibold">A média final (MFD) e o exame</legend>
                  <FormField label="MFD" className="sm:col-span-2">
                    <NativeSelect value={editar.mfd_inteira === false ? '1' : '0'} onChange={(v) => setEditar((x) => ({ ...x, mfd_inteira: v === '0' }))}>
                      <option value="0">Arredondada às unidades</option><option value="1">Com uma casa decimal</option>
                    </NativeSelect>
                  </FormField>
                  <FormField label="Peso do exame" className="sm:col-span-2" hint={`Vazio: o da escola (${String(pesoDaEscola).replace('.', ',')}).`}>
                    <Input type="number" min="0" max="1" step="0.05" value={editar.peso_exame} onChange={mudar('peso_exame')} placeholder={String(pesoDaEscola)} />
                  </FormField>
                </fieldset>
              )}
              <fieldset className="grid gap-3 sm:grid-cols-4">
                <legend className="mb-1 text-sm font-semibold">Transitar</legend>
                <FormField label="Negativas que ainda transitam" className="sm:col-span-2"><Input type="number" min="0" max="20" value={editar.max_negativas} onChange={mudar('max_negativas')} /></FormField>
                {temMotor && (
                  <FormField label="Faltas que reprovam" className="sm:col-span-2" hint="Faltas injustificadas numa disciplina. 0: sem limite.">
                    <Input type="number" min="0" max="200" value={editar.faltas_limite} onChange={mudar('faltas_limite')} />
                  </FormField>
                )}
                {temMotor && (
                  <label className="flex items-start gap-2 text-sm sm:col-span-4">
                    <input type="checkbox" className="mt-0.5" checked={editar.nuclear_reprova !== false} onChange={(e) => setEditar((x) => ({ ...x, nuclear_reprova: e.target.checked }))} />
                    <span>Uma negativa numa disciplina nuclear não deixa transitar (as nucleares marcam-se no plano curricular).</span>
                  </label>
                )}
              </fieldset>
              {temMotor && (
                <fieldset className="grid gap-3 sm:grid-cols-4">
                  <legend className="mb-1 text-sm font-semibold">O exame de recurso</legend>
                  <FormField label="Vai a recurso quem tem até" className="sm:col-span-2" hint="Negativas no fim do ano. 0: esta classe não tem recurso.">
                    <Input type="number" min="0" max="10" value={editar.recurso_max} onChange={mudar('recurso_max')} />
                  </FormField>
                  <FormField label="A nota do recurso" className="sm:col-span-2">
                    <NativeSelect value={editar.recurso_modo || 'exame'} onChange={mudar('recurso_modo')}>
                      <option value="exame">Entra no lugar do exame</option><option value="cf">É a classificação final</option>
                    </NativeSelect>
                  </FormField>
                </fieldset>
              )}
              <label className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-sm">
                <input type="checkbox" className="mt-0.5" checked={aoCiclo} onChange={(e) => setAoCiclo(e.target.checked)} />
                <span>Gravar estas regras em todas as classes do {CICLOS[editar.ciclo] || 'mesmo ciclo'}.</span>
              </label>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditar(null)}>Voltar</Button>
                <Button type="submit">Gravar as regras</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const TRIMESTRE_VAZIO = { mac: '', npp: '', npt: '' };

/** Experimentar as regras de uma classe numa disciplina: as notas do ano, o exame, o recurso e as faltas. */
function Simulador({ classes, pesoDaEscola }) {
  const [classeId, setClasseId] = useState(classes.find((c) => c.ciclo === 'i_ciclo')?.id || classes[0].id);
  const [tri, setTri] = useState([{ ...TRIMESTRE_VAZIO }, { ...TRIMESTRE_VAZIO }, { ...TRIMESTRE_VAZIO }]);
  const [comExame, setComExame] = useState(false);
  const [nuclear, setNuclear] = useState(true);
  const [exame, setExame] = useState('');
  const [recurso, setRecurso] = useState('');
  const [faltas, setFaltas] = useState('');
  const classe = classes.find((c) => c.id === classeId) || classes[0];
  const regras = useMemo(() => regrasDaClasse(classe, pesoDaEscola), [classe, pesoDaEscola]);
  const ler = (t) => lerNota(t, regras.escala).valor;
  const d = disciplinaNoFimDoAno({
    trimestres: tri.map((t) => ({ mac: ler(t.mac), npp: ler(t.npp), npt: ler(t.npt) })),
    comExame, exame: comExame ? ler(exame) : null, recurso: ler(recurso), faltas: Number(faltas) || 0,
  }, regras);
  const res = resultadoDoAno([{ id: 'simulada', nuclear, ...d }], regras);
  const situacao = SITUACOES[res.situacao];
  const nota = (v) => <span className={v === null ? 'text-muted-foreground' : v < regras.positiva ? 'font-semibold text-red-600 dark:text-red-400' : 'font-semibold'}>{formatarNota(v)}</span>;
  const campo = (rotulo, valor, onChange) => (
    <Input aria-label={rotulo} value={valor} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className="h-9 w-16 text-center tabular-nums" />
  );

  return (
    <section aria-labelledby="simulador-titulo" className="rounded-2xl border border-border p-4">
      <h3 id="simulador-titulo" className="mb-1 flex items-center gap-2 font-semibold"><Calculator className="h-4 w-4 text-primary" aria-hidden="true" />Simulador</h3>
      <p className="mb-3 text-sm text-muted-foreground">Escreva as notas de um aluno numa disciplina e veja as contas com as regras da classe, como a pauta as fará.</p>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <FormField label="Classe" className="w-48">
          <NativeSelect value={classe.id} onChange={setClasseId}>{classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</NativeSelect>
        </FormField>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={comExame} onChange={(e) => setComExame(e.target.checked)} />Com exame</label>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={nuclear} onChange={(e) => setNuclear(e.target.checked)} />Nuclear</label>
      </div>
      <div className="overflow-x-auto">
        <table className="text-sm" aria-label="Notas do simulador">
          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
            <tr><th className="px-2 py-1 text-left">Trimestre</th><th className="px-2 py-1">MAC</th><th className="px-2 py-1">NPP</th><th className="px-2 py-1">NPT</th><th className="px-2 py-1">MT</th></tr>
          </thead>
          <tbody>
            {tri.map((t, i) => (
              <tr key={i}>
                <td className="px-2 py-1">{i + 1}.º</td>
                {['mac', 'npp', 'npt'].map((k) => (
                  <td key={k} className="px-2 py-1">{campo(`${k.toUpperCase()} do ${i + 1}.º trimestre`, t[k], (v) => setTri((x) => x.map((y, j) => (j === i ? { ...y, [k]: v } : y))))}</td>
                ))}
                <td className="px-2 py-1 text-center tabular-nums" aria-label={`MT do ${i + 1}.º trimestre`}>{nota(d.mt[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        {comExame && <FormField label="Exame">{campo('Exame', exame, setExame)}</FormField>}
        {regras.recursoMax > 0 && <FormField label="Recurso">{campo('Recurso', recurso, setRecurso)}</FormField>}
        <FormField label="Faltas injustificadas">{campo('Faltas injustificadas', faltas, setFaltas)}</FormField>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3 text-sm sm:grid-cols-5" aria-label="Resultado do simulador">
        <div><dt className="text-xs text-muted-foreground">MFD</dt><dd className="tabular-nums">{nota(d.mfd)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">CF antes do recurso</dt><dd className="tabular-nums">{nota(d.cfAntes)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">CF</dt><dd className="tabular-nums">{nota(d.cf)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Faltas</dt><dd>{d.faltasAMais ? <Pill tone="red">A mais</Pill> : 'Dentro do limite'}</dd></div>
        <div>
          <dt className="text-xs text-muted-foreground">Só com esta disciplina</dt>
          <dd><Pill tone={situacao?.tone || 'muted'}>{situacao?.label || '—'}</Pill>{res.motivo && <span className="block text-xs text-muted-foreground">{MOTIVOS[res.motivo]}</span>}{res.recurso && <span className="block text-xs text-muted-foreground">pode ir a recurso</span>}</dd>
        </div>
      </dl>
    </section>
  );
}
