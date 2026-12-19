// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

import { describe, expect, it } from 'vitest';
import { activeTab, bottomNavVisible } from '@/lib/mobileNav';

describe('mobileNav', () => {
  it('esconde a barra nos ecrãs de tarefa', () => {
    for (const p of ['/admin', '/painel', '/login', '/forgot-password', '/reset-password', '/unsubscribe', '/cancelar-subscricao']) {
      expect(bottomNavVisible(p)).toBe(false);
    }
    for (const p of ['/', '/comunidade', '/profile', '/about']) expect(bottomNavVisible(p)).toBe(true);
  });

  it('marca o separador da página', () => {
    expect(activeTab('/')).toBe('inicio');
    expect(activeTab('/comunidade/p/1')).toBe('comunidade');
    expect(activeTab('/profile')).toBe('conta');
    expect(activeTab('/profile', '?tab=notifications')).toBe('avisos');
    expect(activeTab('/profile', '?tab=settings')).toBe('conta');
    expect(activeTab('/about')).toBeNull();
  });
});
