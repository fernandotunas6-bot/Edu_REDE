// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { PRODUCT_TYPES, cartItemTitle, cartVariantLabel, isBookType, looksLikeProductCode, normalizeProductCode, needsVariantChoice, productTypeLabel, variantNames, hasReadingSample, soLevantaNaEscola, soNaEscolaNoCarrinho } from './productTypes';

describe('productTypes', () => {
  it('normaliza códigos escritos de várias formas', () => {
    expect(normalizeProductCode('liv-63')).toBe('LIV-063');
    expect(normalizeProductCode('LIV063')).toBe('LIV-063');
    expect(normalizeProductCode(' uni 4 ')).toBe('UNI-004');
    expect(normalizeProductCode('dbv-0012')).toBe('DBV-012');
    expect(normalizeProductCode('Nisto')).toBe('NISTO');
  });

  it('só reconhece prefixos que existem', () => {
    expect(looksLikeProductCode('liv-63')).toBe(true);
    expect(looksLikeProductCode('VES 1')).toBe(true);
    expect(looksLikeProductCode('abc-12')).toBe(false);
    expect(looksLikeProductCode('livro')).toBe(false);
  });

  it('cada tipo tem prefixo único de três letras', () => {
    const prefixes = PRODUCT_TYPES.map((t) => t.prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    for (const p of prefixes) expect(p).toMatch(/^[A-Z]{3}$/);
  });

  it('tipo desconhecido (ou da Livraria, que saiu) conta como produto da escola', () => {
    expect(productTypeLabel('xyz')).toBe('Produto da escola');
    expect(productTypeLabel('biblia')).toBe('Produto da escola');
    expect(isBookType('uniforme')).toBe(false);
    expect(isBookType('livro')).toBe(true);
    expect(isBookType(undefined)).toBe(false);
  });
});

describe('cartVariantLabel e cartItemTitle', () => {
  it('diz o tamanho ou a edição escolhida', () => {
    expect(cartVariantLabel({ id: 'abc-v1', title: 'M', format: 'Azul' })).toBe('M · Azul');
    expect(cartItemTitle({ product: { title: 'Uniforme — camisa' }, variant: { id: 'abc-v0', title: 'L' } })).toBe('Uniforme — camisa (L)');
  });
  it('não repete o mesmo texto nem fala da variante única', () => {
    expect(cartVariantLabel({ id: 'abc-v2', title: 'Capa dura', format: 'Capa dura' })).toBe('Capa dura');
    expect(cartVariantLabel({ id: 'abc', title: 'Standard' })).toBe('');
    expect(cartItemTitle({ product: { title: 'Nisto Cremos' }, variant: { id: 'abc', title: 'Standard' } })).toBe('Nisto Cremos');
    expect(cartItemTitle({})).toBe('Produto');
  });
});

describe('variantNames', () => {
  it('tamanhos na roupa, edições nos manuais, opções no resto', () => {
    expect(variantNames('uniforme').one).toBe('Tamanho');
    expect(variantNames('vestuario').many).toBe('Tamanhos');
    expect(variantNames('desbravadores').one).toBe('Tamanho');
    expect(variantNames('livro').one).toBe('Edição');
    expect(variantNames('livro').many).toBe('Edições');
    expect(variantNames('papelaria').one).toBe('Opção');
    expect(variantNames(undefined).one).toBe('Opção');
    expect(variantNames('uniforme').soldOut).toMatch(/tamanho esgotou/);
    expect(variantNames('livro').ask).toBe('escolha a edição');
  });

  it('cores quando todas as variantes são cores (o mesmo manual em várias capas)', () => {
    const cores = [{ label: 'Capa azul', tipo: 'cor' }, { label: 'Capa rosa', tipo: 'cor' }];
    expect(variantNames('livro', cores).one).toBe('Cor');
    expect(variantNames('livro', cores).many).toBe('Cores');
    expect(variantNames('livro', cores).ask).toBe('escolha a cor');
    expect(variantNames('livro', cores).soldOut).toMatch(/cor esgotou/);
    // basta uma que não seja cor para voltar ao nome do tipo
    expect(variantNames('livro', [...cores, { label: 'Digital' }]).one).toBe('Edição');
    expect(variantNames('uniforme', [{ label: 'M' }]).one).toBe('Tamanho');
    expect(variantNames('livro', []).one).toBe('Edição');
  });
});

describe('needsVariantChoice', () => {
  it('só os produtos com variantes obrigam a escolher', () => {
    expect(needsVariantChoice({ versions: [{ label: 'M' }] })).toBe(true);
    expect(needsVariantChoice({ versions: [] })).toBe(false);
    expect(needsVariantChoice({})).toBe(false);
    expect(needsVariantChoice(null)).toBe(false);
  });
});

describe('hasReadingSample', () => {
  it('só com páginas carregadas e a pré-visualização ligada', () => {
    expect(hasReadingSample({ preview_enabled: true, sample_pages: ['https://x/p1.jpg'] })).toBe(true);
    expect(hasReadingSample({ preview_enabled: true, sample_pages: [{ url: 'https://x/p1.jpg' }] })).toBe(true);
    expect(hasReadingSample({ preview_enabled: false, sample_pages: ['https://x/p1.jpg'] })).toBe(false);
    expect(hasReadingSample({ preview_enabled: true, sample_pages: [] })).toBe(false);
    expect(hasReadingSample({ preview_enabled: true, sample_pages: ['', { url: '' }] })).toBe(false);
    expect(hasReadingSample({})).toBe(false);
  });
});

// Edu_REDE — a loja da escola: os produtos da escola e os comestíveis, que só se levantam no campus.
describe('loja da escola', () => {
  it('os tipos novos têm o prefixo da base de dados (product_code_prefix)', () => {
    expect(PRODUCT_TYPES.find((t) => t.value === 'escola')?.prefix).toBe('ESC');
    expect(PRODUCT_TYPES.find((t) => t.value === 'alimentar')?.prefix).toBe('ALI');
    expect(normalizeProductCode('ali 3')).toBe('ALI-003');
    expect(looksLikeProductCode('esc-12')).toBe(true);
  });

  it('a loja da escola: primeiro os produtos da escola, os uniformes, o material e os comestíveis, e os manuais a seguir', () => {
    expect(PRODUCT_TYPES.slice(0, 6).map((t) => t.value)).toEqual(['escola', 'uniforme', 'papelaria', 'didatico', 'alimentar', 'livro']);
    expect(productTypeLabel('alimentar')).toBe('Comestível / Lanche');
    expect(isBookType('alimentar')).toBe(false);
  });

  it('só os comestíveis se levantam na escola', () => {
    expect(soLevantaNaEscola('alimentar')).toBe(true);
    for (const t of ['escola', 'uniforme', 'papelaria', 'didatico', 'livro', undefined]) expect(soLevantaNaEscola(t)).toBe(false);
  });

  it('diz quais os produtos do carrinho que obrigam ao levantamento', () => {
    const carrinho = [
      { product: { title: 'Sumo de manga', product_type: 'alimentar' } },
      { product: { title: 'Camisa do uniforme', product_type: 'uniforme' } },
      { product: { product_type: 'alimentar' } },
      null,
    ];
    expect(soNaEscolaNoCarrinho(carrinho)).toEqual(['Sumo de manga', 'Produto']);
    expect(soNaEscolaNoCarrinho([{ product: { title: 'Manual', product_type: 'livro' } }])).toEqual([]);
    expect(soNaEscolaNoCarrinho(undefined)).toEqual([]);
  });
});
