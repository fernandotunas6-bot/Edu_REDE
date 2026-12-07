// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import configDoSite from '../vite.config.js';
import { imagensDosProdutos } from './produtos.js';

// O build da demonstração (ver ligar.js): o mesmo build do site, com o Supabase falso dos testes e o ligar.js a correr
// antes do main.jsx. Vai para dist/demo, à parte do dist/app/web que o deploy publica: nunca se confundem.
//
//   VITE_SUPABASE_URL=https://supabase.e2e.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_demonstracao \
//     npx vite build --config demo/vite.config.js
const aqui = path.dirname(fileURLToPath(import.meta.url));

// A escola de exemplo do painel da administração (escola/base.js): as migrações e o instantâneo dos dados, gerados à
// parte (precisam do PGlite, que não é dependência do projecto) e publicados em /assets com a versão no nome.
const GERADO = path.resolve(aqui, 'escola/gerado');
function escolaDeExemplo() {
  const ficheiros = ['migracoes.sql.gz', 'dados.json.gz'].map((f) => path.join(GERADO, f));
  if (!ficheiros.every((f) => existsSync(f))) {
    throw new Error(`demonstração: falta a escola de exemplo em ${GERADO}. Gera-se (uns 40 segundos) com
  PGLITE_MODULE=… node scripts/pglite/demonstracao.mjs supabase/migrations app/web/demo/escola/gerado`);
  }
  const [migracoes, dados] = ficheiros.map((f) => readFileSync(f));
  const versao = createHash('sha256').update(migracoes).update(dados).digest('hex').slice(0, 12);
  return {
    versao,
    ficheiros: [[`assets/demonstracao-migracoes-${versao}.sql.gz`, migracoes], [`assets/demonstracao-dados-${versao}.json.gz`, dados]],
  };
}

function demonstracao(escola) {
  return {
    name: 'edu-rede-demonstracao',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes('<script type="module" src="/src/main.jsx"></script>')) throw new Error('demonstração: o index.html já não tem o main.jsx');
        return html
          .replace('<script type="module" src="/src/main.jsx"></script>', '<script type="module" src="/demo/ligar.js"></script>\n\t\t<script type="module" src="/src/main.jsx"></script>')
          // Sem service worker: guardava a demonstração em cache e servia-a velha depois de cada publicação.
          .replace('<script src="/sw-register.js" defer></script>', '')
          // A demonstração não aparece nas pesquisas.
          .replace('</head>', '\t<meta name="robots" content="noindex, nofollow" />\n\t</head>');
      },
    },
    generateBundle() {
      for (const [ficheiro, svg] of imagensDosProdutos()) {
        this.emitFile({ type: 'asset', fileName: `demo/produtos/${ficheiro}`, source: svg });
      }
      for (const [ficheiro, conteudo] of escola.ficheiros) this.emitFile({ type: 'asset', fileName: ficheiro, source: conteudo });
    },
  };
}

export default async (env) => {
  const base = await configDoSite(env);
  if (!String(process.env.VITE_SUPABASE_URL || '').endsWith('.invalid')) {
    throw new Error('demonstração: o build tem de usar o Supabase falso (VITE_SUPABASE_URL=https://supabase.e2e.invalid).');
  }
  const escola = escolaDeExemplo();
  const [[migracoes], [dados]] = escola.ficheiros;
  return {
    ...base,
    root: path.resolve(aqui, '..'),
    plugins: [...base.plugins, demonstracao(escola)],
    define: {
      ...base.define,
      __ESCOLA_DA_DEMONSTRACAO__: JSON.stringify({ versao: escola.versao, migracoes: `/${migracoes}`, dados: `/${dados}` }),
    },
    build: { ...base.build, outDir: path.resolve(aqui, '../../../dist/demo'), emptyOutDir: true },
  };
};
