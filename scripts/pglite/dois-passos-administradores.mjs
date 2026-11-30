// Livraria Editora Adventista — Desenvolvido por Valentino Canguele · 926 445 277 · valentinocanguele@gmail.com
// © 2026 Valentino Canguele. Todos os direitos reservados. Proibido copiar, alterar ou redistribuir sem autorização escrita do autor.

// Verificação em dois passos obrigatória só para os administradores (migração 20261130101000), com a equipa em opcional:
//   PGLITE_MODULE=… node scripts/pglite/dois-passos-administradores.mjs supabase/migrations
// Instruções em base.mjs.
import { as, freshDb } from './base.mjs';

const dir = process.argv[2];
let ok = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) ok++;
  else { fail++; console.log('FALHOU:', name, extra === undefined ? '' : JSON.stringify(extra)); }
};
const raises = async (name, fn, re) => {
  try { await fn(); fail++; console.log('FALHOU (devia recusar):', name); }
  catch (e) { if (re && !re.test(e.message)) { fail++; console.log('FALHOU (mensagem):', name, '→', e.message); } else ok++; }
};

const db = await freshDb(dir);
const q = async (s, p = []) => (await db.query(s, p)).rows;
const user = async (email, role = 'member', permissions = null) => {
  const [u] = await q(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [email]);
  if (role !== 'member') await q(`update public.profiles set role = $2, permissions = $3 where id = $1`, [u.id, role, permissions]);
  return u.id;
};
const factor = (id) => q(`insert into auth.mfa_factors (user_id, factor_type, status) values ($1, 'totp', 'verified')`, [id]);
const sessao = (sub, aal, sql) => as(db, { sub, aal }, async (tx) => (await tx.query(sql)).rows[0]);
const poderes = (sub, aal = 'aal1') => sessao(sub, aal, `select private.is_admin() as admin, private.is_staff() as staff,
  private.has_permission('manage_orders') as orders, public.staff_mfa_status() as estado`);
const prazoAdmin = (quando) => q(`update private.staff_mfa_policy set enforce_after_admin = ${quando}, updated = now()`);

const admin = await user('admin@loja.ao', 'admin');
const gestor = await user('gestor@loja.ao', 'manager', { manage_orders: true });
const cliente = await user('cliente@exemplo.ao');
const adminComCodigo = await user('admin2@loja.ao', 'admin');
await factor(adminComCodigo);

// 1. A migração liga a obrigação dos administradores com 14 dias; a equipa continua opcional -------------------
const [pol] = await q(`select obrigatoria, obrigatoria_admin,
  enforce_after_admin > now() + interval '13 days' and enforce_after_admin < now() + interval '15 days' as prazo14 from private.staff_mfa_policy`);
check('a equipa continua opcional (decisão de 27/11)', pol?.obrigatoria === false, pol);
check('os administradores ficam obrigados, com 14 dias para a activar', pol?.obrigatoria_admin === true && pol?.prazo14 === true, pol);

let r = await poderes(admin);
check('dentro do prazo, o admin sem código mantém o painel', r.admin && r.staff && r.orders, r);
check('dentro do prazo, o site mostra ao admin o aviso com a data', r.estado.obrigatoria === true && r.estado.enforced === false
  && r.estado.obrigatoria_equipa === false && r.estado.obrigatoria_admin === true, r.estado);
r = await poderes(gestor);
check('o gestor não vê aviso nem ecrã (a equipa é opcional)', r.staff && r.orders && r.estado.obrigatoria === false && r.estado.enforced === false, r);

// 2. Depois do prazo dos administradores ------------------------------------------------------------------------
await prazoAdmin(`now() - interval '1 minute'`);
r = await poderes(admin);
check('depois do prazo, o admin sem código vale como cliente', !r.admin && !r.staff && !r.orders, r);
check('depois do prazo, o site mostra ao admin o ecrã de activação', r.estado.enforced === true && r.estado.has_factor === false, r.estado);
r = await poderes(gestor);
check('o gestor sem código mantém as permissões (a regra é só dos administradores)', r.staff && r.orders && r.estado.enforced === false, r);
r = await poderes(adminComCodigo, 'aal2');
check('o admin com o código (aal2) tem tudo', r.admin && r.staff && r.orders, r);
r = await poderes(adminComCodigo, 'aal1');
check('o admin com factor mas sem o código continua sem poderes', !r.admin && !r.staff, r);
r = await poderes(cliente);
check('o cliente não muda', !r.admin && !r.staff && r.estado.staff === false && r.estado.obrigatoria === false, r);

// 3. A Edge Function lê os dois prazos (só a service role) -------------------------------------------------------
const [prazos] = await as(db, { role: 'service_role' }, async (tx) => (await tx.query(`select public.staff_mfa_deadlines() as p`)).rows);
check('a service role lê o prazo da equipa (sem obrigação) e o dos administradores', String(prazos?.p?.equipa) === 'infinity'
  && Date.parse(prazos?.p?.admin) < Date.now(), prazos);
await raises('um administrador não lê os prazos pela API', () => as(db, { sub: adminComCodigo, aal: 'aal2' }, (tx) => tx.query(`select public.staff_mfa_deadlines()`)), /permission denied/);

// 4. O interruptor dos administradores no painel ------------------------------------------------------------------
await raises('um gestor não muda a regra dos administradores', () => as(db, { sub: gestor }, (tx) =>
  tx.query(`select public.staff_mfa_administradores_definir(false)`)), /Só um administrador/);
await raises('um admin sem o código (depois do prazo) também não', () => as(db, { sub: admin }, (tx) =>
  tx.query(`select public.staff_mfa_administradores_definir(false)`)), /Só um administrador/);
let e = (await sessao(adminComCodigo, 'aal2', `select public.staff_mfa_administradores_definir(false) as e`)).e;
check('desligada: os administradores ficam opcionais', e.obrigatoria === false && e.obrigatoria_admin === false && e.enforced === false, e);
r = await poderes(admin);
check('desligada: o admin sem código volta a ter o painel', r.admin && r.staff, r);
e = (await sessao(adminComCodigo, 'aal2', `select public.staff_mfa_administradores_definir(true, 30) as e`)).e;
const [novo] = await q(`select enforce_after_admin > now() + interval '29 days' as ok from private.staff_mfa_policy`);
check('ligada com 30 dias: o prazo conta de agora e ainda não vale', e.obrigatoria_admin === true && e.enforced === false && novo?.ok === true, { e, novo });
r = await poderes(admin);
check('ligada de novo, dentro do prazo, o admin mantém o painel', r.admin && r.staff, r);

// 5. Com as duas ligadas, vale o prazo que vier primeiro -----------------------------------------------------------
await q(`update private.staff_mfa_policy set obrigatoria = true, enforce_after = now() - interval '1 minute'`);
r = await poderes(admin);
check('a equipa obrigada e já fora do prazo: o admin também perde o painel', !r.admin && !r.staff, r);
r = await poderes(gestor);
check('e o gestor também', !r.staff && !r.orders, r);
const [registo] = await q(`select count(*)::int n from public.security_audit_log where table_name = 'staff_mfa_policy'`);
check('cada mudança dos administradores fica no registo de segurança', registo?.n === 2, registo);

console.log(`\n${ok} cenários certos, ${fail} falhados`);
if (fail) process.exit(1);
