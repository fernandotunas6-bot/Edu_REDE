// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { inlineParts, privacyContacts, privacySections } from '@/lib/privacyPolicy';

const flat = (sections) => sections.flatMap((s) => s.blocks.flatMap((b) => b.list || [b.p])).join('\n');

describe('privacySections', () => {
  // Edu_REDE: a Comunidade de leitores e a colportagem da Livraria saíram do site, e saem da política.
  it('não fala da comunidade de leitores nem da colportagem', () => {
    expect(privacySections().map((s) => s.id)).not.toContain('comunidade');
    expect(privacySections().map((s) => s.id)).not.toContain('colportagem');
    expect(flat(privacySections())).not.toMatch(/colportor|comunidade de leitores|\/comunidade/i);
  });

  it('usa os contactos das Configurações', () => {
    const text = flat(privacySections({ contact_email: 'geral@exemplo.ao', contact_phone: '+244 900 000 000', site_name: 'Livraria X' }));
    expect(text).toMatch(/pelo email geral@exemplo\.ao/);
    expect(text).toMatch(/pelo telefone \+244 900 000 000/);
    expect(text).toMatch(/a escola \(Livraria X\) trata/);
  });

  it('sem contactos configurados, aponta para a página de contacto', () => {
    const text = flat(privacySections({}));
    expect(text).not.toMatch(/pelo email \S+@/);
    expect(text).toMatch(/\[Falar connosco\]\(\/contact\)/);
  });

  it('a escola diz quem vê a pré-inscrição e as notas', () => {
    const escola = privacySections().find((s) => s.id === 'escola');
    const text = escola.blocks.flatMap((b) => b.list || [b.p]).join('\n');
    expect(text).toMatch(/\/pre-inscricao/);
    expect(text).toMatch(/secretaria e a direcção/);
    expect(text).toMatch(/só depois de a direcção as publicar/);
    expect(text).toMatch(/Avisos aos encarregados.*pede-o à secretaria/);
  });

  it('ids únicos para os links da página', () => {
    const ids = privacySections().map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('privacyContacts', () => {
  it('limpa espaços e tem nome por omissão', () => {
    expect(privacyContacts({ contact_email: '  a@b.ao ' })).toMatchObject({ email: 'a@b.ao', phone: '', name: 'Colégio Adventista do Huambo' });
  });
});

describe('inlineParts', () => {
  it('negrito e links internos', () => {
    expect(inlineParts('Veja **isto** em [Perfil](/profile?tab=settings).')).toEqual([
      { text: 'Veja ' }, { text: 'isto', bold: true }, { text: ' em ' }, { text: 'Perfil', href: '/profile?tab=settings' }, { text: '.' },
    ]);
  });
  it('links para fora ficam texto', () => {
    expect(inlineParts('[mau](//evil.example)')).toEqual([{ text: 'mau' }]);
    expect(inlineParts('[mau](https://evil.example)')).toEqual([{ text: '[mau](https://evil.example)' }]);
  });
});
