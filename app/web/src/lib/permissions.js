// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Permissões granulares do painel. As mesmas chaves são verificadas no servidor
// (private.has_permission na base de dados e requirePermission na Edge Function).
//
// `area`: o grupo do painel onde a permissão mora (o mesmo id de ADMIN_GROUPS em
// lib/adminSections.js), para o ecrã das permissões as arrumar como a navegação. O que cada uma
// abre não se escreve aqui: calcula-se do registo das secções (`sectionsOpenedBy`), para não
// divergir.
//
// `legado`: chaves da Livraria cujas secções saíram com as vendas. Ficam porque a base de dados e a
// Edge Function ainda as conhecem, mas não aparecem no ecrã das permissões.
export const PERMISSIONS = {
  manage_catalog: { area: 'site', label: 'Gerir o site', description: 'O slider, os materiais em PDF e a moderação da comunidade' },
  manage_store_stock: { area: 'site', label: 'Stock da loja', description: 'Da Livraria: o stock das lojas, que saiu com as vendas', legado: true },
  manage_production: { area: 'sistema', label: 'Produção da Editora', description: 'Da Livraria: a produção da Editora, que saiu com as vendas', legado: true },
  manage_orders: { area: 'pessoas', label: 'Atendimento', description: 'Falar com as famílias e os alunos no atendimento' },
  manage_payments: { area: 'financeiro', label: 'Pagamentos', description: 'Métodos de pagamento (IBAN, links, QR)' },
  confirm_payments: { area: 'financeiro', label: 'Confirmar pagamentos', description: 'Confirmar, rejeitar e anular pagamentos, registar dinheiro recebido e reembolsos' },
  view_reports: { area: 'financeiro', label: 'Ver relatórios', description: 'O relatório de caixa, os documentos e as facturas do KanGest e os números do mês no Início' },
  view_store_dashboard: { area: 'financeiro', label: 'Documentos da sua escola', description: 'Os documentos e as fichas do KanGest só da escola da sua ficha de funcionário' },
  edit_reports: { area: 'financeiro', label: 'Editar relatórios', description: 'Corrigir os documentos do KanGest e os seus fechos. Só vale com «Ver relatórios»' },
  manage_users: { area: 'pessoas', label: 'Utilizadores', description: 'Gerir as contas (a equipa é só para administradores)' },
  manage_marketing: { area: 'pessoas', label: 'Marketing', description: 'Contactos, campanhas por email e WhatsApp e a faixa de aviso' },
  manage_staff: { area: 'pessoas', label: 'Funcionários', description: 'As fichas de quem trabalha na escola, com ou sem conta no painel (sem salários)' },
  manage_finance: { area: 'financeiro', label: 'Finanças (saídas)', description: 'Pagamentos a fornecedores, salários, e as entradas e saídas de dinheiro' },
  manage_church_registry: { area: 'igreja', label: 'Registo da Igreja', description: 'Campos, distritos, igrejas e pastores' },
  manage_colporteurs: { area: 'igreja', label: 'Colportagem', description: 'Da Livraria: a colportagem, que saiu com as vendas (ainda deixa ler o registo da Igreja)', legado: true },
  colportagem_missao: { area: 'igreja', label: 'Colportagem da missão', description: 'Da Livraria: a colportagem das missões, que saiu com as vendas', legado: true },
  manage_settings: { area: 'sistema', label: 'Configurações', description: 'Marca, contactos, aparência e a faixa de aviso' },
  // As do KanGest Livraria: não abrem nada no painel; dizem com que perfil a pessoa entra no programa com a conta do
  // site (migração kangest_entrada_com_a_conta). O perfil Administrador do KanGest nunca vem daqui.
  kangest_caixa: { area: 'sistema', label: 'KanGest: caixa', description: 'Entrar no KanGest Livraria com esta conta, no ponto de venda (o perfil Caixa)', foraDoPainel: 'No KanGest Livraria: o perfil Caixa' },
  kangest_gestor: { area: 'sistema', label: 'KanGest: gestor', description: 'Entrar no KanGest Livraria com esta conta, com o perfil Gestor (vendas, compras, stock e relatórios; sem a administração do programa)', foraDoPainel: 'No KanGest Livraria: o perfil Gestor' },
};

export const ROLES = {
  member: { label: 'Cliente', description: 'Compra na loja e acompanha as suas encomendas. Sem acesso ao painel.' },
  manager: { label: 'Gestor', description: 'Acesso ao painel apenas nas áreas que lhe forem permitidas.' },
  admin: { label: 'Administrador', description: 'Acesso total, incluindo a equipa, papéis e permissões.' },
};

export const DEFAULT_PERMISSIONS = {
  manage_catalog: false,
  manage_store_stock: false,
  manage_production: false,
  manage_staff: false,
  manage_finance: false,
  manage_orders: false,
  manage_settings: false,
  manage_users: false,
  manage_payments: false,
  confirm_payments: false,
  view_reports: false,
  view_store_dashboard: false,
  edit_reports: false,
  manage_marketing: false,
  manage_church_registry: false,
  manage_colporteurs: false,
  colportagem_missao: false,
  kangest_caixa: false,
  kangest_gestor: false,
};

export const MANAGER_PERMISSIONS = {
  manage_catalog: true,
  manage_store_stock: false,
  manage_production: false,
  manage_staff: false,
  manage_finance: false,
  manage_orders: true,
  manage_settings: false,
  manage_users: false,
  manage_payments: false,
  confirm_payments: false,
  view_reports: false,
  view_store_dashboard: false,
  edit_reports: false,
  manage_marketing: true,
  manage_church_registry: false,
  manage_colporteurs: false,
  colportagem_missao: false,
  kangest_caixa: false,
  kangest_gestor: false,
};

/** Só os gestores usam permissões granulares; clientes não têm nenhuma e administradores têm todas. */
export function getUserPermissions(user) {
  if (!user) return { ...DEFAULT_PERMISSIONS };
  if (user.role === 'admin') {
    return Object.fromEntries(Object.keys(PERMISSIONS).map((k) => [k, true]));
  }
  if (user.role !== 'manager') return { ...DEFAULT_PERMISSIONS };
  const own = user.permissions || {};
  return Object.fromEntries(Object.keys(PERMISSIONS).map((k) => [k, own[k] === true]));
}

export function hasPermission(user, key) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return !!getUserPermissions(user)[key];
}

export function canAccessAdmin(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Object.values(getUserPermissions(user)).some(Boolean);
}
