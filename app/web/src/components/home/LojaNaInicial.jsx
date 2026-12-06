// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductRail from '@/components/home/ProductRail.jsx';
import { getFeaturedProducts, getProducts } from '@/api/EcommerceApi';
import { CATEGORY_SHOP_FILTERS, LOJA_DA_ESCOLA } from '@/lib/catalogCategories';
import { sortProducts } from '@/lib/productSort';

const categoria = (cat) => {
  const filtro = CATEGORY_SHOP_FILTERS[cat.id];
  return filtro ? `/shop?${filtro}` : `/shop?category=${encodeURIComponent(cat.title)}`;
};

/**
 * A loja escolar na página inicial, numa só prateleira: os produtos em destaque (ou, sem destaques, os mais recentes)
 * e as secções da loja por baixo do título. A loja toda está em /shop.
 */
export default function LojaNaInicial({ onCartOpen }) {
  const [produtos, setProdutos] = useState(null);

  useEffect(() => {
    let vivo = true;
    getFeaturedProducts(12)
      .then(async ({ products = [] }) => {
        if (products.length >= 4) return sortProducts(products, 'featured');
        const { products: todos = [] } = await getProducts({ limit: 12 }).catch(() => ({}));
        return sortProducts(todos, 'newest');
      })
      .then((p) => vivo && setProdutos(p), () => vivo && setProdutos([]));
    return () => { vivo = false; };
  }, []);

  if (!produtos?.length) return null;

  return (
    <div className="bg-background pt-4">
      <ProductRail
        id="loja-escolar"
        title="Da loja escolar"
        description="Uniformes, material escolar, livros e lanches, com levantamento na escola"
        products={produtos}
        shopLink="/shop"
        onCartOpen={onCartOpen}
      />
      <nav aria-label="Secções da loja escolar" className="container-custom -mt-3 flex flex-wrap gap-2 pb-8">
        {LOJA_DA_ESCOLA.map((c) => (
          <Link
            key={c.id}
            to={categoria(c)}
            className="inline-flex items-center gap-2 rounded-full border border-border px-3.5 py-1.5 text-sm font-medium transition hover:border-marca hover:text-primary"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: c.accent || '#083d87' }} />
            {c.title}
          </Link>
        ))}
      </nav>
    </div>
  );
}
