import { describe, expect, it, vi } from 'vitest';
import { enviarComunicado, mensagemComunicados, porLer, prepararFeed, seguirComunicados, validarComunicado } from './comunicadosApi';

function cliente(resposta = { data: { id: 'c1' }, error: null }) {
  const chamadas = [];
  const cadeia = new Proxy({}, {
    get(_, nome) {
      if (nome === 'then') return (res) => res(resposta);
      return (...args) => { chamadas.push([nome, ...args]); return cadeia; };
    },
  });
  return { from: (t) => { chamadas.push(['from', t]); return cadeia; }, chamadas };
}

describe('comunicados', () => {
  it('valida título, mensagem, destino e turma', () => {
    expect(validarComunicado({ titulo: 'Reunião', corpo: 'Sexta às 15h', destino: 'familias' })).toBeNull();
    expect(validarComunicado({ titulo: 'Re', corpo: 'x', destino: 'escola' })).toMatch(/título/);
    expect(validarComunicado({ titulo: 'Reunião', corpo: ' ', destino: 'escola' })).toMatch(/mensagem/);
    expect(validarComunicado({ titulo: 'Reunião', corpo: 'x', destino: 'todos' })).toMatch(/destina/);
    expect(validarComunicado({ titulo: 'Reunião', corpo: 'x', destino: 'turma' })).toMatch(/turma/);
  });

  it('o feed põe primeiro os importantes por ler e marca o que a pessoa já leu', () => {
    const feed = prepararFeed([
      { id: 'a', created_at: '2026-12-03', importante: false, comunicado_leituras: [] },
      { id: 'b', created_at: '2026-12-01', importante: true, comunicado_leituras: [] },
      { id: 'c', created_at: '2026-12-02', importante: true, comunicado_leituras: [{ user_id: 'u' }, { user_id: 'v' }] },
      { id: 'd', created_at: '2026-12-04', importante: false, autor: 'u', comunicado_leituras: [] },
    ], 'u');
    expect(feed.map((c) => c.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(feed.find((c) => c.id === 'c')).toMatchObject({ lido: true, leituras: 2 });
    expect(feed.find((c) => c.id === 'd').lido).toBe(true);
    expect(porLer(feed)).toBe(2);
  });

  it('enviar só leva a turma quando o destino é a turma', async () => {
    const c = cliente();
    await enviarComunicado('e1', { titulo: ' Aviso ', corpo: ' Texto ', destino: 'familias', turmaId: 't1', importante: 1 }, c);
    expect(c.chamadas.find(([n]) => n === 'insert')[1])
      .toEqual({ escola_id: 'e1', titulo: 'Aviso', corpo: 'Texto', destino: 'familias', turma_id: null, importante: true });
  });

  it('seguir abre um canal da escola e devolve quem o fecha', () => {
    const on = vi.fn(function on() { return this; });
    const canal = { on, subscribe: vi.fn(() => canal) };
    const client = { channel: vi.fn(() => canal), removeChannel: vi.fn() };
    const parar = seguirComunicados('e1', () => {}, client);
    expect(client.channel).toHaveBeenCalledWith('comunicados:e1');
    expect(on.mock.calls[0][1]).toMatchObject({ table: 'comunicados', filter: 'escola_id=eq.e1' });
    parar();
    expect(client.removeChannel).toHaveBeenCalledWith(canal);
    expect(seguirComunicados(null, () => {}, client)).toBeTypeOf('function');
  });

  it('mensagens de erro', () => {
    expect(mensagemComunicados({ message: 'new row violates row-level security policy' })).toMatch(/permissão/);
    expect(mensagemComunicados({ message: 'violates check constraint "comunicados_titulo_check"' })).toMatch(/título/);
  });
});
