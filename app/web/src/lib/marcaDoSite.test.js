// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

import { afterEach, describe, expect, it } from 'vitest';
import {
  BRAND, EMBLEMA_POR_OMISSAO, LOGO_CLARO_POR_OMISSAO, LOGO_POR_OMISSAO, contactosNumaLinha, definirLogoDoSite, definirNomeDoSite,
  logoDoSite, marcaDe, nomeDoSite, pageTitle,
} from './brand';

afterEach(() => { definirNomeDoSite(''); definirLogoDoSite(''); });

describe('o nome, o logotipo e os contactos são os do painel', () => {
  it('sem nada no painel: o nome e o logotipo do colégio', () => {
    expect(BRAND.name).toBe('Colégio Adventista do Huambo');
    expect(nomeDoSite()).toBe('Colégio Adventista do Huambo');
    expect(pageTitle('Contacto')).toBe('Contacto — Colégio Adventista do Huambo');
    expect(logoDoSite()).toBe(LOGO_POR_OMISSAO);
    expect(logoDoSite('claro')).toBe(LOGO_CLARO_POR_OMISSAO);
    const m = marcaDe(null);
    expect(m).toMatchObject({ nome: 'Colégio Adventista do Huambo', proprio: false, logo: LOGO_POR_OMISSAO, emblema: EMBLEMA_POR_OMISSAO, email: '', telefone: '' });
  });

  it('com o painel preenchido, é isso que vai para todo o lado', () => {
    definirNomeDoSite('  Colégio Adventista   do Huambo ');
    definirLogoDoSite('https://cdn.exemplo.ao/logo.png?v=2');
    expect(nomeDoSite()).toBe('Colégio Adventista do Huambo');
    expect(pageTitle()).toBe('Colégio Adventista do Huambo');
    expect(logoDoSite('claro')).toBe('https://cdn.exemplo.ao/logo.png?v=2');
    const m = marcaDe({
      site_name: 'Colégio Adventista do Huambo', logo_url: 'https://cdn.exemplo.ao/logo.png', contact_email: 'secretaria@escola.ao',
      contact_phone: '+244 923 000 000', contact_address: 'Bairro Académico, Huambo',
    });
    expect(m).toMatchObject({ proprio: true, logo: 'https://cdn.exemplo.ao/logo.png', logoClaro: 'https://cdn.exemplo.ao/logo.png', emblema: 'https://cdn.exemplo.ao/logo.png' });
    expect(contactosNumaLinha(m)).toBe('Bairro Académico, Huambo · +244 923 000 000 · secretaria@escola.ao');
  });

  it('o emblema do painel vem antes do logotipo nos espaços de ícone; vazio, o emblema de omissão', () => {
    expect(marcaDe({ logo_url: 'https://cdn.exemplo.ao/logo.png', emblema_url: ' https://cdn.exemplo.ao/escudo.png ' }).emblema)
      .toBe('https://cdn.exemplo.ao/escudo.png');
    expect(marcaDe({ emblema_url: 'https://cdn.exemplo.ao/escudo.png' })).toMatchObject({ proprio: false, logo: LOGO_POR_OMISSAO });
    expect(marcaDe({ emblema_url: '  ' }).emblema).toBe(EMBLEMA_POR_OMISSAO);
    expect(EMBLEMA_POR_OMISSAO).toBe('/logo-icon.png');
    expect(LOGO_POR_OMISSAO).toBe('/logo-colegio.png');
  });

  it('os logotipos de omissão antigos gravados nas definições valem como «sem logotipo»', () => {
    for (const antigo of ['/logo-educacao-adventista.png', '/logo.svg', '/logo-icon.svg']) {
      expect(marcaDe({ logo_url: antigo })).toMatchObject({ proprio: false, logo: LOGO_POR_OMISSAO, emblema: EMBLEMA_POR_OMISSAO });
    }
    definirLogoDoSite('/logo-compact.svg');
    expect(logoDoSite()).toBe(LOGO_POR_OMISSAO);
    definirLogoDoSite('');
  });

  it('um nome só de espaços conta como vazio', () => {
    definirNomeDoSite('   ');
    expect(nomeDoSite()).toBe(BRAND.name);
  });
});
