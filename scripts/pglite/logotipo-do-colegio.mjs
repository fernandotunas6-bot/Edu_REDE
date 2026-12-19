// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O logotipo e as cores do Colégio Adventista do Huambo (20261208100000_logotipo_e_cores_do_colegio), com as migrações
// reais:
//   PGLITE_MODULE=… node scripts/pglite/logotipo-do-colegio.mjs supabase/migrations
//
// As definições com os valores de omissão de antes (as cores, o nome, o lema, a morada e os logotipos que saíram do site)
// passam aos do colégio; o que a escola escolheu fica, e os vazios também.
import { readFileSync, readdirSync } from 'node:fs';
import { freshDb, migrationSql } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};

const ficheiro = readdirSync(dir).find((f) => f.startsWith('20261208100000'));
const COLUNAS = 'site_name, tagline, contact_address, primary_color, pwa_theme_color, highlight_color, logo_url, emblema_url, favicon_url';

/** Uma base até à migração anterior, com as definições (uma só linha) assim, e depois a migração. */
async function comDefinicoes(valores, nomeDaEscola = 'Colégio Adventista') {
  const db = await freshDb(dir, { upTo: '20261208090000' });
  await db.query('delete from public.site_settings');
  const cols = Object.keys(valores);
  const marcas = cols.map((_, i) => `$${i + 1}`).join(', ');
  await db.query(`insert into public.site_settings (${cols.join(', ')}) values (${marcas})`, Object.values(valores));
  await db.query('update public.escola_configuracoes set nome_da_escola = $1', [nomeDaEscola]);
  await db.exec(migrationSql(readFileSync(`${dir}/${ficheiro}`, 'utf8')));
  const [linha] = (await db.query(`select ${COLUNAS} from public.site_settings`)).rows;
  const [cfg] = (await db.query('select nome_da_escola from public.escola_configuracoes')).rows;
  return { linha, cfg };
}

const antes = await comDefinicoes({
  site_name: 'Colégio Adventista', tagline: 'Educação que edifica e transforma', contact_address: 'Luanda, Angola',
  primary_color: '#00447C', pwa_theme_color: '#0c3265', highlight_color: '#fdbb30',
  logo_url: '/logo-educacao-adventista.png', emblema_url: '/logo-icon.svg', favicon_url: '/favicon.svg',
});
const l = antes.linha;
check('as cores de antes passam às do logotipo do colégio', l.primary_color === '#083d87' && l.pwa_theme_color === '#052757', l);
check('o dourado de antes volta a vazio (o amarelo de omissão)', l.highlight_color === '', l);
check('o nome, o lema e a morada de omissão passam aos do colégio',
  l.site_name === 'Colégio Adventista do Huambo' && l.tagline === 'Educação Adventista, rumo à excelência'
  && l.contact_address === 'Rua Bié (Igreja Central Adventista), Huambo, Angola', l);
check('os logotipos antigos de omissão passam a «sem logotipo»', l.logo_url === '' && l.emblema_url === '' && l.favicon_url === '', l);
check('o nome nos documentos também', antes.cfg.nome_da_escola === 'Colégio Adventista do Huambo', antes.cfg);

const vazia = await comDefinicoes({ site_name: '', tagline: '', contact_address: '', primary_color: '', pwa_theme_color: '' });
check('as cores vazias ganham as do logotipo', vazia.linha.primary_color === '#083d87' && vazia.linha.pwa_theme_color === '#052757', vazia.linha);
check('o nome, o lema e a morada vazios ficam vazios (o site mostra os de omissão)',
  vazia.linha.site_name === '' && vazia.linha.tagline === '' && vazia.linha.contact_address === '', vazia.linha);

const escolhida = await comDefinicoes({
  site_name: 'Colégio Adventista do Lubango', tagline: 'Outro lema', contact_address: 'Lubango, Huíla',
  primary_color: '#7a1f3d', pwa_theme_color: '#222222', highlight_color: '#ffcc00',
  logo_url: 'https://cdn.exemplo.ao/logo.png', emblema_url: 'https://cdn.exemplo.ao/emblema.png', favicon_url: '',
}, 'Colégio Adventista do Lubango');
const e = escolhida.linha;
check('o que a escola escolheu fica', e.site_name === 'Colégio Adventista do Lubango' && e.tagline === 'Outro lema'
  && e.contact_address === 'Lubango, Huíla' && e.primary_color === '#7a1f3d' && e.pwa_theme_color === '#222222'
  && e.highlight_color === '#ffcc00' && e.logo_url === 'https://cdn.exemplo.ao/logo.png'
  && e.emblema_url === 'https://cdn.exemplo.ao/emblema.png', e);
check('o nome escolhido nos documentos também fica', escolhida.cfg.nome_da_escola === 'Colégio Adventista do Lubango', escolhida.cfg);

// Uma instalação nova: a linha da configuração da escola nasce com o nome do colégio.
const db = await freshDb(dir);
await db.query('truncate public.escola_configuracoes');
await db.query('insert into public.escola_configuracoes default values');
const [nova] = (await db.query('select nome_da_escola from public.escola_configuracoes')).rows;
check('uma instalação nova começa com o nome do colégio', nova.nome_da_escola === 'Colégio Adventista do Huambo', nova);

console.log(`logotipo-do-colegio: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
