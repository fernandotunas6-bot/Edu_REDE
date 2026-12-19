// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, Toolbar } from '@/components/admin/igreja/registryUi';
import { TIPOS_DE_SALA } from '@/lib/escola';
import { apagarSala, cargasHorarias, guardarSala } from '@/lib/escolaApi';
import { Vazio } from './escolaUi';

const SALA_NOVA = { nome: '', tipo: 'sala', capacidade: 40, escola_id: '', activa: true, observacoes: '' };

/**
 * As salas da escola (docs/GESTAO-ESCOLAR.md §20): de aula, laboratórios, informática, ginásio… com os lugares e o
 * campus. Cada turma tem a sua sala habitual e cada tempo do horário a sua sala; a base de dados não deixa pôr duas
 * aulas na mesma sala à mesma hora. Aqui vê-se também a ocupação no ano escolhido e as turmas que não cabem na sala.
 * As salas seguem para o KanGest Escola com a sincronização.
 */
export default function SalasPanel({ referencia, ano, perms, correr, recarregar }) {
  const [editar, setEditar] = useState(null);
  const [tipo, setTipo] = useState('');
  const [ocupacao, setOcupacao] = useState(new Map());
  const pode = perms.escolaSecretaria || perms.escolaPedagogico || perms.escolaDireccao;
  const lista = referencia.salas || [];
  const escolas = referencia.escolas.filter((e) => e.active !== false);
  const nomeDoCampus = useMemo(() => new Map(referencia.escolas.map((e) => [e.id, e.name])), [referencia.escolas]);

  useEffect(() => {
    if (!ano) return undefined;
    let vivo = true;
    cargasHorarias(ano.id)
      .then((r) => { if (vivo) setOcupacao(new Map((r?.salas || []).map((s) => [s.id, s]))); })
      .catch(() => { if (vivo) setOcupacao(new Map()); });
    return () => { vivo = false; };
  }, [ano, referencia.salas]);

  const visiveis = lista.filter((s) => !tipo || s.tipo === tipo);
  const lugares = lista.filter((s) => s.activa).reduce((n, s) => n + Number(s.capacidade || 0), 0);

  return (
    <div className="space-y-3">
      <Toolbar>
        <span className="text-sm text-muted-foreground">{lista.filter((s) => s.activa).length} salas activas · {lugares} lugares</span>
        <NativeSelect value={tipo} onChange={setTipo} className="w-48" aria-label="Tipo de sala">
          <option value="">Todos os tipos</option>
          {Object.entries(TIPOS_DE_SALA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </NativeSelect>
        {pode && <Button size="sm" className="ml-auto" onClick={() => setEditar(SALA_NOVA)}><Plus className="mr-1.5 h-4 w-4" />Nova sala</Button>}
      </Toolbar>
      {!lista.length ? (
        <Vazio>Ainda não há salas. Crie-as aqui, e escolha depois a sala de cada turma e de cada tempo do horário.</Vazio>
      ) : (
        <DataTable head={['Sala', 'Tipo', 'Lugares', ...(escolas.length > 1 ? ['Campus'] : []), ano ? `Turmas em ${ano.nome}` : 'Turmas', 'Tempos/semana', '']} count={visiveis.length}>
          {visiveis.map((s) => {
            const o = ocupacao.get(s.id);
            return (
              <tr key={s.id} className={s.activa ? 'hover:bg-muted/40' : 'opacity-60 hover:bg-muted/40'}>
                <td className="px-3 py-2">
                  <span className="font-medium">{s.nome}</span>
                  {!s.activa && <span className="ml-2"><Pill tone="muted">Desactivada</Pill></span>}
                  {s.observacoes && <span className="block text-xs text-muted-foreground">{s.observacoes}</span>}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{TIPOS_DE_SALA[s.tipo] || s.tipo}</td>
                <td className="px-3 py-2 tabular-nums">{s.capacidade}</td>
                {escolas.length > 1 && <td className="px-3 py-2">{nomeDoCampus.get(s.escola_id) || '—'}</td>}
                <td className="px-3 py-2">
                  {o?.turmas?.length ? (
                    <span className="flex flex-wrap gap-1">
                      {o.turmas.map((t) => (
                        <Pill key={t.id} tone={t.nao_cabe ? 'red' : 'muted'}>
                          {t.nome}{t.nao_cabe ? ` · ${Math.max(t.alunos, t.capacidade)} não cabem em ${s.capacidade}` : ''}
                        </Pill>
                      ))}
                    </span>
                  ) : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-3 py-2 tabular-nums">{o ? o.ocupados : '—'}</td>
                <td className="px-3 py-2 text-right">{pode && <Button variant="ghost" size="sm" onClick={() => setEditar(s)}>Editar</Button>}</td>
              </tr>
            );
          })}
        </DataTable>
      )}
      <p className="text-xs text-muted-foreground">
        Tempos/semana: quantos tempos do horário do ano já estão marcados nesta sala. Uma turma a vermelho tem mais alunos
        (ou mais lugares) do que a sala tem.
      </p>
      {editar && (
        <FormDaSala inicial={editar} escolas={escolas} correr={correr}
          onFeito={() => { setEditar(null); recarregar(); }} onFechar={() => setEditar(null)} />
      )}
    </div>
  );
}

function FormDaSala({ inicial, escolas, correr, onFeito, onFechar }) {
  const [f, setF] = useState({ ...inicial, escola_id: inicial.escola_id || '' });
  const [confirmar, setConfirmar] = useState(false);
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const gravar = async (e) => {
    e.preventDefault();
    if (await correr(() => guardarSala(f), f.id ? 'Sala gravada' : 'Sala criada')) onFeito();
  };
  const apagar = async () => {
    if (await correr(() => apagarSala(f.id), `Sala ${f.nome} apagada`)) onFeito();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{f.id ? inicial.nome : 'Nova sala'}</DialogTitle>
          <DialogDescription>O nome é o que aparece no horário, no formulário da turma e no KanGest.</DialogDescription>
        </DialogHeader>
        {confirmar ? (
          <>
            <p className="text-sm">
              Apagar a sala {f.nome}? As turmas e os tempos do horário que a tinham ficam sem sala escolhida (o nome escrito
              fica). Para deixar de a usar sem perder nada, desactive-a.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmar(false)}>Voltar</Button>
              <Button variant="destructive" onClick={apagar}>Apagar a sala</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={gravar} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Nome *" hint="Ex.: Sala 12, Lab. de Química"><Input value={f.nome} onChange={mudar('nome')} required maxLength={40} /></FormField>
              <FormField label="Tipo">
                <NativeSelect value={f.tipo} onChange={mudar('tipo')}>
                  {Object.entries(TIPOS_DE_SALA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </NativeSelect>
              </FormField>
              <FormField label="Lugares"><Input type="number" min="1" max="300" value={f.capacidade} onChange={mudar('capacidade')} required /></FormField>
              {escolas.length > 1 && (
                <FormField label="Campus">
                  <NativeSelect value={f.escola_id} onChange={mudar('escola_id')}>
                    <option value="">—</option>
                    {escolas.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </NativeSelect>
                </FormField>
              )}
              <FormField label="Observações" className="sm:col-span-2" hint="Ex.: tem projector; 2.º andar">
                <Input value={f.observacoes} onChange={mudar('observacoes')} maxLength={300} />
              </FormField>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={f.activa} onCheckedChange={(v) => setF((x) => ({ ...x, activa: !!v }))} />Activa (aparece para escolher)
              </label>
            </div>
            <DialogFooter className="gap-2 sm:justify-between">
              {f.id ? (
                <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmar(true)}><Trash2 className="mr-1.5 h-4 w-4" />Apagar</Button>
              ) : <span />}
              <Button type="submit">{f.id ? 'Gravar' : 'Criar sala'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
