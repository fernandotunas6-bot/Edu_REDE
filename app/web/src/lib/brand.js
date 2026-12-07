// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Edu_REDE: só as omissões de um site acabado de instalar. O nome, o logótipo e os contactos
// verdadeiros da escola escrevem-se no painel, em Configurações (site_settings: site_name,
// logo_url, contact_email, contact_phone, contact_address), e chegam a todo o lado por
// useSiteSettings — site, painel, documentos da escola, emails e app.
export const BRAND = {
  name: 'Colégio Adventista do Huambo',
  shortName: 'CAH',
  // O lema dos cartazes da escola («Educação Adventista rumo à excelência»).
  tagline: 'Educação Adventista, rumo à excelência',
  // Sem email por omissão, pela mesma razão do telefone: o `.ao` nunca chegou a ser
  // registado, por isso este endereço aparecia aos clientes e tudo o que lhe escrevessem
  // voltava para trás. O verdadeiro vem de Configurações (contact_email).
  email: '',
  // Sem telefone por omissão: o verdadeiro vem de Configurações (contact_phone). Um número
  // provisório aqui aparecia aos clientes, e os botões de WhatsApp levavam-nos a ele.
  phone: '',
  address: 'Rua Bié (Igreja Central Adventista), Huambo, Angola',
};

// O nome configurado no painel, assim que as definições chegam (useSiteSettings chama
// definirNomeDoSite). Fica aqui, fora do React, porque pageTitle e os módulos de impressão
// são funções simples.
let nomeConfigurado = '';

export function definirNomeDoSite(nome) {
  nomeConfigurado = String(nome ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * As cores do logotipo (medidas no original): o azul-marinho do anel e do «A», o amarelo das faixas e o laranja da sombra
 * delas e do fundo. `azul` é o marinho mais claro, para os botões e as ligações (10:1 de contraste sobre branco). São as
 * cores por omissão do site, do painel, dos recibos e da app; mudam-se em Configurações → Marca (cor principal, cor do
 * tema, cor de destaque). O laranja não se configura: vai sempre com o amarelo, no degradê das faixas (`faixa-do-logotipo`).
 */
export const CORES_DO_LOGOTIPO = Object.freeze({ azul: '#083d87', marinho: '#052757', dourado: '#f9b61e', laranja: '#f68b1f' });

/**
 * O logotipo de omissão: o do Colégio Adventista do Huambo, que a escola enviou a 6/12 («trocar o logotipo por este»).
 * É um disco (o anel azul-marinho, o «A» com as faixas e as ilhas a amarelo e o nome à volta) e tem fundo branco próprio,
 * por isso serve nos fundos claros e nos escuros. Nos espaços pequenos de mais para as letras à volta (favicon, ícone,
 * menu do painel) fica o emblema: o mesmo disco sem as letras. Os dois saem de scripts/logotipo-do-colegio.py; a escola
 * troca-os no painel (Configurações → Imagens: Logótipo e Emblema).
 */
export const LOGO_POR_OMISSAO = '/logo-colegio.png';
export const LOGO_CLARO_POR_OMISSAO = LOGO_POR_OMISSAO;
export const EMBLEMA_POR_OMISSAO = '/logo-icon.png';

/**
 * Os logotipos que versões antigas gravavam nas definições como se fossem da escola (a assinatura da Livraria e o escudo
 * de omissão). Já não existem: valem como «sem logotipo», e aparece o de omissão.
 */
export const LOGOTIPOS_ANTIGOS = Object.freeze([
  '/logo.svg', '/logo-light.svg', '/logo.png', '/logo-light.png', '/logo-compact.svg', '/logo-compact-light.svg',
  '/logo-icon.svg', '/logo-icon-light.svg', '/logo-educacao-adventista.png', '/logo-educacao-adventista-claro.png',
]);

/** O logotipo gravado nas definições, ou '' se não há (ou se é um dos antigos de omissão). */
export function logoGravado(url) {
  const limpo = String(url ?? '').trim();
  return LOGOTIPOS_ANTIGOS.includes(limpo) ? '' : limpo;
}

let logoConfigurado = '';

/** O logotipo do painel (URL já pronto a usar), para o que se desenha fora do React. */
export function definirLogoDoSite(url) {
  logoConfigurado = logoGravado(url);
}

/** O logotipo da escola: o do painel, senão o do colégio (o mesmo nos fundos claros e nos escuros). */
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
 * `logo` e `logoClaro` são o do colégio. `emblema` (para os espaços de ícone) é o emblema do
 * painel, senão o logotipo do painel, senão o emblema de omissão; `proprio` diz se a escola
 * carregou o seu logotipo.
 */
export function marcaDe(settings) {
  const s = settings || {};
  const texto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  const logo = logoGravado(s.logo_url);
  return {
    nome: texto(s.site_name) || BRAND.name,
    slogan: texto(s.tagline) || BRAND.tagline,
    proprio: !!logo,
    logo: logo || LOGO_POR_OMISSAO,
    logoClaro: logo || LOGO_CLARO_POR_OMISSAO,
    emblema: texto(s.emblema_url) || logo || EMBLEMA_POR_OMISSAO,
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
