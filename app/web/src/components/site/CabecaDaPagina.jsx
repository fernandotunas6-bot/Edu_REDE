// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import React from 'react';

/**
 * O topo das páginas do site da escola (Notícias, Calendário): o azul-marinho do logotipo, uma fotografia da escola
 * esbatida por trás e, em baixo, o filete amarelo e laranja das faixas do «A».
 */
export default function CabecaDaPagina({ antetitulo, titulo, descricao, imagem = '', children }) {
  return (
    <section className="relative overflow-hidden bg-escuro text-white">
      {imagem && <img src={imagem} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
      <div aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-escuro via-escuro/90 to-escuro/50" />
      <div className="container-custom relative py-12 sm:py-16">
        {antetitulo && <p className="rotulo text-dourado">{antetitulo}</p>}
        <h1 className="mt-2 max-w-3xl text-4xl font-bold text-balance sm:text-5xl">{titulo}</h1>
        {descricao && <p className="mt-3 max-w-2xl text-lg text-white/85">{descricao}</p>}
        {children}
      </div>
      <div aria-hidden="true" className="relative h-1 faixa-do-logotipo" />
    </section>
  );
}
