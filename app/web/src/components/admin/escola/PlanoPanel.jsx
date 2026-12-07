// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { DataTable, FormField, NativeSelect, Pill, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import { apagarDisciplina, guardarClasse, guardarDisciplina, guardarNoPlano, planoCurricular, tirarDoPlano } from '@/lib/escolaApi';
import { regrasDaClasse, resumoDasRegras } from '@/lib/motorDeAvaliacao';
import { Separadores, Vazio } from './escolaUi';

const CICLOS = { pre_escolar: 'Pré-escolar', primario: 'Ensino primário', i_ciclo: 'I ciclo do secundário', ii_ciclo: 'II ciclo do secundário' };

/**
 * O plano curricular: as disciplinas de cada classe (e curso), as disciplinas da escola e a escala de cada classe. Os
 * cursos têm a sua vista («Cursos do ensino médio»), que abre aqui o plano de cada um (`?curso=<id>`).
 */
export default function PlanoPanel({ referencia, perms, correr, recarregar }) {
  const [aba, setAba] = useState('plano');
  const pode = perms.escolaPedagogico;
  const [params] = useSearchParams();
  const cursoPedido = referencia.cursos.some((c) => c.id === params.get('curso')) ? params.get('curso') : '';
  return (
    <div>
      <Separadores activo={aba} onChange={setAba} itens={[
        { id: 'plano', label: 'Disciplinas por classe' }, { id: 'disciplinas', label: 'Disciplinas' },
        { id: 'classes', label: 'Classes' },
      ]} />
      {!pode && <p className="mb-3 text-xs text-muted-foreground">Só a área pedagógica muda o plano curricular.</p>}
      {aba === 'plano' && <PlanoPorClasse key={cursoPedido} referencia={referencia} pode={pode} correr={correr} cursoPedido={cursoPedido} />}
      {aba === 'disciplinas' && <Disciplinas itens={referencia.disciplinas} pode={pode} correr={correr} onMudou={recarregar} />}
      {aba === 'classes' && <Classes referencia={referencia} pode={pode} correr={correr} onMudou={recarregar} />}
    </div>
  );
}

function PlanoPorClasse({ referencia, pode, correr, cursoPedido = '' }) {
  const [plano, setPlano] = useState(null);
  // O plano de um curso abre na 10.ª classe (a primeira do II ciclo).
  const primeiraDoCurso = cursoPedido ? referencia.classes.find((c) => c.ciclo === 'ii_ciclo') : null;
  const [classeId, setClasseId] = useState((primeiraDoCurso || referencia.classes[0])?.id || '');
  const [cursoId, setCursoId] = useState(cursoPedido);
  const [novo, setNovo] = useState({ disciplina_id: '', carga_semanal: 4, com_exame: false, nuclear: false });
  const ler = useCallback(() => planoCurricular().then(setPlano).catch(() => setPlano([])), []);
  useEffect(() => { ler(); }, [ler]);
  const classe = referencia.classes.find((c) => c.id === classeId);
  const nomeDe = useMemo(() => new Map(referencia.disciplinas.map((d) => [d.id, d.nome])), [referencia.disciplinas]);
  if (!plano) return <Spinner />;

  const linhas = plano
    .filter((p) => p.classe_id === classeId && (p.curso_id || '') === cursoId)
    .sort((a, b) => a.ordem - b.ordem || String(nomeDe.get(a.disciplina_id)).localeCompare(String(nomeDe.get(b.disciplina_id)), 'pt'));
  const usadas = new Set(linhas.map((l) => l.disciplina_id));
  const gravar = async (linha, mudancas, msg = 'Plano gravado') => {
    if (await correr(() => guardarNoPlano({ ...linha, ...mudancas }), msg)) ler();
  };

  return (
    <div className="space-y-3">
      <Toolbar>
        <NativeSelect value={classeId} onChange={(v) => { setClasseId(v); setCursoId(''); }} className="w-48" aria-label="Classe">
          {referencia.classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </NativeSelect>
        {classe?.ciclo === 'ii_ciclo' && (
          <NativeSelect value={cursoId} onChange={setCursoId} className="w-64" aria-label="Curso">
            <option value="">Comum a todos os cursos</option>
            {referencia.cursos.filter((c) => c.id === cursoId || Number(c.classe_final ?? 13) >= Number(classe.ordem))
              .map((c) => <option key={c.id} value={c.id}>{c.nome}{c.activo === false ? ' (desactivado)' : ''}</option>)}
          </NativeSelect>
        )}
        <span className="text-sm text-muted-foreground">
          {linhas.length} disciplinas · {linhas.reduce((s, l) => s + Number(l.carga_semanal || 0), 0)} tempos por semana
        </span>
      </Toolbar>
      <DataTable head={['Disciplina', 'Tempos/semana', 'Exame', 'Nuclear', 'Ordem', '']} empty="Ainda não há disciplinas nesta classe.">
        {linhas.map((l) => (
          <LinhaDoPlano key={l.id} linha={l} nome={nomeDe.get(l.disciplina_id)} pode={pode} onGravar={gravar}
            onTirar={async () => { if (await correr(() => tirarDoPlano(l.id), 'Tirada do plano')) ler(); }} />
        ))}
      </DataTable>
      {pode && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await correr(() => guardarNoPlano({ ...novo, classe_id: classeId, curso_id: cursoId || null, ordem: linhas.length + 1 }), 'Disciplina juntada')) {
              setNovo((n) => ({ ...n, disciplina_id: '' }));
              ler();
            }
          }}
        >
          <FormField label="Juntar disciplina" className="min-w-[14rem] flex-1">
            <NativeSelect value={novo.disciplina_id} onChange={(v) => setNovo((n) => ({ ...n, disciplina_id: v }))} required>
              <option value="">— escolher —</option>
              {referencia.disciplinas.filter((d) => d.activa !== false && !usadas.has(d.id)).map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </NativeSelect>
          </FormField>
          <FormField label="Tempos/semana"><Input type="number" min="0" max="20" value={novo.carga_semanal} onChange={(e) => setNovo((n) => ({ ...n, carga_semanal: e.target.value }))} className="w-24" /></FormField>
          <label className="flex h-9 items-center gap-2 text-sm"><Checkbox checked={novo.com_exame} onCheckedChange={(v) => setNovo((n) => ({ ...n, com_exame: !!v }))} />Exame</label>
          <label className="flex h-9 items-center gap-2 text-sm"><Checkbox checked={novo.nuclear} onCheckedChange={(v) => setNovo((n) => ({ ...n, nuclear: !!v }))} />Nuclear</label>
          <Button type="submit"><Plus className="mr-1 h-4 w-4" />Juntar</Button>
        </form>
      )}
      <p className="text-xs text-muted-foreground">
        Exame: a classificação final junta a nota do exame (peso nas definições da escola). Nuclear: uma negativa nesta disciplina não deixa transitar.
        {classe && ` Na ${classe.nome} transita-se com até ${classe.max_negativas} negativas em disciplinas não nucleares.`}
      </p>
    </div>
  );
}

function LinhaDoPlano({ linha, nome, pode, onGravar, onTirar }) {
  const [carga, setCarga] = useState(String(linha.carga_semanal));
  const [ordem, setOrdem] = useState(String(linha.ordem));
  const mudou = carga !== String(linha.carga_semanal) || ordem !== String(linha.ordem);
  return (
    <tr>
      <td className="px-3 py-1.5 font-medium">{nome}</td>
      <td className="px-3 py-1.5"><Input type="number" min="0" max="20" value={carga} onChange={(e) => setCarga(e.target.value)} disabled={!pode} className="h-9 w-20" aria-label={`Tempos de ${nome}`} /></td>
      <td className="px-3 py-1.5"><Checkbox checked={linha.com_exame} disabled={!pode} onCheckedChange={(v) => onGravar(linha, { com_exame: !!v })} aria-label={`Exame em ${nome}`} /></td>
      <td className="px-3 py-1.5"><Checkbox checked={linha.nuclear} disabled={!pode} onCheckedChange={(v) => onGravar(linha, { nuclear: !!v })} aria-label={`${nome} nuclear`} /></td>
      <td className="px-3 py-1.5"><Input type="number" min="0" max="99" value={ordem} onChange={(e) => setOrdem(e.target.value)} disabled={!pode} className="h-9 w-20" aria-label={`Ordem de ${nome}`} /></td>
      <td className="whitespace-nowrap px-3 py-1.5 text-right">
        {pode && mudou && <Button variant="ghost" size="sm" onClick={() => onGravar(linha, { carga_semanal: carga, ordem })}><Save className="mr-1 h-3.5 w-3.5" />Gravar</Button>}
        {pode && <Button variant="ghost" size="icon" aria-label={`Tirar ${nome}`} onClick={onTirar}><Trash2 className="h-4 w-4" /></Button>}
      </td>
    </tr>
  );
}

function Disciplinas({ itens, pode, correr, onMudou }) {
  const [editar, setEditar] = useState(null);
  const [apagar, setApagar] = useState(null);
  const activo = (i) => i.activa !== false;
  const confirmarApagar = async () => {
    const out = await correr(() => apagarDisciplina(apagar.id), (r) => `${r.disciplina} apagada${r.do_plano ? ` (saiu do plano de ${r.do_plano} ${r.do_plano === 1 ? 'classe' : 'classes'})` : ''}`);
    setApagar(null);
    if (out) onMudou();
  };
  return (
    <div className="space-y-3">
      <DataTable head={['Nome', 'Sigla', 'Estado', '']} count={itens.length} empty="Sem disciplinas.">
        {itens.map((i) => (
          <tr key={i.id}>
            <td className="px-3 py-2 font-medium">{i.nome}</td>
            <td className="px-3 py-2">{i.sigla || '—'}</td>
            <td className="px-3 py-2"><Pill tone={activo(i) ? 'green' : 'muted'}>{activo(i) ? 'Activa' : 'Inactiva'}</Pill></td>
            <td className="whitespace-nowrap px-3 py-2 text-right">
              {pode && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setEditar({ ...i, activa: activo(i) })}>Editar</Button>
                  <Button variant="ghost" size="icon" aria-label={`Apagar ${i.nome}`} onClick={() => setApagar(i)}><Trash2 className="h-4 w-4" /></Button>
                </>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
      {apagar && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <span className="flex-1">
            Apagar {apagar.nome}? Sai também do plano curricular. Uma disciplina que já tem professores, horário, aulas ou notas
            não se apaga: desactive-a.
          </span>
          <Button variant="outline" size="sm" onClick={() => setApagar(null)}>Voltar</Button>
          <Button variant="destructive" size="sm" onClick={confirmarApagar}>Apagar a disciplina</Button>
        </div>
      )}
      {pode && !editar && <Button size="sm" variant="outline" onClick={() => setEditar({ nome: '', sigla: '', activa: true })}><Plus className="mr-1.5 h-4 w-4" />Nova disciplina</Button>}
      {editar && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await correr(() => guardarDisciplina(editar), 'Gravado')) { setEditar(null); onMudou(); }
          }}
        >
          <FormField label="Nome *" className="min-w-[14rem] flex-1"><Input value={editar.nome} onChange={(e) => setEditar((x) => ({ ...x, nome: e.target.value }))} required minLength={2} /></FormField>
          <FormField label="Sigla"><Input value={editar.sigla} onChange={(e) => setEditar((x) => ({ ...x, sigla: e.target.value }))} maxLength={12} className="w-28" /></FormField>
          <label className="flex h-9 items-center gap-2 text-sm">
            <Checkbox checked={editar.activa} onCheckedChange={(v) => setEditar((x) => ({ ...x, activa: !!v }))} />Activa
          </label>
          <Button type="button" variant="outline" onClick={() => setEditar(null)}>Voltar</Button>
          <Button type="submit">Gravar</Button>
        </form>
      )}
    </div>
  );
}

function Classes({ referencia, pode, correr, onMudou }) {
  const pesoDaEscola = Number(referencia.configuracao?.peso_exame ?? 0.4);
  if (!referencia.classes.length) return <Vazio>Sem classes.</Vazio>;
  const comOferta = 'na_oferta' in referencia.classes[0];
  const mudarOferta = async (c, naOferta) => {
    if (await correr(() => guardarClasse({ id: c.id, na_oferta: naOferta }), naOferta ? `${c.nome} na oferta do site` : `${c.nome} fora da oferta do site`)) onMudou();
  };
  return (
    <div className="space-y-3">
      <DataTable head={['Classe', 'Ciclo', 'Regras de avaliação', 'A escola tem esta classe']}>
        {referencia.classes.map((c) => (
          <tr key={c.id}>
            <td className="px-3 py-2 font-medium">{c.nome}</td>
            <td className="px-3 py-2 text-muted-foreground">{CICLOS[c.ciclo] || c.ciclo}</td>
            <td className="px-3 py-2 text-xs text-muted-foreground">{resumoDasRegras(regrasDaClasse(c, pesoDaEscola))}</td>
            <td className="px-3 py-2">
              {comOferta ? (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={c.na_oferta !== false} disabled={!pode} onChange={(e) => mudarOferta(c, e.target.checked)} aria-label={`A escola tem a ${c.nome}`} />
                  {c.na_oferta !== false ? 'Na oferta' : <span className="text-muted-foreground">Não temos</span>}
                </label>
              ) : '—'}
            </td>
          </tr>
        ))}
      </DataTable>
      <p className="text-xs text-muted-foreground">
        As classes que a escola tem aparecem na oferta formativa do site e no formulário de pré-inscrição. A escala, os pesos,
        o exame, as faltas e o recurso de cada classe mudam-se em <Link to="/admin?tab=escola&vista=avaliacao" className="text-primary hover:underline">Regras de avaliação</Link>.
      </p>
    </div>
  );
}
