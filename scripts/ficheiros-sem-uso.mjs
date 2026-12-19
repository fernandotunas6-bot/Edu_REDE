// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Os ficheiros de app/web/src que nenhuma entrada do site usa (fora os testes): para não deixar código morto depois de
// uma mudança. Há 28 herdados, na lista de scripts/ficheiros-sem-uso.base.txt; uma mudança não deve juntar nenhum.
//
//   cd app/web && node ../../scripts/ficheiros-sem-uso.mjs $PWD src/main.jsx | grep '^src/' | sort > /tmp/soltos.txt
//   comm -13 ../../scripts/ficheiros-sem-uso.base.txt /tmp/soltos.txt      # os novos (deve sair vazio)

import { createRequire } from 'node:module';
import path from 'node:path';
import { readdirSync, statSync } from 'node:fs';
const web = process.argv[2];
const require = createRequire(path.join(web, '../../package.json'));
const esbuild = require('esbuild');
const src = path.join(web, 'src');
const entradas = process.argv.slice(3).map((e) => path.join(web, e));
const alias = {
  name: 'alias',
  setup(b) {
    b.onResolve({ filter: /^@\// }, async (a) => {
      const r = await b.resolve('./' + a.path.slice(2), { resolveDir: src, kind: a.kind });
      return r;
    });
    b.onResolve({ filter: /\?(url|raw|inline|worker)$/ }, (a) => ({ path: a.path, external: true }));
  },
};
const r = await esbuild.build({
  entryPoints: entradas, bundle: true, write: false, metafile: true, outdir: '/tmp/x', packages: 'external', format: 'esm',
  splitting: true, plugins: [alias], logLevel: 'error',
  loader: { '.js': 'jsx', '.jsx': 'jsx', '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty', '.woff2': 'empty', '.json': 'json' },
});
const usados = new Set(Object.keys(r.metafile.inputs).map((f) => path.resolve(web, '../..', f)));
const usados2 = new Set(Object.keys(r.metafile.inputs).map((f) => path.resolve(process.cwd(), f)));
const todos = [];
const andar = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) andar(p); else todos.push(p); } };
andar(src);
const soltos = todos.filter((f) => /\.(js|jsx)$/.test(f) && !/\.(test|spec)\.|\.screen\.test\.|__tests__|setupTests|test-utils/.test(f) && !usados.has(f) && !usados2.has(f));
console.log(soltos.map((f) => path.relative(web, f)).join('\n'));
console.error(`${soltos.length} ficheiros sem uso`);
