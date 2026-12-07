// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { describe, expect, it } from 'vitest';
import { CATEGORY_SHOP_FILTERS, LOJA_DA_ESCOLA, buildShowcaseCategories } from './catalogCategories';
import { PRODUCT_TYPES } from './productTypes';

describe('as secções da loja da escola', () => {
  it('cada secção é um tipo de produto que existe, e abre a loja filtrada por esse tipo', () => {
    const tipos = new Set(PRODUCT_TYPES.map((t) => t.value));
    for (const s of LOJA_DA_ESCOLA) {
      expect(tipos.has(s.tipo), s.tipo).toBe(true);
      expect(CATEGORY_SHOP_FILTERS[s.id]).toBe(`tipo=${s.tipo}`);
    }
    expect(LOJA_DA_ESCOLA.map((s) => s.tipo)).toEqual(expect.arrayContaining(['uniforme', 'escola', 'alimentar']));
  });

  it('a vitrine mostra uma secção da escola com um só produto, e não a mostra vazia', () => {
    const vitrine = buildShowcaseCategories([
      { title: 'Sumo de manga', product_type: 'alimentar' },
      { title: 'Camisa do uniforme', product_type: 'uniforme' },
      { title: 'Calça do uniforme', product_type: 'uniforme' },
    ]);
    const porId = Object.fromEntries(vitrine.map((c) => [c.id, c.books.map((b) => b.title)]));
    expect(porId.comestiveis).toEqual(['Sumo de manga']);
    expect(porId.uniformes).toEqual(['Calça do uniforme', 'Camisa do uniforme']);
    expect(porId['produtos-da-escola']).toBeUndefined();
    // Os livros não entram nas secções da escola: têm as faixas deles.
    expect(vitrine.find((c) => c.id === 'livros')).toBeUndefined();
  });
});
