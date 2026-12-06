// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookMarked, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DataTable, FormField, NativeSelect, Pill, Spinner } from '@/components/admin/igreja/registryUi';
import { TIPOS_DE_CURSO, classesDoCurso } from '@/lib/escola';
import { apagarCurso, guardarCurso, professores as lerProfessores, resumoDosCursos } from '@/lib/escolaApi';
import { Numero } from './escolaUi';

const NOVO = { nome: '', sigla: '', tipo: 'geral', classe_final: 12, coordenador_id: '', vagas: '', ordem: 0, descricao: '', saidas: '', activo: true };

/**
 * Os cursos do ensino médio (o II ciclo do ensino secundário, migração 20261210090000_cursos_do_ensino_medio): criar,
 * mudar, desactivar e apagar, com o tipo, as classes, a coordenação, as vagas e o que o site mostra na oferta
 * formativa. Muda-os a área pedagógica; a secretaria e a direcção vêem-nos. Cada curso tem o seu plano de disciplinas
 * em «Plano curricular».
 */
export default function CursosPanel({ referencia, ano, perms, correr, recarregar }) {
  const pode = perms.escolaPedagogico;
  const cursos = useMemo(
    () => [...referencia.cursos].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || a.nome.localeCompare(b.nome, 'pt')),
    [referencia.cursos],
  );
  const [resumo, setResumo] = useState(null);
  const [profs, setProfs] = useState([]);
  const [editar, setEditar] = useState(null);
  const [apagar, setApagar] = useState(null);

  const lerResumo = useCallback(() => resumoDosCursos(ano?.id)
    .then((r) => setResumo(Object.fromEntries((r || []).map((x) => [x.curso_id, x]))))
    .catch(() => setResumo({})), [ano?.id]);
  useEffect(() => { lerResumo(); }, [lerResumo, referencia.cursos]);
  useEffect(() => { lerProfessores().then(setProfs).catch(() => setProfs([])); }, []);
  const nomeDoProfessor = useMemo(() => new Map(profs.map((p) => [p.id, p.nome])), [profs]);

  if (!resumo) return <Spinner />;
  const activos = cursos.filter((c) => c.activo !== false);
  const total = (k) => cursos.reduce((s, c) => s + Number(resumo[c.id]?.[k] || 0), 0);

  const gravar = async (e) => {
    e.preventDefault();
    if (await correr(() => guardarCurso(editar), editar.id ? `${editar.nome.trim()} gravado` : `Curso ${editar.nome.trim()} criado`, { recarregarReferencia: true })) {
      setEditar(null);
    }
  };
  const confirmarApagar = async () => {
    const out = await correr(() => apagarCurso(apagar.id), (r) => (r?.disciplinas_do_plano
      ? `Curso apagado, com ${r.disciplinas_do_plano} ${r.disciplinas_do_plano === 1 ? 'disciplina' : 'disciplinas'} do plano`
      : 'Curso apagado'), { recarregarReferencia: true });
    if (out) setApagar(null);
  };

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Os cursos do II ciclo do ensino secundário. O ensino geral vai da 10.ª à 12.ª classe; o técnico-profissional e a
        formação de professores vão até à 13.ª. Os cursos activos aparecem na oferta formativa do site e no formulário de
        pré-inscrição; as disciplinas de cada um escolhem-se no plano curricular.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero label="Cursos activos" valor={String(activos.length)} detalhe={cursos.length > activos.length ? `${cursos.length - activos.length} desactivados` : ''} />
        <Numero label={`Turmas${ano ? ` em ${ano.nome}` : ''}`} valor={String(total('turmas'))} />
        <Numero label={`Alunos${ano ? ` em ${ano.nome}` : ''}`} valor={String(total('alunos'))} />
        <Numero label="Pré-inscrições por tratar" valor={String(total('pre_inscricoes'))} />
      </div>

      <DataTable head={['Curso', 'Tipo', 'Classes', 'Coordenação', 'Turmas', 'Alunos', 'Plano', 'Estado', '']} count={cursos.length}
        empty="Ainda não há cursos. Sem cursos, as turmas do II ciclo têm um plano comum a todas.">
        {cursos.map((c) => {
          const r = resumo[c.id] || {};
          const tipo = TIPOS_DE_CURSO[c.tipo] || TIPOS_DE_CURSO.geral;
          return (
            <tr key={c.id} className={c.activo === false ? 'opacity-70' : ''}>
              <td className="px-3 py-2">
                <p className="font-medium">{c.nome}</p>
                {c.sigla && <p className="text-xs text-muted-foreground">{c.sigla}</p>}
              </td>
              <td className="px-3 py-2"><Pill tone={tipo.tone}>{tipo.label}</Pill></td>
              <td className="whitespace-nowrap px-3 py-2 text-sm">{classesDoCurso(c)}</td>
              <td className="px-3 py-2 text-sm">{c.coordenador_id ? nomeDoProfessor.get(c.coordenador_id) || '…' : <span className="text-muted-foreground">—</span>}</td>
              <td className="px-3 py-2 tabular-nums">{r.turmas ?? 0}</td>
              <td className="px-3 py-2 tabular-nums">{r.alunos ?? 0}{c.vagas ? <span className="text-xs text-muted-foreground"> · {c.vagas} vagas</span> : null}</td>
              <td className="px-3 py-2 tabular-nums">
                <Link to={`/admin?tab=escola&vista=plano&curso=${c.id}`} className="text-primary hover:underline"
                  aria-label={`O plano de ${c.nome}: ${r.disciplinas ?? 0} disciplinas`}>
                  {r.disciplinas ?? 0} {Number(r.disciplinas) === 1 ? 'disciplina' : 'disciplinas'}
                </Link>
              </td>
              <td className="px-3 py-2">
                <Pill tone={c.activo === false ? 'muted' : 'green'}>{c.activo === false ? 'Desactivado' : 'Activo'}</Pill>
                {r.pre_inscricoes > 0 && <span className="ml-1"><Pill tone="amber">{r.pre_inscricoes} pré-inscr.</Pill></span>}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right">
                {pode && (
                  <>
                    <Button variant="ghost" size="icon" aria-label={`Editar ${c.nome}`}
                      onClick={() => setEditar({ ...NOVO, ...c, vagas: c.vagas ?? '', coordenador_id: c.coordenador_id || '', activo: c.activo !== false })}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Apagar ${c.nome}`} onClick={() => setApagar({ ...c, resumo: r })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>
      {pode
        ? <Button size="sm" onClick={() => setEditar({ ...NOVO, ordem: cursos.length + 1 })}><Plus className="mr-1.5 h-4 w-4" />Novo curso</Button>
        : <p className="text-xs text-muted-foreground">Só a área pedagógica cria, muda e apaga os cursos.</p>}

      <Dialog open={!!editar} onOpenChange={(o) => !o && setEditar(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {editar && (
            <form onSubmit={gravar} className="space-y-3">
              <DialogHeader>
                <DialogTitle>{editar.id ? `Editar ${editar.nome}` : 'Novo curso'}</DialogTitle>
                <DialogDescription>O que se escreve em «No site» aparece na oferta formativa, quando o curso está activo.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 sm:grid-cols-4">
                <FormField label="Nome do curso *" className="sm:col-span-3">
                  <Input value={editar.nome} onChange={(e) => setEditar((x) => ({ ...x, nome: e.target.value }))} required minLength={3} maxLength={120} />
                </FormField>
                <FormField label="Sigla">
                  <Input value={editar.sigla} onChange={(e) => setEditar((x) => ({ ...x, sigla: e.target.value }))} maxLength={12} />
                </FormField>
                <FormField label="Tipo" className="sm:col-span-2">
                  <NativeSelect value={editar.tipo}
                    onChange={(v) => setEditar((x) => ({ ...x, tipo: v, classe_final: TIPOS_DE_CURSO[v]?.classeFinal ?? x.classe_final }))}>
                    {Object.entries(TIPOS_DE_CURSO).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
                  </NativeSelect>
                </FormField>
                <FormField label="Vai até à" className="sm:col-span-2">
                  <NativeSelect value={String(editar.classe_final)} onChange={(v) => setEditar((x) => ({ ...x, classe_final: Number(v) }))}>
                    <option value="12">12.ª classe</option>
                    <option value="13">13.ª classe</option>
                  </NativeSelect>
                </FormField>
                <FormField label="Coordenação" className="sm:col-span-2">
                  <NativeSelect value={editar.coordenador_id} onChange={(v) => setEditar((x) => ({ ...x, coordenador_id: v }))}>
                    <option value="">— sem coordenação —</option>
                    {profs.filter((p) => p.activo !== false || p.id === editar.coordenador_id).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </NativeSelect>
                </FormField>
                <FormField label="Vagas na 10.ª classe" hint="Por ano. Vazio: sem número.">
                  <Input type="number" min="1" max="2000" value={editar.vagas} onChange={(e) => setEditar((x) => ({ ...x, vagas: e.target.value }))} />
                </FormField>
                <FormField label="Ordem no site">
                  <Input type="number" min="0" max="99" value={editar.ordem} onChange={(e) => setEditar((x) => ({ ...x, ordem: e.target.value }))} />
                </FormField>
              </div>
              <fieldset className="space-y-3 rounded-xl border border-border p-3">
                <legend className="px-1 text-sm font-semibold">No site</legend>
                <FormField label="Descrição" hint="Para quem é o curso e o que se aprende.">
                  <Textarea value={editar.descricao} onChange={(e) => setEditar((x) => ({ ...x, descricao: e.target.value }))} rows={3} maxLength={2000} />
                </FormField>
                <FormField label="Saídas" hint="Os cursos superiores e as profissões a que dá acesso.">
                  <Textarea value={editar.saidas} onChange={(e) => setEditar((x) => ({ ...x, saidas: e.target.value }))} rows={2} maxLength={1000} />
                </FormField>
              </fieldset>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={editar.activo} onCheckedChange={(v) => setEditar((x) => ({ ...x, activo: !!v }))} className="mt-0.5" />
                <span><strong>Activo.</strong> A escola tem o curso: aparece na oferta formativa e aceita pré-inscrições. Desactivado, as turmas e o percurso dos alunos ficam.</span>
              </label>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditar(null)}>Voltar</Button>
                <Button type="submit">{editar.id ? 'Gravar' : 'Criar o curso'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!apagar} onOpenChange={(o) => !o && setApagar(null)}>
        <DialogContent className="max-w-md">
          {apagar && (
            <>
              <DialogHeader>
                <DialogTitle>Apagar {apagar.nome}?</DialogTitle>
                <DialogDescription>
                  {apagar.resumo?.turmas_todas > 0
                    ? `Este curso tem ${apagar.resumo.turmas_todas} ${apagar.resumo.turmas_todas === 1 ? 'turma' : 'turmas'}: não se apaga, para não perder as turmas e o percurso dos alunos. Desactive-o.`
                    : `Sai da oferta formativa${apagar.resumo?.disciplinas ? `, com as ${apagar.resumo.disciplinas} disciplinas do plano dele` : ''}. Não se desfaz.`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setApagar(null)}>Voltar</Button>
                {apagar.resumo?.turmas_todas > 0 ? (
                  <Button onClick={async () => {
                    if (await correr(() => guardarCurso({ ...apagar, activo: false }), `${apagar.nome} desactivado`, { recarregarReferencia: true })) setApagar(null);
                  }}>Desactivar</Button>
                ) : (
                  <Button variant="destructive" onClick={confirmarApagar}>Apagar o curso</Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {cursos.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
          As turmas de cada curso criam-se em «Turmas e professores», escolhendo a classe e o curso.
        </p>
      )}
    </div>
  );
}
