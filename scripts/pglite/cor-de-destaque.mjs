// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// As cores do logotipo (20261207090000_cor_de_destaque), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/cor-de-destaque.mjs supabase/migrations
//
// As definições com as cores da Livraria passam às do logotipo; as que alguém escolheu ficam; a cor de destaque nova só
// aceita #rgb ou #rrggbb (ou vazio).
import { readFileSync, readdirSync } from 'node:fs';
import { freshDb, migrationSql } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};

const ficheiro = readdirSync(dir).find((f) => f.startsWith('20261207090000'));

/** Uma base até à migração anterior, com as definições (uma só linha) com estas cores, e depois a migração. */
async function comCores(primaria, tema) {
  const db = await freshDb(dir, { upTo: '20261206233000' });
  await db.query('delete from public.site_settings');
  await db.query('insert into public.site_settings (site_name, primary_color, pwa_theme_color) values ($1, $2, $3)', ['Escola', primaria, tema]);
  await db.exec(migrationSql(readFileSync(`${dir}/${ficheiro}`, 'utf8')));
  const [linha] = (await db.query('select primary_color, pwa_theme_color, highlight_color from public.site_settings')).rows;
  return { db, linha };
}

const livraria = await comCores('#0EA5C9', '#0c4a6e');
check('as cores da Livraria passam às do logotipo', livraria.linha.primary_color === '#00447c' && livraria.linha.pwa_theme_color === '#0c3265', livraria.linha);
check('a cor de destaque começa vazia (o dourado por omissão)', livraria.linha.highlight_color === '', livraria.linha);
const vazia = await comCores('', '');
check('as cores vazias também', vazia.linha.primary_color === '#00447c' && vazia.linha.pwa_theme_color === '#0c3265', vazia.linha);
const escolhida = await comCores('#7a1f3d', '#222222');
check('as cores escolhidas ficam', escolhida.linha.primary_color === '#7a1f3d' && escolhida.linha.pwa_theme_color === '#222222', escolhida.linha);

const q = async (sql, p = []) => (await escolhida.db.query(sql, p)).rows;
for (const bom of ['#FDBB30', '#fb3', '']) {
  let erro = '';
  try { await q('update public.site_settings set highlight_color = $1', [bom]); } catch (e) { erro = e.message; }
  check(`aceita «${bom}»`, erro === '', erro);
}
for (const mau of ['red', '#12345', 'url(x)', '#fdbb30; background:red']) {
  let erro = '';
  try { await q('update public.site_settings set highlight_color = $1', [mau]); } catch (e) { erro = e.message; }
  check(`recusa «${mau}»`, /highlight_color_check/.test(erro), erro);
}

console.log(`cor-de-destaque: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
