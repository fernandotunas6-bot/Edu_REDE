// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// A faixa de boas-vindas do cabeçalho (20261207110000_boas_vindas_da_escola), com as migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/boas-vindas-da-escola.mjs supabase/migrations
//
// Os textos da Livraria passam às matrículas e pré-inscrições; um texto que a escola escreveu fica.
import { readFileSync, readdirSync } from 'node:fs';
import { freshDb, migrationSql } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};

const ficheiro = readdirSync(dir).find((f) => f.startsWith('20261207110000'));

/** Uma base até à migração anterior, com as definições (uma só linha) com este texto, e depois a migração. */
async function comTexto(texto) {
  const db = await freshDb(dir, { upTo: '20261207100000' });
  await db.query('delete from public.site_settings');
  await db.query('insert into public.site_settings (site_name, header_welcome_guest) values ($1, $2)', ['Escola', texto]);
  await db.exec(migrationSql(readFileSync(`${dir}/${ficheiro}`, 'utf8')));
  return (await db.query('select header_welcome_guest from public.site_settings')).rows[0].header_welcome_guest;
}

check('o texto da Livraria passa às matrículas', await comTexto('Envio em todo o país · Compre sem conta') === 'Matrículas e pré-inscrições');
check('o texto mais antigo também', await comTexto('Envio em todo o país · Crie a sua conta para acompanhar encomendas') === 'Matrículas e pré-inscrições');
check('o que a escola escreveu fica', await comTexto('Inscrições abertas para 2027') === 'Inscrições abertas para 2027');
check('vazio fica vazio (o cabeçalho usa o texto de omissão)', await comTexto('') === '');

console.log(`boas-vindas-da-escola: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
