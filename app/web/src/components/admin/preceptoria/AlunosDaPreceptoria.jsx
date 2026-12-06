// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useMemo, useState } from 'react';
import { Church, Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable, FormField, NativeSelect, Pill, SearchBox, Toolbar } from '@/components/admin/igreja/registryUi';
import { useToast } from '@/hooks/use-toast';
import { downloadCsv, matchesQuery } from '@/lib/churchRegistryApi';
import { nomeDaTurma } from '@/lib/escola';
import { filtrarAlunos, igrejaDoAluno, mudarIgrejaDoAluno, situacaoDaIgreja } from '@/lib/preceptoria';

/** A escolha da igreja de um ou mais alunos: uma do registo, o nome de outra, ou nenhuma. */
function EscolherIgreja({ alvo, reg, idx, onFechar, onGravado }) {
  const { toast } = useToast();
  const um = alvo.length === 1 ? alvo[0] : null;
  // Quem ainda não tem igreja começa na escolha do registo (o mais comum).
  const [modo, setModo] = useState(um && situacaoDaIgreja(um) !== 'sem' ? situacaoDaIgreja(um) : 'registo');
  const [igreja, setIgreja] = useState(um?.igreja_id || '');
  const [outra, setOutra] = useState(um?.igreja_outra || '');
  const [procura, setProcura] = useState('');
  const [aGravar, setAGravar] = useState(false);

  // As igrejas activas (e a que o aluno já tem), pela procura: número, nome, distrito ou campo.
  const opcoes = useMemo(() => reg.churches
    .filter((c) => c.active || c.id === igreja)
    .filter((c) => !procura || matchesQuery(`${c.cn || ''} ${c.name} ${idx.districtName(c.district_id)} ${idx.fieldName(c.field_id)}`, procura))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt')), [reg.churches, idx, procura, igreja]);

  const gravar = async () => {
    if (modo === 'registo' && !igreja) {
      toast({ variant: 'destructive', title: 'Escolha a igreja.' });
      return;
    }
    if (modo === 'outra' && !outra.trim()) {
      toast({ variant: 'destructive', title: 'Escreva o nome da igreja.' });
      return;
    }
    setAGravar(true);
    let feitos = 0;
    try {
      for (const a of alvo) {
        await mudarIgrejaDoAluno(a.id, modo === 'registo' ? { igrejaId: igreja } : { outra: modo === 'outra' ? outra : '' });
        feitos += 1;
      }
      toast({ title: alvo.length === 1 ? 'Igreja guardada.' : `Igreja guardada em ${feitos} alunos.` });
      onGravado();
    } catch (err) {
      toast({ variant: 'destructive', title: feitos ? `Guardada em ${feitos} de ${alvo.length}; depois falhou` : 'Não foi possível', description: err.message });
      if (feitos) onGravado();
    } finally {
      setAGravar(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !aGravar && onFechar()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{um ? `A igreja de ${um.nome}` : `A igreja de ${alvo.length} alunos`}</DialogTitle>
          <DialogDescription>
            {um ? 'Escolha uma igreja do registo, ou escreva o nome de outra que não está lá.' : 'A mesma igreja para todos os alunos escolhidos.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Igreja">
            <NativeSelect value={modo} onChange={setModo}>
              <option value="registo">Uma igreja do registo</option>
              <option value="outra">Outra igreja (fora do registo)</option>
              <option value="sem">Sem igreja</option>
            </NativeSelect>
          </FormField>
          {modo === 'registo' && (
            <>
              <SearchBox value={procura} onChange={setProcura} placeholder="Procurar a igreja, o distrito ou o campo…" />
              <FormField label={`Igreja do registo (${opcoes.length})`} hint={reg.churches.length ? '' : 'O registo ainda não tem igrejas: acrescente-as em «Igrejas» ou «Importar».'}>
                <NativeSelect value={igreja} onChange={setIgreja} size={Math.min(8, Math.max(2, opcoes.length + 1))} className="h-auto sm:h-auto">
                  <option value="">—</option>
                  {opcoes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.district_id ? ` · ${idx.districtName(c.district_id)}` : ''}{c.cn ? ` (${c.cn})` : ''}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </>
          )}
          {modo === 'outra' && (
            <FormField label="Nome da igreja" hint="Como a família a chama (ex.: Igreja Adventista do Bairro Fátima, ou outra denominação).">
              <Input value={outra} onChange={(e) => setOutra(e.target.value)} maxLength={120} />
            </FormField>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={aGravar}>Cancelar</Button>
          <Button onClick={gravar} disabled={aGravar}>{aGravar && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Os alunos na Preceptoria: a turma do ano activo e a igreja de cada um, com filtros (igreja, turma, estado) e a
 * escolha da igreja, um a um ou de vários de uma vez.
 */
export default function AlunosDaPreceptoria({ alunos, erro, reg, idx, filtroInicial = {}, onMudou }) {
  const [texto, setTexto] = useState('');
  const [igreja, setIgreja] = useState(filtroInicial.igreja || '');
  const [turma, setTurma] = useState(filtroInicial.turma || '');
  const [estado, setEstado] = useState('activo');
  const [escolhidos, setEscolhidos] = useState(() => new Set());
  const [alvo, setAlvo] = useState(null);

  const turmas = useMemo(() => {
    const m = new Map();
    for (const a of alunos) if (a.turma?.id) m.set(a.turma.id, a.turma);
    return [...m.values()].sort((x, y) => (x.ordem ?? 0) - (y.ordem ?? 0) || String(x.nome).localeCompare(String(y.nome), 'pt'));
  }, [alunos]);
  const igrejasComAlunos = useMemo(() => {
    const ids = new Set(alunos.map((a) => a.igreja_id).filter(Boolean));
    return reg.churches.filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  }, [alunos, reg.churches]);
  const linhas = useMemo(() => filtrarAlunos(alunos, idx, { texto, igreja, turma, estado }), [alunos, idx, texto, igreja, turma, estado]);

  if (erro) return <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;

  const todosEscolhidos = linhas.length > 0 && linhas.every((a) => escolhidos.has(a.id));
  const alternar = (id) => setEscolhidos((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const alternarTodos = () => setEscolhidos(todosEscolhidos ? new Set() : new Set(linhas.map((a) => a.id)));
  const distritoDe = (a) => idx.districtName(idx.churchesById.get(a.igreja_id)?.district_id);
  const campoDe = (a) => idx.fieldName(idx.churchesById.get(a.igreja_id)?.field_id);

  const exportar = () => downloadCsv('alunos-por-igreja', ['Processo', 'Aluno', 'Sexo', 'Turma', 'Igreja', 'Distrito', 'Campo', 'Estado'],
    linhas.map((a) => [a.numero_processo, a.nome, a.sexo || '', nomeDaTurma(a.turma),
      igrejaDoAluno(a, idx), distritoDe(a), campoDe(a), a.estado]));

  return (
    <div>
      <Toolbar>
        <SearchBox value={texto} onChange={setTexto} placeholder="Aluno, processo, turma ou igreja…" />
        <NativeSelect value={igreja} onChange={setIgreja} className="w-auto max-w-60" aria-label="Igreja">
          <option value="">Todas as igrejas</option>
          <option value="__sem">Sem igreja</option>
          <option value="__outra">Outra igreja (fora do registo)</option>
          {igrejasComAlunos.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </NativeSelect>
        <NativeSelect value={turma} onChange={setTurma} className="w-auto max-w-52" aria-label="Turma">
          <option value="">Todas as turmas</option>
          {turmas.map((t) => <option key={t.id} value={t.id}>{nomeDaTurma(t)}</option>)}
        </NativeSelect>
        <NativeSelect value={estado} onChange={setEstado} className="w-auto" aria-label="Estado">
          <option value="activo">Activos</option>
          <option value="">Todos</option>
        </NativeSelect>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={exportar}><Download className="mr-1.5 h-4 w-4" />Excel</Button>
          {escolhidos.size > 0 && (
            <Button size="sm" onClick={() => setAlvo(alunos.filter((a) => escolhidos.has(a.id)))}>
              <Church className="mr-1.5 h-4 w-4" />Igreja dos {escolhidos.size} escolhidos
            </Button>
          )}
        </div>
      </Toolbar>

      <DataTable
        head={[
          <Checkbox key="todos" checked={todosEscolhidos} onCheckedChange={alternarTodos} aria-label="Escolher todos os alunos da lista" />,
          'Processo', 'Aluno', 'Turma', 'Igreja', '',
        ]}
        count={linhas.length}
        empty={alunos.length ? 'Nenhum aluno com estes filtros.' : 'Ainda não há alunos na escola.'}
      >
        {linhas.map((a) => {
          const situacao = situacaoDaIgreja(a);
          return (
            <tr key={a.id} className={a.estado === 'activo' ? '' : 'opacity-60'}>
              <td className="px-3 py-2"><Checkbox checked={escolhidos.has(a.id)} onCheckedChange={() => alternar(a.id)} aria-label={`Escolher ${a.nome}`} /></td>
              <td className="px-3 py-2 tabular-nums text-muted-foreground">{a.numero_processo}</td>
              <td className="px-3 py-2 font-medium">{a.nome}</td>
              <td className="px-3 py-2">{a.turma ? nomeDaTurma(a.turma) : <span className="text-muted-foreground">sem matrícula</span>}</td>
              <td className="px-3 py-2">
                {situacao === 'sem' ? <Pill tone="amber">sem igreja</Pill> : (
                  <span>
                    {igrejaDoAluno(a, idx)}
                    {situacao === 'registo' && distritoDe(a) && <span className="block text-xs text-muted-foreground">{distritoDe(a)}</span>}
                    {situacao === 'outra' && <span className="block text-xs text-muted-foreground">fora do registo</span>}
                  </span>
                )}
              </td>
              <td className="px-3 py-2 text-right">
                <Button variant="ghost" size="sm" onClick={() => setAlvo([a])}><Church className="mr-1.5 h-4 w-4" />Mudar</Button>
              </td>
            </tr>
          );
        })}
      </DataTable>

      {alvo && (
        <EscolherIgreja
          alvo={alvo}
          reg={reg}
          idx={idx}
          onFechar={() => setAlvo(null)}
          onGravado={() => { setAlvo(null); setEscolhidos(new Set()); onMudou(); }}
        />
      )}
    </div>
  );
}
