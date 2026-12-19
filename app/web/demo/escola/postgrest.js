// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Um PostgREST pequeno sobre o PGlite, para a demonstração (ver base.js): responde aos pedidos que o supabase-js faz
// às tabelas e às funções da escola com SQL na base que corre no navegador, como a conta que entrou (as regras RLS e
// as funções escola_* são as das migrações). Cobre o que o painel usa:
//
//   GET    /rest/v1/<tabela>?select=*,classe:classes(*),presencas(estado)&coluna=eq.x&order=a.desc&limit=…&offset=…
//          (embutidos muitos-para-um e um-para-muitos, !inner, filtros nos embutidos, eq neq gt gte lt lte like ilike
//          is in, not.…, a resposta como objecto com Accept: application/vnd.pgrst.object+json)
//   POST   /rest/v1/<tabela>  (inserir, e upsert com on_conflict e Prefer: resolution=merge-duplicates)
//   PATCH  /rest/v1/<tabela>?filtros   DELETE /rest/v1/<tabela>?filtros   (Prefer: return=representation)
//   POST   /rest/v1/rpc/<função>  (os argumentos pelo nome, com os tipos da função)
//
// Também corre no Node (scripts/pglite/demonstracao.mjs testa-o com as migrações reais).

const id = (nome) => `"${String(nome).replace(/"/g, '""')}"`;

/** O que a base tem: as colunas (com o tipo) de cada tabela, as chaves estrangeiras e as funções públicas. */
export async function lerCatalogo(db) {
  const colunas = new Map();
  const cols = await db.query(`
    select c.relname as tabela, a.attname as coluna, format_type(a.atttypid, a.atttypmod) as tipo
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'p') and a.attnum > 0 and not a.attisdropped`);
  for (const r of cols.rows) {
    if (!colunas.has(r.tabela)) colunas.set(r.tabela, new Map());
    colunas.get(r.tabela).set(r.coluna, r.tipo);
  }
  const fks = (await db.query(`
    select c.conname as nome, cl.relname as de, fcl.relname as para,
      array(select a.attname from unnest(c.conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by k.i)::text[] as cols,
      array(select a.attname from unnest(c.confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n order by k.i)::text[] as refs
    from pg_constraint c join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
    join pg_class fcl on fcl.oid = c.confrelid join pg_namespace fn on fn.oid = fcl.relnamespace
    where c.contype = 'f' and n.nspname = 'public' and fn.nspname = 'public'`)).rows;
  const funcoes = new Map();
  const fs = await db.query(`
    select p.proname as nome, p.proargnames as nomes, p.proargmodes::text[] as modos, p.pronargs as n, p.pronargdefaults as omissoes,
      array(select format_type(x, null) from unnest(p.proargtypes::oid[]) x)::text[] as tipos,
      p.proretset as conjunto, format_type(p.prorettype, null) as devolve, t.typtype as genero
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
    where n.nspname = 'public' and p.prokind = 'f'`);
  for (const f of fs.rows) {
    const nomes = f.nomes || [];
    const entrada = f.modos ? nomes.filter((_, i) => ['i', 'b', 'v'].includes(f.modos[i])) : nomes.slice(0, f.n);
    const args = entrada.map((nome, i) => ({ nome, tipo: f.tipos[i], omissao: i >= f.n - f.omissoes }));
    if (!funcoes.has(f.nome)) funcoes.set(f.nome, []);
    funcoes.get(f.nome).push({ args, conjunto: f.conjunto, devolve: f.devolve, composto: f.genero === 'c' });
  }
  return { colunas, fks, funcoes };
}

class ErroDoPedido extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// O `select` e os filtros
// ---------------------------------------------------------------------------------------------------------------

/** Parte uma lista pelas vírgulas de fora dos parênteses e das aspas. */
function partir(texto) {
  const partes = [];
  let nivel = 0;
  let aspas = false;
  let actual = '';
  for (const ch of texto) {
    if (ch === '"') aspas = !aspas;
    if (!aspas && ch === '(') nivel++;
    if (!aspas && ch === ')') nivel--;
    if (!aspas && nivel === 0 && ch === ',') {
      partes.push(actual);
      actual = '';
    } else actual += ch;
  }
  if (actual.trim()) partes.push(actual);
  return partes.map((p) => p.trim()).filter(Boolean);
}

/** O `select` em itens: '*', colunas (com nome próprio) e embutidos (alias:tabela!dica!inner(…)). */
export function lerSelect(texto = '*') {
  return partir(texto || '*').map((item) => {
    if (item === '*') return { tipo: 'tudo' };
    const abre = item.indexOf('(');
    let cabeca = abre >= 0 ? item.slice(0, abre) : item;
    let alias = null;
    const doisPontos = cabeca.indexOf(':');
    if (doisPontos >= 0 && cabeca[doisPontos + 1] !== ':') {
      alias = cabeca.slice(0, doisPontos);
      cabeca = cabeca.slice(doisPontos + 1);
    }
    if (abre < 0) {
      const [coluna] = cabeca.split('::');
      return { tipo: 'coluna', coluna, alias: alias || coluna };
    }
    const [rel, ...marcas] = cabeca.split('!');
    return {
      tipo: 'embutido', rel, alias: alias || rel,
      inner: marcas.includes('inner'), dica: marcas.find((m) => m !== 'inner' && m !== 'left') || null,
      itens: lerSelect(item.slice(abre + 1, item.lastIndexOf(')'))),
    };
  });
}

const RESERVADOS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
const OPERADORES = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' };

/** Os valores de `in.(a,b,"c d")`. */
function valoresDoIn(texto) {
  const dentro = texto.replace(/^\(/, '').replace(/\)$/, '');
  return partir(dentro).map((v) => (v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1).replace(/\\"/g, '"') : v));
}

/** Os filtros do pedido: { caminho: ['matricula'] ou [], coluna, negado, op, valor }. */
function lerFiltros(params) {
  const filtros = [];
  for (const [chave, valor] of params) {
    if (RESERVADOS.has(chave)) continue;
    if (chave === 'or' || chave === 'and') throw new ErroDoPedido(400, 'PGRST100', 'A demonstração não conhece filtros or/and.');
    const partes = chave.split('.');
    const coluna = partes.pop();
    let resto = valor;
    let negado = false;
    if (resto.startsWith('not.')) {
      negado = true;
      resto = resto.slice(4);
    }
    const ponto = resto.indexOf('.');
    const op = resto.slice(0, ponto);
    const v = resto.slice(ponto + 1);
    if (!OPERADORES[op] && op !== 'is' && op !== 'in') throw new ErroDoPedido(400, 'PGRST100', `Operador desconhecido: ${op}`);
    filtros.push({ caminho: partes, coluna, negado, op, valor: v });
  }
  return filtros;
}

// ---------------------------------------------------------------------------------------------------------------
// O SQL
// ---------------------------------------------------------------------------------------------------------------

class Construtor {
  constructor(catalogo) {
    this.cat = catalogo;
    this.params = [];
    this.n = 0;
  }

  alias() { this.n += 1; return `t${this.n}`; }

  tipo(tabela, coluna) {
    const t = this.cat.colunas.get(tabela)?.get(coluna);
    if (!t) throw new ErroDoPedido(400, '42703', `column ${tabela}.${coluna} does not exist`);
    return t;
  }

  /**
   * Um valor do pedido como parâmetro, no tipo da coluna. Vai sempre como texto e converte-se no SQL: o PGlite deduz o
   * tipo de cada parâmetro e, num `$1::boolean`, só aceitava um booleano do JavaScript (o pedido traz texto).
   */
  valor(v, tipo) {
    if (v === null || v === undefined) return 'null';
    if (/^jsonb?$/.test(tipo)) {
      this.params.push(JSON.stringify(v));
      return `($${this.params.length}::text)::${tipo}`;
    }
    if (tipo.endsWith('[]')) {
      this.params.push(JSON.stringify(Array.isArray(v) ? v : [v]));
      return `array(select jsonb_array_elements_text(($${this.params.length}::text)::jsonb))::${tipo}`;
    }
    this.params.push(typeof v === 'object' ? JSON.stringify(v) : String(v));
    return `($${this.params.length}::text)::${tipo}`;
  }

  condicao(tabela, alias, f) {
    const col = `${alias}.${id(f.coluna)}`;
    const tipo = this.tipo(tabela, f.coluna);
    let sql;
    if (f.op === 'is') {
      const v = f.valor.toLowerCase();
      if (!['null', 'true', 'false', 'unknown'].includes(v)) throw new ErroDoPedido(400, 'PGRST100', `is.${f.valor} inválido`);
      sql = `${col} is ${v}`;
    } else if (f.op === 'in') {
      const lista = valoresDoIn(f.valor);
      this.params.push(JSON.stringify(lista));
      sql = `${col} in (select x::${tipo.replace(/\[\]$/, '')} from jsonb_array_elements_text(($${this.params.length}::text)::jsonb) x)`;
    } else if (f.op === 'like' || f.op === 'ilike') {
      this.params.push(f.valor.replace(/\*/g, '%'));
      sql = `${col}::text ${OPERADORES[f.op]} $${this.params.length}`;
    } else {
      sql = `${col} ${OPERADORES[f.op]} ${this.valor(f.valor, tipo)}`;
    }
    return f.negado ? `not (${sql})` : sql;
  }

  /** A relação entre `tabela` e `rel` (pela chave estrangeira): { tabela, pares, muitos }. */
  relacao(tabela, item) {
    const { fks } = this.cat;
    const bate = (fk) => !item.dica || fk.nome === item.dica || fk.cols.includes(item.dica) || fk.refs.includes(item.dica);
    const paraUm = fks.filter((fk) => fk.de === tabela && fk.para === item.rel && bate(fk));
    if (paraUm.length) return { tabela: item.rel, pares: paraUm[0].cols.map((c, i) => [c, paraUm[0].refs[i]]), muitos: false };
    const paraMuitos = fks.filter((fk) => fk.de === item.rel && fk.para === tabela && bate(fk));
    if (paraMuitos.length) return { tabela: item.rel, pares: paraMuitos[0].refs.map((c, i) => [c, paraMuitos[0].cols[i]]), muitos: true };
    throw new ErroDoPedido(400, 'PGRST200', `Could not find a relationship between '${tabela}' and '${item.rel}' in the schema cache`);
  }

  /**
   * O objecto JSON de cada linha de `tabela` (com o alias `alias`), com os embutidos. `filtros` são os do pedido
   * (os de caminho vazio já foram para o WHERE); `caminho` é onde estamos. Devolve { expr, exige } (as condições dos
   * embutidos !inner, para o WHERE de cima).
   */
  objecto(tabela, alias, itens, filtros, caminho = []) {
    const partes = [];
    const exige = [];
    const colunas = [];
    for (const item of itens) {
      if (item.tipo === 'tudo') partes.push(`to_jsonb(${alias})`);
      else if (item.tipo === 'coluna') {
        this.tipo(tabela, item.coluna);
        colunas.push(`${this.lit(item.alias)}, ${alias}.${id(item.coluna)}`);
      } else {
        const rel = this.relacao(tabela, item);
        const a2 = this.alias();
        const aqui = [...caminho, item.alias];
        const conds = rel.pares.map(([minha, dela]) => `${a2}.${id(dela)} = ${alias}.${id(minha)}`);
        for (const f of filtros.filter((x) => x.caminho.join('.') === aqui.join('.'))) conds.push(this.condicao(rel.tabela, a2, f));
        const dentro = this.objecto(rel.tabela, a2, item.itens, filtros, aqui);
        conds.push(...dentro.exige);
        const onde = conds.join(' and ');
        const expr = rel.muitos
          ? `coalesce((select jsonb_agg(${dentro.expr}) from public.${id(rel.tabela)} ${a2} where ${onde}), '[]'::jsonb)`
          : `(select ${dentro.expr} from public.${id(rel.tabela)} ${a2} where ${onde} limit 1)`;
        colunas.push(`${this.lit(item.alias)}, ${expr}`);
        if (item.inner) exige.push(`exists (select 1 from public.${id(rel.tabela)} ${a2} where ${onde})`);
      }
    }
    // jsonb_build_object aceita até 100 argumentos: em grupos de 40 pares
    for (let i = 0; i < colunas.length; i += 40) partes.push(`jsonb_build_object(${colunas.slice(i, i + 40).join(', ')})`);
    return { expr: partes.length ? partes.join(' || ') : `'{}'::jsonb`, exige };
  }

  lit(texto) {
    return `'${String(texto).replace(/'/g, "''")}'`;
  }

  ordem(tabela, alias, texto) {
    if (!texto) return '';
    return partir(texto).map((parte) => {
      const [coluna, ...mods] = parte.split('.');
      this.tipo(tabela, coluna);
      const dir = mods.includes('desc') ? 'desc' : 'asc';
      const nulos = mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : '';
      return `${alias}.${id(coluna)} ${dir}${nulos}`;
    }).join(', ');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Responder
// ---------------------------------------------------------------------------------------------------------------

const json = (status, corpo, extra = {}) => ({
  status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra }, body: corpo === undefined ? '' : JSON.stringify(corpo),
});

/** O erro do Postgres como o PostgREST o devolve. */
function comoErro(e) {
  if (e instanceof ErroDoPedido) return json(e.status, { code: e.code, message: e.message, details: e.details, hint: null });
  const code = e.code || 'XX000';
  const status = code === '42501' ? 403 : ['23505', '23503', '23P01'].includes(code) ? 409
    : ['42P01', '42883', '42703'].includes(code) ? 404 : code === 'PGRST116' ? 406 : 400;
  return json(status, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

/**
 * Responde a um pedido: { method, path ('/rest/v1/…'), params (URLSearchParams), headers ({nome: valor} em
 * minúsculas), body (texto) }, como `conta` ({ id, email }), na transacção de `db`. Devolve { status, headers, body }.
 */
export async function responder(db, catalogo, pedido, conta) {
  try {
    return await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true),
        set_config('request.jwt.claim.email', $2, true), set_config('request.jwt.claim.aal', 'aal1', true),
        set_config('request.headers', '{}', true)`, [conta.id, conta.email || '']);
      await tx.exec('set local role authenticated');
      const caminho = pedido.path.replace(/^\/rest\/v1\//, '');
      if (caminho.startsWith('rpc/')) return await funcao(tx, catalogo, caminho.slice(4), pedido);
      return await tabela(tx, catalogo, decodeURIComponent(caminho), pedido);
    });
  } catch (e) {
    return comoErro(e);
  }
}

function prefere(pedido) {
  const p = String(pedido.headers.prefer || '');
  return {
    representacao: /return=representation/.test(p),
    juntar: /resolution=merge-duplicates/.test(p),
    ignorar: /resolution=ignore-duplicates/.test(p),
    contar: /count=(exact|planned|estimated)/.test(p),
  };
}

function devolverLinhas(pedido, linhas, status, extra = {}) {
  if (String(pedido.headers.accept || '').includes('application/vnd.pgrst.object')) {
    if (linhas.length !== 1) {
      return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${linhas.length} rows`, hint: null });
    }
    return json(status, linhas[0], extra);
  }
  return json(status, linhas, extra);
}

async function tabela(tx, catalogo, nome, pedido) {
  if (!catalogo.colunas.has(nome)) throw new ErroDoPedido(404, '42P01', `relation "public.${nome}" does not exist`);
  const b = new Construtor(catalogo);
  const params = pedido.params;
  const filtros = lerFiltros(params);
  const itens = lerSelect(params.get('select') || '*');
  const t0 = 't0';
  const pref = prefere(pedido);

  // os filtros da própria tabela (os dos embutidos vão para dentro de cada um); os parâmetros seguem a ordem do SQL
  const condicoes = (c) => filtros.filter((f) => !f.caminho.length).map((f) => c.condicao(nome, t0, f));
  const metodo = pedido.method.toUpperCase();

  if (metodo === 'GET' || metodo === 'HEAD') {
    const onde = condicoes(b);
    const obj = b.objecto(nome, t0, itens, filtros);
    const where = [...onde, ...obj.exige];
    const ordem = b.ordem(nome, t0, params.get('order'));
    const limite = params.get('limit') ? ` limit ${Number(params.get('limit'))}` : '';
    const salto = params.get('offset') ? ` offset ${Number(params.get('offset'))}` : '';
    const sql = `select coalesce(jsonb_agg(x.o order by x.rn), '[]'::jsonb) as r from (
      select ${obj.expr} as o, row_number() over (${ordem ? `order by ${ordem}` : ''}) as rn
      from public.${id(nome)} ${t0} ${where.length ? `where ${where.join(' and ')}` : ''}
      ${ordem ? `order by ${ordem}` : ''}${limite}${salto}) x`;
    const linhas = (await tx.query(sql, b.params)).rows[0].r;
    const inicio = Number(params.get('offset') || 0);
    let total = '*';
    if (pref.contar) {
      const c = new Construtor(catalogo);
      const onde2 = condicoes(c);
      total = (await tx.query(`select count(*)::int as n from public.${id(nome)} ${t0} ${onde2.length ? `where ${onde2.join(' and ')}` : ''}`, c.params)).rows[0].n;
    }
    const intervalo = linhas.length ? `${inicio}-${inicio + linhas.length - 1}/${total}` : `*/${total}`;
    const resposta = devolverLinhas(pedido, linhas, 200, { 'content-range': intervalo });
    if (metodo === 'HEAD') resposta.body = '';
    return resposta;
  }

  let corpo = null;
  if (pedido.body) corpo = JSON.parse(pedido.body);
  let cte;
  if (metodo === 'POST') {
    const linhas = Array.isArray(corpo) ? corpo : [corpo];
    if (!linhas.length) return json(201, []);
    const colunas = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
    const valores = linhas.map((l) => `(${colunas.map((c) => (c in l ? b.valor(l[c], b.tipo(nome, c)) : 'default')).join(', ')})`);
    let conflito = '';
    if (params.get('on_conflict') || pref.juntar || pref.ignorar) {
      const alvo = (params.get('on_conflict') || '').split(',').filter(Boolean);
      const alvoSql = alvo.length ? `(${alvo.map(id).join(', ')})` : '';
      if (pref.ignorar || !pref.juntar && !alvo.length) conflito = ` on conflict ${alvoSql} do nothing`;
      else {
        const mudar = colunas.filter((c) => !alvo.includes(c));
        conflito = mudar.length
          ? ` on conflict ${alvoSql} do update set ${mudar.map((c) => `${id(c)} = excluded.${id(c)}`).join(', ')}`
          : ` on conflict ${alvoSql} do nothing`;
      }
    }
    cte = `insert into public.${id(nome)} as ${t0} (${colunas.map(id).join(', ')}) values ${valores.join(', ')}${conflito} returning ${t0}.*`;
  } else if (metodo === 'PATCH') {
    const campos = Object.entries(corpo || {});
    if (!campos.length) throw new ErroDoPedido(400, 'PGRST102', 'Nada para mudar.');
    const sets = campos.map(([c, v]) => `${id(c)} = ${b.valor(v, b.tipo(nome, c))}`);
    const onde = condicoes(b);
    cte = `update public.${id(nome)} ${t0} set ${sets.join(', ')} ${onde.length ? `where ${onde.join(' and ')}` : ''} returning ${t0}.*`;
  } else if (metodo === 'DELETE') {
    const onde = condicoes(b);
    cte = `delete from public.${id(nome)} ${t0} ${onde.length ? `where ${onde.join(' and ')}` : ''} returning ${t0}.*`;
  } else {
    throw new ErroDoPedido(405, 'PGRST117', `Método ${metodo} não suportado.`);
  }

  const obj = b.objecto(nome, t0, pref.representacao ? itens : [{ tipo: 'tudo' }], filtros);
  const sql = `with w as (${cte}) select coalesce(jsonb_agg(${obj.expr}), '[]'::jsonb) as r from w ${t0}`;
  const linhas = (await tx.query(sql, b.params)).rows[0].r;
  const status = metodo === 'POST' ? 201 : 200;
  if (!pref.representacao) return { status: metodo === 'POST' ? 201 : 204, headers: {}, body: '' };
  return devolverLinhas(pedido, linhas, status);
}

async function funcao(tx, catalogo, nome, pedido) {
  const variantes = catalogo.funcoes.get(nome);
  if (!variantes) {
    throw new ErroDoPedido(404, 'PGRST202', `Could not find the function public.${nome} in the schema cache`);
  }
  const args = pedido.method === 'GET' ? Object.fromEntries(pedido.params) : (pedido.body ? JSON.parse(pedido.body) : {});
  const dados = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const chaves = Object.keys(dados);
  const f = variantes.find((v) => chaves.every((k) => v.args.some((a) => a.nome === k))
    && v.args.every((a) => a.omissao || chaves.includes(a.nome)));
  if (!f) {
    throw new ErroDoPedido(404, 'PGRST202', `Could not find the function public.${nome}(${chaves.join(', ')}) in the schema cache`);
  }
  const b = new Construtor(catalogo);
  const lista = f.args.filter((a) => chaves.includes(a.nome)).map((a) => `${id(a.nome)} => ${b.valor(dados[a.nome], a.tipo)}`);
  const chamada = `public.${id(nome)}(${lista.join(', ')})`;
  let sql;
  if (f.conjunto || f.composto) sql = `select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) as r from ${chamada} x`;
  else if (f.devolve === 'void') sql = `select ${chamada}, null::jsonb as r`;
  else sql = `select to_jsonb(${chamada}) as r`;
  const r = (await tx.query(sql, b.params)).rows[0].r;
  if (f.composto && !f.conjunto) return json(200, Array.isArray(r) ? r[0] ?? null : r);
  return json(200, r);
}
