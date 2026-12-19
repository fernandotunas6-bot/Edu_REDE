// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O instantâneo da escola de exemplo da demonstração: o conteúdo das tabelas que o dados.sql preencheu, em texto do
// COPY, e o valor das sequências. Gera-se uma vez no Node (scripts/pglite/demonstracao.mjs: as migrações, depois o
// dados.sql, que leva uns 25 segundos) e repõe-se no navegador (base.js) numa base acabada de migrar, em poucos
// segundos.
//
//   { tabelas: [['public.alunos', '<linhas do COPY>'], …], sequencias: [['public.alunos_numero_seq', '1234'], …] }
//
// As migrações vão num só ficheiro, partidas por SEPARADOR (uma por parte, para se ver o progresso).

export const SEPARADOR = '\n-- @@ demonstração: migração seguinte\n';

const ESQUEMAS = "('public', 'private', 'auth')";

/** As tabelas (já com aspas) e uma assinatura do conteúdo de cada uma, para saber o que o dados.sql mudou. */
export async function assinaturas(db) {
  const tabelas = (await db.query(`
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as t
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname in ${ESQUEMAS} order by 1`)).rows.map((r) => r.t);
  const out = new Map();
  for (const t of tabelas) {
    const r = (await db.query(`select count(*)::int as n, md5(coalesce(string_agg(x::text, ',' order by x::text), '')) as h from ${t} x`)).rows[0];
    out.set(t, `${r.n}:${r.h}`);
  }
  return out;
}

/** O instantâneo das `tabelas` (como `assinaturas` as escreve) e de todas as sequências. Só no Node (o /dev/blob). */
export async function exportar(db, tabelas) {
  const conteudo = [];
  for (const t of tabelas) {
    const r = await db.query(`copy ${t} to '/dev/blob'`);
    conteudo.push([t, r.blob ? await r.blob.text() : '']);
  }
  const sequencias = (await db.query(`
    select quote_ident(schemaname) || '.' || quote_ident(sequencename) as s, last_value::text as v
    from pg_sequences where schemaname in ${ESQUEMAS} and last_value is not null order by 1`)).rows.map((r) => [r.s, r.v]);
  return { tabelas: conteudo, sequencias };
}

/**
 * Repõe o instantâneo numa base com as mesmas migrações. Corre como o dono da base, sem gatilhos nem verificações das
 * chaves estrangeiras (session_replication_role = replica): as linhas já foram verificadas quando o dados.sql as
 * escreveu. `aoProgredir(fracção)` recebe o avanço, de 0 a 1.
 */
export async function importar(db, { tabelas, sequencias }, aoProgredir = () => {}) {
  await db.transaction(async (tx) => {
    await tx.exec('set local session_replication_role = replica');
    for (const [i, [t, texto]] of tabelas.entries()) {
      await tx.exec(`delete from ${t}`);
      if (texto) await tx.query(`copy ${t} from '/dev/blob'`, [], { blob: new Blob([texto]) });
      aoProgredir((i + 1) / tabelas.length);
    }
    for (const [s, v] of sequencias) await tx.query('select setval($1::regclass, $2::bigint)', [s, v]);
  });
}
