import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 30000 });

// As páginas da escola com o site no modo escola (lib/modoSite.js).
vi.mock('@/lib/modoSite', () => ({ MODO_SITE: 'escola', MODO_ESCOLA: true, modoDoSite: () => 'escola' }));
vi.mock('@/components/Header.jsx', () => ({ default: () => null }));
vi.mock('@/components/Footer.jsx', () => ({ default: () => null }));
vi.mock('@/components/PageBannerSlider', () => ({ default: ({ children }) => <div data-banner>{children}</div> }));
vi.mock('react-helmet', () => ({ Helmet: () => null }));

const { default: EscolaInicioPage } = await import('./EscolaInicioPage');
const { default: CursosPage } = await import('./CursosPage');
const { default: CursoPage } = await import('./CursoPage');
const { default: NoticiasPage } = await import('./NoticiasPage');
const { default: NoticiaPage } = await import('./NoticiaPage');
const { default: HorariosPage } = await import('./HorariosPage');
const { default: TransportesPage } = await import('./TransportesPage');
const { default: CalendarioPage } = await import('./CalendarioPage');
const { default: MatriculasPage } = await import('./MatriculasPage');
const { default: ContactosEscolaPage } = await import('./ContactosEscolaPage');
const { noticias, transportes } = await import('@/lib/escola');
const { pageTitle } = await import('@/lib/brand');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let host;

async function render(element, entry = '/', path = '*') {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes><Route path={path} element={element} /></Routes>
      </MemoryRouter>,
    );
  });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const links = () => [...host.querySelectorAll('a')].map((a) => a.getAttribute('href'));
const semLoja = () => {
  expect(links().some((h) => /^\/(shop|track|product|colecoes|lojas)\b/.test(h || ''))).toBe(false);
  expect(host.textContent).not.toMatch(/carrinho|encomenda|livraria/i);
};

describe('site da escola', () => {
  it('o nome nos separadores é o da escola', () => {
    expect(pageTitle('Cursos')).toBe('Cursos — Escola Edu REDE');
  });

  it('o início tem os atalhos, as últimas notícias e o aviso de exemplo', async () => {
    await render(<EscolaInicioPage />);
    expect(host.querySelector('h1').textContent).toBe('Escola Edu REDE');
    for (const to of ['/cursos', '/noticias', '/horarios', '/transportes', '/calendario', '/matriculas']) {
      expect(links()).toContain(to);
    }
    expect(links()).toContain(`/noticias/${noticias[0].id}`);
    expect(host.querySelector('[role="note"]').textContent).toMatch(/Conteúdo de exemplo/);
    semLoja();
  });

  it('os cursos aparecem por nível e cada um abre a sua página', async () => {
    await render(<CursosPage />);
    expect([...host.querySelectorAll('h2')].map((h) => h.textContent)).toContain('II Ciclo do Ensino Secundário');
    expect(links()).toContain('/cursos/informatica');
    semLoja();
  });

  it('a página de um curso mostra as disciplinas, e um curso que não existe dá 404', async () => {
    await render(<CursoPage />, '/cursos/informatica', '/cursos/:id');
    expect(host.querySelector('h1').textContent).toBe('Técnico de Informática');
    expect(host.textContent).toMatch(/Técnicas de Linguagens de Programação/);
    expect(links()).toContain('/matriculas');
    act(() => root.unmount());
    host.remove();

    await render(<CursoPage />, '/cursos/nao-existe', '/cursos/:id');
    expect(host.textContent).toMatch(/Página não encontrada/);
    // O 404 do site da escola sugere caminhos da escola, não o catálogo.
    expect(links()).toContain('/cursos');
    expect(links()).not.toContain('/shop');
  });

  it('as notícias filtram por categoria', async () => {
    await render(<NoticiasPage />);
    const total = host.querySelectorAll('article').length;
    expect(total).toBe(noticias.length);
    const botao = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Transportes');
    await act(async () => botao.click());
    expect(botao.getAttribute('aria-pressed')).toBe('true');
    const visiveis = host.querySelectorAll('article');
    expect(visiveis.length).toBe(noticias.filter((n) => n.categoria === 'Transportes').length);
    expect(visiveis.length).toBeLessThan(total);
  });

  it('uma notícia mostra o texto inteiro e outras a seguir', async () => {
    const n = noticias[0];
    await render(<NoticiaPage />, `/noticias/${n.id}`, '/noticias/:id');
    expect(host.querySelector('h1').textContent).toBe(n.titulo);
    expect(host.textContent).toContain(n.corpo[0]);
    expect(host.querySelectorAll('article').length).toBeGreaterThan(1);
  });

  it('os horários têm uma tabela por turno, com o intervalo', async () => {
    await render(<HorariosPage />);
    const tabelas = host.querySelectorAll('table');
    expect(tabelas.length).toBe(2);
    expect(tabelas[0].textContent).toMatch(/Intervalo/);
    expect(tabelas[0].textContent).toMatch(/07:15 – 08:00/);
  });

  it('os transportes têm uma tabela por rota e o preço por definir', async () => {
    await render(<TransportesPage />);
    expect(host.querySelectorAll('table').length).toBe(transportes.rotas.length);
    expect(host.textContent).toMatch(/Por definir/);
    semLoja();
  });

  it('o calendário mostra trimestres, datas e feriados', async () => {
    await render(<CalendarioPage />);
    expect(host.textContent).toMatch(/1\.º trimestre/);
    expect(host.textContent).toMatch(/Dia da Independência Nacional/);
  });

  it('as matrículas mostram os passos numerados e os documentos', async () => {
    await render(<MatriculasPage />);
    expect(host.querySelectorAll('ol > li').length).toBeGreaterThan(2);
    expect(host.textContent).toMatch(/Bilhete de Identidade/);
    expect(links()).toContain('/contactos');
  });

  it('os contactos que a escola ainda não deu dizem «Por definir», sem ligações vazias', async () => {
    await render(<ContactosEscolaPage />);
    expect(host.textContent.match(/Por definir/g).length).toBeGreaterThanOrEqual(4);
    expect(links().some((h) => /^(tel:|mailto:|https:\/\/wa\.me)/.test(h || ''))).toBe(false);
  });
});
