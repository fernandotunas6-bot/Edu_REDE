// REDE — comunicados da escola: o feed de cada pessoa (em tempo real) e, para quem pode, o envio.
//
// O feed carrega-se na página (useComunicados), para o separador mostrar quantos há por ler mesmo
// antes de se abrir. A RLS decide o que cada pessoa lê; aqui só se mostra o que vem da base de dados.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, CheckCheck, Eye, Megaphone, Send, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { minhasDisciplinas } from '@/lib/disciplinasApi';
import {
  DESTINOS, apagarComunicado, enviarComunicado, listarComunicados, marcarComoLido, mensagemComunicados, porLer,
  prepararFeed, seguirComunicados, validarComunicado,
} from '@/lib/comunicadosApi';

const campo = 'rounded-md border border-input bg-background px-2 py-2 text-sm';
const quando = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** O feed da escola, recarregado quando chega um comunicado (Realtime) ou quando se pede. */
export function useComunicados(escolaId, userId) {
  const [estado, setEstado] = useState({ escolaId: null, lista: [], erro: '' });
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    if (!escolaId) return undefined;
    let vivo = true;
    listarComunicados(escolaId)
      .then((lista) => { if (vivo) setEstado({ escolaId, lista, erro: '' }); })
      .catch((err) => { if (vivo) setEstado({ escolaId, lista: [], erro: mensagemComunicados(err) }); });
    return () => { vivo = false; };
  }, [escolaId, versao]);

  useEffect(() => seguirComunicados(escolaId, recarregar), [escolaId, recarregar]);

  const pronto = estado.escolaId === escolaId;
  const feed = useMemo(() => (pronto ? prepararFeed(estado.lista, userId) : []), [pronto, estado.lista, userId]);
  return { feed, porLer: porLer(feed), erro: pronto ? estado.erro : '', pronto, recarregar };
}

function NovoComunicado({ escolaId, destinos, turmas, onEnviado }) {
  const vazio = { titulo: '', corpo: '', destino: destinos[0], turmaId: '', importante: false };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const [aEnviar, setAEnviar] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    const inv = validarComunicado(form);
    if (inv) { setErro(inv); return; }
    setAEnviar(true);
    try {
      await enviarComunicado(escolaId, form);
      toast.success('Comunicado enviado.');
      setForm(vazio);
      setErro('');
      onEnviado();
    } catch (err) { setErro(mensagemComunicados(err)); } finally { setAEnviar(false); }
  };

  return (
    <form onSubmit={enviar} aria-label="Novo comunicado" className="space-y-3 rounded-2xl border bg-background p-4 shadow-sm">
      <h3 className="flex items-center gap-2 font-semibold"><Megaphone className="h-4 w-4 text-primary" aria-hidden="true" /> Novo comunicado</h3>
      <Input aria-label="Título" placeholder="Reunião de encarregados" value={form.titulo} maxLength={120}
        onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
      <textarea aria-label="Mensagem" rows={4} maxLength={5000} placeholder="Escreva aqui a mensagem…"
        className={`${campo} w-full resize-y`} value={form.corpo} onChange={(e) => setForm({ ...form, corpo: e.target.value })} />
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Destino" className={campo} value={form.destino} onChange={(e) => setForm({ ...form, destino: e.target.value, turmaId: '' })}>
          {destinos.map((d) => <option key={d} value={d}>{DESTINOS[d]}</option>)}
        </select>
        {form.destino === 'turma' && (
          <select aria-label="Turma do comunicado" className={campo} value={form.turmaId} onChange={(e) => setForm({ ...form, turmaId: e.target.value })}>
            <option value="">Escolha a turma</option>
            {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        )}
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={form.importante} aria-label="Importante" onCheckedChange={(v) => setForm({ ...form, importante: v })} />
          Importante
        </label>
        <Button type="submit" className="ml-auto" disabled={aEnviar}>
          <Send className="mr-1 h-4 w-4" aria-hidden="true" />{aEnviar ? 'A enviar…' : 'Enviar'}
        </Button>
      </div>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    </form>
  );
}

function Cartao({ c, aberto, onAbrir, podeApagar, onApagar, veLeituras }) {
  return (
    <li data-comunicado={c.titulo} data-lido={c.lido ? 'sim' : 'nao'}
      className={`rounded-2xl border bg-background shadow-sm transition ${c.importante && !c.lido ? 'border-amber-400 ring-1 ring-amber-300/60' : ''}`}>
      <button type="button" className="flex w-full items-start gap-3 p-4 text-left" aria-expanded={aberto} onClick={onAbrir}>
        <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${c.lido ? 'bg-transparent' : 'bg-primary'}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            {c.importante && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                <BellRing className="h-3 w-3" aria-hidden="true" /> Importante
              </span>
            )}
            <span className={`truncate ${c.lido ? 'font-medium' : 'font-semibold'}`}>{c.titulo}</span>
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {quando(c.created_at)} · {c.destino === 'turma' ? `Turma ${c.turmas?.nome || ''}` : DESTINOS[c.destino]}
            {!c.lido && <span className="sr-only"> · por ler</span>}
          </span>
          {!aberto && <span className="mt-1 line-clamp-1 block text-sm text-muted-foreground">{c.corpo}</span>}
        </span>
      </button>
      {aberto && (
        <div className="space-y-3 px-4 pb-4 pl-9">
          <p className="whitespace-pre-line text-sm leading-relaxed">{c.corpo}</p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {veLeituras && (
              <span className="inline-flex items-center gap-1" data-leituras={c.leituras}>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" /> {c.leituras === 1 ? '1 leitura' : `${c.leituras} leituras`}
              </span>
            )}
            {podeApagar && (
              <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={onApagar}>
                <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" /> Apagar
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * podeEnviar: tem `enviar_comunicados` (qualquer destino). lecciona: professor, que envia só às suas turmas.
 * O feed vem de useComunicados, na página.
 */
export default function Comunicados({ escolaId, userId, comunicados, podeEnviar, lecciona, euDireccao, turmas }) {
  const { feed, erro, pronto, recarregar } = comunicados;
  const [aberto, setAberto] = useState(null);
  const [filtro, setFiltro] = useState('todos');
  const [minhas, setMinhas] = useState({ chave: null, ids: [] });
  const chaveMinhas = !podeEnviar && lecciona ? `${escolaId}|${userId}` : null;

  useEffect(() => {
    if (!chaveMinhas) return undefined;
    let vivo = true;
    minhasDisciplinas(userId, escolaId)
      .then((l) => { if (vivo) setMinhas({ chave: chaveMinhas, ids: [...new Set(l.map((x) => x.turma_id))] }); })
      .catch(() => { if (vivo) setMinhas({ chave: chaveMinhas, ids: [] }); });
    return () => { vivo = false; };
  }, [chaveMinhas, escolaId, userId]);

  const turmasDoEnvio = podeEnviar ? turmas : turmas.filter((t) => minhas.chave === chaveMinhas && minhas.ids.includes(t.id));
  const destinos = podeEnviar ? Object.keys(DESTINOS) : turmasDoEnvio.length ? ['turma'] : [];

  const abrir = async (c) => {
    setAberto(aberto === c.id ? null : c.id);
    if (c.lido) return;
    try { await marcarComoLido(escolaId, c.id, userId); recarregar(); } catch { /* fica por ler; tenta-se na próxima vez */ }
  };
  const marcarTodos = async () => {
    try {
      await Promise.all(feed.filter((c) => !c.lido).map((c) => marcarComoLido(escolaId, c.id, userId)));
      recarregar();
    } catch (err) { toast.error(mensagemComunicados(err)); }
  };
  const apagar = async (c) => {
    if (!window.confirm(`Apagar o comunicado «${c.titulo}»?`)) return;
    try { await apagarComunicado(c.id); toast.success('Comunicado apagado.'); recarregar(); } catch (err) { toast.error(mensagemComunicados(err)); }
  };

  const visiveis = feed.filter((c) => (filtro === 'porLer' ? !c.lido : filtro === 'importantes' ? c.importante : true));
  const nPorLer = feed.filter((c) => !c.lido).length;

  return (
    <div className="space-y-4">
      {destinos.length > 0 && <NovoComunicado escolaId={escolaId} destinos={destinos} turmas={turmasDoEnvio} onEnviado={recarregar} />}

      <div className="flex flex-wrap items-center gap-2">
        {[['todos', 'Todos'], ['porLer', `Por ler (${nPorLer})`], ['importantes', 'Importantes']].map(([k, rot]) => (
          <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}
            className={`rounded-full border px-3 py-1 text-sm transition ${filtro === k ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}>
            {rot}
          </button>
        ))}
        {nPorLer > 0 && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={marcarTodos}>
            <CheckCheck className="mr-1 h-4 w-4" aria-hidden="true" /> Marcar tudo como lido
          </Button>
        )}
      </div>

      {!pronto && <p className="text-sm text-muted-foreground" aria-busy="true">A carregar os comunicados…</p>}
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      {pronto && !erro && !visiveis.length && (
        <div className="rounded-2xl border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
          <Users className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
          {filtro === 'todos' ? 'Ainda não há comunicados.' : 'Nada aqui.'}
        </div>
      )}
      <ul className="space-y-3" aria-label="Comunicados">
        {visiveis.map((c) => (
          <Cartao key={c.id} c={c} aberto={aberto === c.id} onAbrir={() => abrir(c)}
            veLeituras={c.autor === userId || podeEnviar}
            podeApagar={euDireccao || (c.autor === userId && (podeEnviar || lecciona))} onApagar={() => apagar(c)} />
        ))}
      </ul>
    </div>
  );
}
