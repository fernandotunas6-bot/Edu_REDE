// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Edu_REDE: só as omissões de um site acabado de instalar. O nome, o logótipo e os contactos
// verdadeiros da escola escrevem-se no painel, em Configurações (site_settings: site_name,
// logo_url, contact_email, contact_phone, contact_address), e chegam a todo o lado por
// useSiteSettings — site, painel, documentos da escola, emails e app.
export const BRAND = {
  name: 'Colégio Adventista',
  shortName: 'CA',
  tagline: 'Educação que edifica e transforma',
  // Sem email por omissão, pela mesma razão do telefone: o `.ao` nunca chegou a ser
  // registado, por isso este endereço aparecia aos clientes e tudo o que lhe escrevessem
  // voltava para trás. O verdadeiro vem de Configurações (contact_email).
  email: '',
  // Sem telefone por omissão: o verdadeiro vem de Configurações (contact_phone). Um número
  // provisório aqui aparecia aos clientes, e os botões de WhatsApp levavam-nos a ele.
  phone: '',
  address: 'Luanda, Angola',
};

// O nome configurado no painel, assim que as definições chegam (useSiteSettings chama
// definirNomeDoSite). Fica aqui, fora do React, porque pageTitle e os módulos de impressão
// são funções simples.
let nomeConfigurado = '';

export function definirNomeDoSite(nome) {
  nomeConfigurado = String(nome ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * O logotipo de omissão: o da Educação Adventista (hub.adventisteducation.org, «Brand Asset
 * Downloads»; os originais em public/marca/). As cores são as oficiais: em fundo escuro vai sobre
 * uma placa branca (o «claro») em vez de ser recolorido. Nos espaços pequenos demais para a
 * assinatura (favicon, ícone da app, menu do painel) fica o emblema: o escudo com o símbolo da
 * Educação Adventista dentro (pedido do dono a 6/12; scripts/emblema-da-escola.mjs), que a escola
 * troca em Configurações → Imagens → Emblema.
 */
/**
 * As cores do logotipo da Educação Adventista (do SVG oficial, public/marca/): o azul (Pantone 295), o azul-marinho e
 * o dourado (Pantone 1235). São as cores por omissão do site, do painel, dos recibos e da app; mudam-se em
 * Configurações → Marca (cor principal, cor de destaque) e → App (cor do tema).
 */
export const CORES_DO_LOGOTIPO = Object.freeze({ azul: '#00447c', marinho: '#0c3265', dourado: '#fdbb30' });

export const LOGO_POR_OMISSAO = '/logo-educacao-adventista.png';
export const LOGO_CLARO_POR_OMISSAO = '/logo-educacao-adventista-claro.png';
export const EMBLEMA_POR_OMISSAO = '/logo-icon.svg';

let logoConfigurado = '';

/** O logotipo do painel (URL já pronto a usar), para o que se desenha fora do React. */
export function definirLogoDoSite(url) {
  logoConfigurado = String(url ?? '').trim();
}

/**
 * O logotipo da escola: o do painel, senão o da Educação Adventista — o normal ou, para fundos
 * escuros, o claro (`variante = 'claro'`).
 */
export function logoDoSite(variante) {
  return logoConfigurado || (variante === 'claro' ? LOGO_CLARO_POR_OMISSAO : LOGO_POR_OMISSAO);
}

/** O nome da escola: o do painel, senão o de omissão. */
export function nomeDoSite() {
  return nomeConfigurado || BRAND.name;
}

export function pageTitle(suffix) {
  const nome = nomeDoSite();
  return suffix ? `${suffix} — ${nome}` : nome;
}

/**
 * A identidade da escola tirada das definições do site: nome, logotipo e contactos. É o que
 * os documentos (recibos, boletins, pautas), o painel e a app mostram. Sem logotipo no painel,
 * `logo` e `logoClaro` são os da Educação Adventista. `emblema` (para os espaços de ícone) é o
 * emblema do painel, senão o logotipo do painel, senão o escudo de omissão; `proprio` diz se a
 * escola carregou o seu logotipo.
 */
export function marcaDe(settings) {
  const s = settings || {};
  const texto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  return {
    nome: texto(s.site_name) || BRAND.name,
    slogan: texto(s.tagline) || BRAND.tagline,
    proprio: !!texto(s.logo_url),
    logo: texto(s.logo_url) || LOGO_POR_OMISSAO,
    logoClaro: texto(s.logo_url) || LOGO_CLARO_POR_OMISSAO,
    emblema: texto(s.emblema_url) || texto(s.logo_url) || EMBLEMA_POR_OMISSAO,
    email: texto(s.contact_email),
    telefone: texto(s.contact_phone),
    whatsapp: texto(s.whatsapp),
    morada: texto(s.contact_address) || BRAND.address,
  };
}

/** Os contactos numa linha só, para o rodapé de um documento: «Morada · Telefone · Email». */
export function contactosNumaLinha(marca) {
  return [marca?.morada, marca?.telefone, marca?.email].filter(Boolean).join(' · ');
}
