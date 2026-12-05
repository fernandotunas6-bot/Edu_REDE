import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { htmlDaEscola, manifestoDaEscola, robotsDaEscola, sitemapDaEscola, urlDoSite } from './site-escola.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const INDEX = fs.readFileSync(path.join(aqui, '../app/web/index.html'), 'utf8');
const MANIFESTO = JSON.parse(fs.readFileSync(path.join(aqui, '../app/web/public/manifest.webmanifest'), 'utf8'));
const ESCOLA = { nome: 'Escola Edu REDE', nomeCurto: 'Edu REDE', descricao: 'Cursos, notícias & horários.' };

describe('build do site da escola', () => {
  it('o index.html fica com o nome e a descrição da escola, sem a livraria', () => {
    const html = htmlDaEscola(INDEX, ESCOLA);
    expect(html).toContain('<title>Escola Edu REDE</title>');
    expect(html).toContain('<meta name="description" content="Cursos, notícias &amp; horários." />');
    expect(html).toContain('<meta property="og:title" content="Escola Edu REDE" />');
    expect(html).toContain('href="/escola/icone.svg"');
    expect(html).toContain('<span>Escola Edu REDE</span>');
    expect(html).not.toMatch(/Livraria|livrariaadventista\.ao|og-image|logo-icon-light/);
    // sem endereço, sem canonical nem og:url (em vez de apontarem para a livraria)
    expect(html).not.toMatch(/rel="canonical"|og:url|application\/ld\+json/);
    // o resto do index.html não muda: o código e o registo do service worker continuam lá
    expect(html).toContain('<script type="module" src="/src/main.jsx"></script>');
    expect(html).toContain('%VITE_SUPABASE_URL%');
  });

  it('com o endereço do site, canonical, og:url e os dados da escola apontam para ele', () => {
    const html = htmlDaEscola(INDEX, { ...ESCOLA, url: 'https://escola.exemplo.ao/' });
    expect(html).toContain('<link rel="canonical" href="https://escola.exemplo.ao/" />');
    expect(html).toContain('<meta property="og:url" content="https://escola.exemplo.ao/" />');
    expect(html).toMatch(/"@type":"School","name":"Escola Edu REDE","url":"https:\/\/escola\.exemplo\.ao\/"/);
  });

  it('o conteúdo de exemplo leva noindex', () => {
    expect(htmlDaEscola(INDEX, { ...ESCOLA, exemplo: true })).toContain('<meta name="robots" content="noindex" />');
    expect(htmlDaEscola(INDEX, ESCOLA)).not.toContain('noindex');
  });

  it('rebenta se o index.html mudar e uma etiqueta deixar de bater', () => {
    expect(() => htmlDaEscola(INDEX.replace(/<title>[^<]*<\/title>/, ''), ESCOLA)).toThrow(/<title>/);
  });

  it('manifesto, robots e sitemap da escola', () => {
    const m = manifestoDaEscola(MANIFESTO, ESCOLA);
    expect(m.name).toBe('Escola Edu REDE');
    expect(m.short_name).toBe('Edu REDE');
    expect(JSON.stringify(m)).not.toMatch(/Livraria|\/icons\//);
    expect(m.start_url).toBe(MANIFESTO.start_url);

    expect(robotsDaEscola({ nome: 'Escola Edu REDE' })).not.toMatch(/Sitemap|livraria/i);
    expect(robotsDaEscola({ nome: 'Escola Edu REDE', url: 'https://e.ao' })).toContain('Sitemap: https://e.ao/sitemap.xml');

    expect(sitemapDaEscola({ url: '' })).toBe('');
    const sitemap = sitemapDaEscola({ url: 'https://e.ao/' });
    expect(sitemap).toContain('<loc>https://e.ao/</loc>');
    expect(sitemap).toContain('<loc>https://e.ao/transportes</loc>');
    expect(sitemap).not.toMatch(/shop|track/);
  });

  it('só aceita endereços http(s)', () => {
    expect(urlDoSite('https://e.ao///')).toBe('https://e.ao');
    expect(urlDoSite('javascript:alert(1)')).toBe('');
    expect(urlDoSite('')).toBe('');
  });
});
