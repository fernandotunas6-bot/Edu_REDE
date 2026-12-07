// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// Prepara a demonstração (dist/demo) para um Cloudflare Worker que serve os ficheiros, quando o envio do Pages não está
// à mão: cada ficheiro vai como módulo de dados, e o worker.js responde com eles (as rotas sem extensão abrem o
// index.html, como no Pages). Escreve, na pasta de saída, o worker.js e o formulário do envio para o curl (-K):
//
//   node demo/worker.mjs <dist/demo> <pasta de saída> <ficheiro com a lista dos caminhos a incluir>
//   curl -X PUT …/workers/scripts/<nome> -K <pasta de saída>/formulario.txt
//
// Só entram os ficheiros da lista: um Worker tem um limite de tamanho, e as fotografias da Livraria não fazem falta.
import { mkdirSync, readFileSync, statSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [origem, saida, lista] = process.argv.slice(2);
if (!origem || !saida || !lista) throw new Error('uso: node demo/worker.mjs <dist/demo> <saída> <lista>');

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

function ficheirosDe(caminho) {
  const completo = path.join(origem, caminho);
  if (statSync(completo).isDirectory()) return readdirSync(completo).flatMap((f) => ficheirosDe(path.join(caminho, f)));
  return [caminho];
}

const caminhos = readFileSync(lista, 'utf8').split(/\s+/).filter(Boolean).flatMap(ficheirosDe).filter((f) => !f.endsWith('.map'));
mkdirSync(path.join(saida, 'f'), { recursive: true });
const tabela = [];
const formulario = [`form = "metadata=<${path.join(saida, 'metadata.json')};type=application/json"`,
  `form = "worker.js=@${path.join(saida, 'worker.js')};filename=worker.js;type=application/javascript+module"`];
caminhos.forEach((c, i) => {
  const modulo = `f/${i}.bin`;
  writeFileSync(path.join(saida, modulo), readFileSync(path.join(origem, c)));
  tabela.push([`/${c.split(path.sep).join('/')}`, i, TIPOS[path.extname(c).toLowerCase()] || 'application/octet-stream']);
  formulario.push(`form = "${modulo}=@${path.join(saida, modulo)};filename=${modulo};type=application/octet-stream"`);
});
// Uma demonstração não aparece nas pesquisas.
tabela.push(['/robots.txt', -1, 'text/plain; charset=utf-8']);

const worker = `// Edu_REDE — demonstração do site (gerado por app/web/demo/worker.mjs).
${tabela.filter(([, i]) => i >= 0).map(([, i]) => `import m${i} from './f/${i}.bin';`).join('\n')}
const ROBOTS = new TextEncoder().encode('User-agent: *\\nDisallow: /\\n');
const FICHEIROS = new Map([
${tabela.map(([p, i, t]) => `  [${JSON.stringify(p)}, [${i >= 0 ? `m${i}` : 'ROBOTS'}, ${JSON.stringify(t)}]],`).join('\n')}
]);
const COMUNS = { 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };

export default {
  async fetch(pedido) {
    if (pedido.method !== 'GET' && pedido.method !== 'HEAD') return new Response('Método não permitido', { status: 405 });
    const url = new URL(pedido.url);
    let caminho = decodeURIComponent(url.pathname);
    let f = FICHEIROS.get(caminho);
    if (!f && !/\\.[a-z0-9]+$/i.test(caminho)) { caminho = '/index.html'; f = FICHEIROS.get(caminho); }
    if (!f) return new Response('Não encontrado', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...COMUNS } });
    const [corpo, tipo] = f;
    const cache = caminho.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    return new Response(pedido.method === 'HEAD' ? null : corpo, { headers: { 'content-type': tipo, 'cache-control': cache, ...COMUNS } });
  },
};
`;
writeFileSync(path.join(saida, 'worker.js'), worker);
writeFileSync(path.join(saida, 'metadata.json'), JSON.stringify({ main_module: 'worker.js', compatibility_date: '2025-09-01' }));
writeFileSync(path.join(saida, 'formulario.txt'), `${formulario.join('\n')}\n`);
console.log(`${caminhos.length} ficheiros no worker`);
