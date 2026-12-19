// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Barra de navegação inferior do telemóvel: onde aparece e que separador está activo.

// Páginas onde a barra não aparece: o painel, a entrada, a recuperação de palavra-passe e o
// cancelamento de subscrição são ecrãs de tarefa.
const HIDDEN = [/^\/admin/, /^\/painel/, /^\/login/, /^\/forgot-password/, /^\/reset-password/, /^\/unsubscribe/, /^\/cancelar-subscricao/];

export function bottomNavVisible(pathname = '/') {
  return !HIDDEN.some((re) => re.test(pathname));
}

/** Separador activo: 'inicio' | 'comunidade' | 'avisos' | 'conta' | null. */
export function activeTab(pathname = '/', search = '') {
  if (pathname === '/') return 'inicio';
  if (pathname === '/comunidade' || pathname.startsWith('/comunidade/')) return 'comunidade';
  if (pathname.startsWith('/profile')) return /(?:^|[?&])tab=notifications(?:&|$)/.test(search) ? 'avisos' : 'conta';
  return null;
}
