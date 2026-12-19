// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { privacySections } from '@/lib/privacyPolicy';
import { ACCOUNT_VIEWS } from '@/lib/siteAreas';
import { termsSections } from '@/lib/termsPolicy';

const flat = (sections) => sections.flatMap((s) => s.blocks.flatMap((b) => b.list || [b.p])).join('\n');
const section = (id) => flat(termsSections().filter((s) => s.id === id));
const links = (text) => [...text.matchAll(/\]\((\/[^)\s]*)\)/g)].map((m) => m[1]);

describe('termsSections', () => {
  it('usa os contactos das Configurações', () => {
    const text = flat(termsSections({ contact_email: 'geral@exemplo.ao', contact_phone: '+244 900 000 000', site_name: 'Livraria X' }));
    expect(text).toMatch(/pelo email geral@exemplo\.ao/);
    expect(text).toMatch(/pelo telefone \+244 900 000 000/);
    expect(text).toMatch(/site da Livraria X/);
  });

  it('sem contactos configurados, aponta para a página de contacto', () => {
    const text = flat(termsSections({}));
    expect(text).not.toMatch(/pelo email \S+@/);
    expect(text).toMatch(/\[Falar connosco\]\(\/contact\)/);
  });

  it('fala da escola e já não das vendas', () => {
    const all = flat(termsSections());
    expect(all).toMatch(/portais dos encarregados de educação, dos alunos e dos professores/);
    expect(all).not.toMatch(/encomenda|colportor|Rastrear|devoluç|portes/i);
    expect(termsSections().map((s) => s.id)).not.toEqual(expect.arrayContaining(['encomendas', 'entrega', 'devolucoes', 'digital', 'colportagem']));
  });

  it('diz que o pagamento só fica confirmado pela escola, e que há recibo', () => {
    expect(section('pagamentos')).toMatch(/não confirma o pagamento/);
    expect(section('pagamentos')).toMatch(/recibo ou factura/);
  });

  it('cada secção tem identificador único e as ligações internas existem', () => {
    const sections = termsSections();
    expect(new Set(sections.map((s) => s.id)).size).toBe(sections.length);

    const app = readFileSync(resolve(__dirname, '../App.jsx'), 'utf8');
    const anchors = new Set(privacySections().map((s) => s.id));
    for (const href of links(flat(sections))) {
      const [path, anchor] = href.split('#');
      expect(app, href).toContain(`path="${path.split('?')[0]}"`);
      if (anchor) expect(anchors.has(anchor), href).toBe(true);
    }
  });

  it('os separadores do perfil citados existem', () => {
    const tabs = new Set(ACCOUNT_VIEWS.map((a) => a.id));
    const cited = links(flat(termsSections())).filter((l) => l.startsWith('/profile?tab=')).map((l) => l.split('=')[1]);
    expect(cited.length).toBeGreaterThan(0);
    for (const tab of cited) expect(tabs.has(tab), tab).toBe(true);
  });
});
