// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarX2, ClipboardList, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable, NativeSelect, Pill, SearchBox, Spinner, Toolbar } from '@/components/admin/igreja/registryUi';
import { normalizar } from '@/lib/escola';
import { TIPOS_DE_AVISO, contarAvisos, estadoDoAviso, quandoDoAviso } from '@/lib/escolaAvisos';
import { avisosAosEncarregados, gerarAvisos } from '@/lib/escolaApi';
import { Numero } from './escolaUi';

const MAXIMO_NA_TABELA = 500;
const SEM_MIGRACAO = 'Os avisos ainda não estão na base de dados (migração 20261206150000_escola_avisos por aplicar).';

/** O que a escola avisa, como está em «Ano lectivo › Definições da escola». */
function resumoDasDefinicoes(cfg) {
  if (!cfg || !('avisos_propinas' in cfg)) return '';
  const ligados = [
    cfg.avisos_propinas && `propinas (${cfg.avisos_propinas_dias} ${cfg.avisos_propinas_dias === 1 ? 'dia' : 'dias'} antes e no dia seguinte ao vencimento)`,
    cfg.avisos_notas && 'notas publicadas',
    cfg.avisos_faltas && 'faltas do dia',
    cfg.avisos_trabalhos && 'trabalhos da sala de aula fora do prazo',
  ].filter(Boolean);
  if (!ligados.length) return 'A escola não envia avisos: estão todos desligados em «Ano lectivo › Definições da escola».';
  return `A escola avisa: ${ligados.join(', ')}. Por email, push e no sino do site${cfg.avisos_sms ? ', e por SMS' : ' (a SMS está desligada)'}.`;
}

/**
 * Os avisos aos encarregados dos últimos 30 dias: o que a escola disse, a quem, e se saiu (e por onde). A base de dados
 * escreve-os e o servidor envia-os entre as 7 h e as 21 h; a direcção pode preparar já os do dia.
 */
export default function AvisosPanel({ referencia, perms, correr }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');

  const ler = useCallback(async () => {
    try {
      setLista(await avisosAosEncarregados({ dias: 30 }));
      setErro('');
    } catch (e) {
      setErro(/escola_avisos|PGRST205|does not exist/i.test(`${e.code || ''} ${e.message || ''}`) ? SEM_MIGRACAO : e.message);
    }
  }, []);
  useEffect(() => { ler(); }, [ler]);

  const contagem = useMemo(() => contarAvisos(lista || []), [lista]);
  const visiveis = useMemo(() => {
    const q = normalizar(busca);
    return (lista || []).filter((a) => {
      if (tipo && a.tipo !== tipo) return false;
      if (estado && estadoDoAviso(a).chave !== estado) return false;
      if (!q) return true;
      return normalizar(a.aluno?.nome).includes(q) || normalizar(a.encarregado?.nome).includes(q) || normalizar(a.aluno?.numero_processo).includes(q);
    });
  }, [lista, busca, tipo, estado]);

  const preparar = async (qual) => {
    const n = await correr(() => gerarAvisos(qual), (feitos) => (Number(feitos) > 0
      ? `${feitos} ${Number(feitos) === 1 ? 'aviso novo' : 'avisos novos'} por enviar`
      : 'Nada de novo: os avisos de hoje já estavam feitos.'));
    if (n !== null) ler();
  };

  if (erro) return <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{erro}</p>;
  if (!lista) return <Spinner />;

  const definicoes = resumoDasDefinicoes(referencia.configuracao);
  return (
    <div>
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <Numero label="Últimos 30 dias" valor={contagem.total} />
        <Numero label="Por enviar" valor={contagem.por_enviar} detalhe="Saem das 7 h às 21 h" />
        <Numero label="Enviados" valor={contagem.enviado} tom="green" />
        <Numero label="Não saíram" valor={contagem.nao_saiu} tom={contagem.nao_saiu ? 'red' : undefined} detalhe={contagem.nao_saiu ? 'Sem email, conta nem SMS: ligue à família' : undefined} />
      </div>
      {definicoes && <p className="mb-4 rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm">{definicoes}</p>}
      <Toolbar>
        <SearchBox value={busca} onChange={setBusca} placeholder="Aluno, processo ou encarregado" />
        <NativeSelect value={tipo} onChange={setTipo} className="w-44" aria-label="Tipo de aviso">
          <option value="">Todos os tipos</option>
          {Object.entries(TIPOS_DE_AVISO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </NativeSelect>
        <NativeSelect value={estado} onChange={setEstado} className="w-36" aria-label="Estado do envio">
          <option value="">Todos</option>
          <option value="por_enviar">Por enviar</option>
          <option value="enviado">Enviados</option>
          <option value="nao_saiu">Não saíram</option>
        </NativeSelect>
        {perms.escolaDireccao && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => preparar('propinas')}><Wallet className="mr-1.5 h-4 w-4" />Preparar já: propinas</Button>
            <Button variant="outline" size="sm" onClick={() => preparar('faltas')}><CalendarX2 className="mr-1.5 h-4 w-4" />Preparar já: faltas de hoje</Button>
            {'avisos_trabalhos' in (referencia.configuracao || {}) && (
              <Button variant="outline" size="sm" onClick={() => preparar('trabalhos')}><ClipboardList className="mr-1.5 h-4 w-4" />Preparar já: trabalhos fora do prazo</Button>
            )}
          </div>
        )}
      </Toolbar>

      <DataTable
        head={['Quando', 'Aviso', 'Aluno', 'Encarregado', 'Envio']}
        count={visiveis.length}
        empty={lista.length ? 'Nenhum aviso com estes filtros.' : 'Ainda não houve avisos nos últimos 30 dias.'}
      >
        {visiveis.slice(0, MAXIMO_NA_TABELA).map((a) => {
          const t = TIPOS_DE_AVISO[a.tipo];
          const est = estadoDoAviso(a);
          return (
            <tr key={a.id} className="align-top hover:bg-muted/40">
              <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums text-muted-foreground">{quandoDoAviso(a.criado)}</td>
              <td className="max-w-md px-3 py-2">
                <Pill tone={t?.tom}>{t?.label || a.tipo}</Pill>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={a.texto}>{a.texto}</p>
              </td>
              <td className="px-3 py-2">
                {a.aluno?.nome || '—'}
                {a.aluno?.numero_processo && <span className="block text-xs text-muted-foreground tabular-nums">{a.aluno.numero_processo}</span>}
              </td>
              <td className="px-3 py-2">
                {a.encarregado?.nome || '—'}
                {a.encarregado?.telefone && <span className="block text-xs text-muted-foreground tabular-nums">{a.encarregado.telefone}</span>}
              </td>
              <td className="px-3 py-2">
                <Pill tone={est.tom}>{est.label}</Pill>
                <span className="mt-1 block max-w-56 text-xs text-muted-foreground">{est.detalhe}</span>
              </td>
            </tr>
          );
        })}
      </DataTable>
      {visiveis.length > MAXIMO_NA_TABELA && (
        <p className="mt-2 text-xs text-muted-foreground">Mostram-se os {MAXIMO_NA_TABELA} mais recentes. Use a pesquisa ou os filtros para ver os outros.</p>
      )}
    </div>
  );
}
