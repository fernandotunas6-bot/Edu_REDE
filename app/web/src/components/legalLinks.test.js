// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (file) => readFileSync(resolve(__dirname, file), 'utf8');

describe('ligações legais', () => {
  it.each([
    'Footer.jsx',
    'FooterCompact.jsx',
    'Header.jsx',
    'auth/AuthForm.jsx',
  ])('%s liga aos termos', (file) => {
    expect(source(file)).toMatch(/(to|href)="\/termos"/);
  });
});

describe('newsletter', () => {
  it('não promete a oferta que o servidor nunca enviou', () => {
    const footer = source('Footer.jsx');
    expect(footer).not.toMatch(/cupão|-10%|10% de desconto|Premium|devocionais semanais/);
  });
});
