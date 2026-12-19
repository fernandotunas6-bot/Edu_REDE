// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O site do colégio: as notícias e o calendário escolar (migração 20261208090000_site_do_colegio), com as
// migrações reais:
//   PGLITE_MODULE=… node scripts/pglite/site-do-colegio.mjs supabase/migrations
// Instruções em base.mjs e em docs/GESTAO-ESCOLAR.md §15.
import { freshDb } from './base.mjs';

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
const como = (role, sub, email, sql, params = []) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claim.sub', $2, true),
                         set_config('request.jwt.claim.email', $3, true), set_config('request.headers', '{}', true)`, [role, sub || '', email || '']);
  await tx.exec(`set local role ${role}`);
  return (await tx.query(sql, params)).rows;
});
const user = async (email, role = 'member', permissions = {}) => {
  const [u] = await q(`insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id`, [email]);
  await q(`update public.profiles set role = $2, permissions = $3::jsonb where id = $1`, [u.id, role, JSON.stringify(permissions)]);
  return { id: u.id, email };
};
const as = (u, sql, params) => como('authenticated', u.id, u.email, sql, params);
const anon = (sql, params) => como('anon', null, null, sql, params);

const direccao = await user('direccao@escola.ao', 'manager', { escola_direccao: true });
const secretaria = await user('secretaria@escola.ao', 'manager', { escola_secretaria: true });
const marketing = await user('marketing@escola.ao', 'manager', { manage_marketing: true });
const tesouraria = await user('tesouraria@escola.ao', 'manager', { escola_tesouraria: true });
const familia = await user('familia@exemplo.ao');

// 1. As notícias: quem escreve -----------------------------------------------------------------------------
const nova = (u, campos) => {
  const cols = Object.keys(campos);
  return as(u, `insert into public.escola_noticias (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning *`, Object.values(campos));
};
const [rascunho] = await nova(direccao, { slug: 'dia-aberto', titulo: '  Dia aberto da escola  ', resumo: 'Venha conhecer.', corpo: 'Texto todo.', categoria: 'evento' });
check('a direcção escreve uma notícia (rascunho, sem data)', rascunho && !rascunho.publicada && rascunho.publicada_em === null, rascunho);
check('o título fica sem espaços à volta, e a autoria é de quem escreveu', rascunho.titulo === 'Dia aberto da escola' && rascunho.autor_id === direccao.id, rascunho);
const [porSecretaria] = await nova(secretaria, { slug: 'matriculas-abertas', titulo: 'Matrículas abertas', publicada: true, categoria: 'comunicado' });
check('a secretaria publica: a data é agora', porSecretaria.publicada && porSecretaria.publicada_em !== null, porSecretaria);
const [porMarketing] = await nova(marketing, { slug: 'olimpiadas', titulo: 'Medalha nas olimpíadas de Matemática', publicada: true, categoria: 'conquista', destaque: true, imagem: 'https://exemplo.ao/olimpiadas.jpg' });
check('quem gere a publicidade também publica', !!porMarketing?.id);
await raises('a tesouraria não escreve notícias', () => nova(tesouraria, { slug: 'x-tes', titulo: 'Da tesouraria' }), /row-level security|permission/);
await raises('uma família não escreve notícias', () => nova(familia, { slug: 'x-fam', titulo: 'Da família' }), /row-level security|permission/);
await raises('ninguém escolhe o autor à mão', () => nova(direccao, { slug: 'x-autor', titulo: 'Com autor', autor_id: familia.id }), /permission/);

// As regras do conteúdo.
await raises('um endereço com espaços ou maiúsculas', () => nova(direccao, { slug: 'Dia Aberto', titulo: 'Título bom' }), /escola_noticias_slug/);
await raises('o mesmo endereço duas vezes', () => nova(direccao, { slug: 'dia-aberto', titulo: 'Outro dia aberto' }), /duplicate|unique/);
await raises('um título curto demais', () => nova(direccao, { slug: 'curto', titulo: ' a ' }), /escola_noticias_titulo/);
await raises('uma categoria que não existe', () => nova(direccao, { slug: 'cat', titulo: 'Categoria má', categoria: 'fofoca' }), /escola_noticias_categoria/);
await raises('uma imagem javascript:', () => nova(direccao, { slug: 'img', titulo: 'Imagem má', imagem: 'javascript:alert(1)' }), /escola_noticias_imagem/);
await raises('uma imagem de outro protocolo', () => nova(direccao, { slug: 'img2', titulo: 'Imagem má', imagem: 'http://exemplo.ao/a.jpg' }), /escola_noticias_imagem/);
const [agendada] = await nova(direccao, { slug: 'ferias-da-pascoa', titulo: 'Férias da Páscoa', publicada: true, publicada_em: new Date(Date.now() + 3 * 86400e3).toISOString() });
check('uma publicação agendada guarda a data escolhida', new Date(agendada.publicada_em) > new Date(), agendada);

// 2. O que o público vê --------------------------------------------------------------------------------------
const slugsDoPublico = (await anon(`select slug from public.escola_noticias order by slug`)).map((r) => r.slug);
check('o público só lê as publicadas já chegadas (nem rascunho nem agendada)', slugsDoPublico.join() === 'matriculas-abertas,olimpiadas', slugsDoPublico);
check('quem gere o site lê tudo', (await as(secretaria, `select id from public.escola_noticias`)).length === 4);
check('uma família lê só as publicadas', (await as(familia, `select id from public.escola_noticias`)).length === 2);
const lista = async (sql, params) => (await anon(sql, params))[0].r;
let pub = await lista(`select public.escola_noticias_publicas() as r`);
check('a lista pública: as mais recentes primeiro', pub.map((n) => n.slug).join() === 'olimpiadas,matriculas-abertas', pub);
check('sem o texto todo nem o autor', !('corpo' in pub[0]) && !('autor_id' in pub[0]) && pub[0].destaque === true, pub[0]);
pub = await lista(`select public.escola_noticias_publicas(10, null, 'comunicado') as r`);
check('por categoria', pub.map((n) => n.slug).join() === 'matriculas-abertas', pub);
pub = await lista(`select public.escola_noticias_publicas(1) as r`);
const seguinte = await lista(`select public.escola_noticias_publicas(1, $1::timestamptz) as r`, [pub[0].publicada_em]);
check('às páginas: a seguinte começa depois da última vista', pub[0].slug === 'olimpiadas' && seguinte.map((n) => n.slug).join() === 'matriculas-abertas', { pub, seguinte });
check('o limite tem tecto', (await lista(`select public.escola_noticias_publicas(1000) as r`)).length === 2);

const uma = await lista(`select public.escola_noticia($1) as r`, ['  OLIMPIADAS ']);
check('uma notícia pelo endereço, com o texto todo', uma?.slug === 'olimpiadas' && 'corpo' in uma, uma);
check('e as outras para «Mais notícias», sem ela', uma.mais.map((n) => n.slug).join() === 'matriculas-abertas', uma.mais);
check('um rascunho não se abre pelo endereço', (await lista(`select public.escola_noticia('dia-aberto') as r`)) === null);
check('uma agendada também não', (await lista(`select public.escola_noticia('ferias-da-pascoa') as r`)) === null);

// Publicar o rascunho e despublicar.
await as(direccao, `update public.escola_noticias set publicada = true where id = $1`, [rascunho.id]);
check('publicar o rascunho põe-no no site', (await lista(`select public.escola_noticias_publicas() as r`)).some((n) => n.slug === 'dia-aberto'));
await as(direccao, `update public.escola_noticias set publicada = false where id = $1`, [rascunho.id]);
check('e despublicar tira-o', !(await lista(`select public.escola_noticias_publicas() as r`)).some((n) => n.slug === 'dia-aberto'));
check('a tesouraria não muda notícias', (await as(tesouraria, `update public.escola_noticias set titulo = 'Mudado' returning id`)).length === 0);
await as(marketing, `delete from public.escola_noticias where id = $1`, [agendada.id]);
check('quem gere o site apaga', (await q(`select id from public.escola_noticias where id = $1`, [agendada.id])).length === 0);

// 3. O calendário -------------------------------------------------------------------------------------------
const evento = (u, campos) => {
  const cols = Object.keys(campos);
  return as(u, `insert into public.escola_eventos (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning *`, Object.values(campos));
};
const [reuniao] = await evento(secretaria, { titulo: 'Reunião de pais da 7.ª classe', tipo: 'reuniao', inicio: '2027-02-10', hora: '15:30', local: ' Salão nobre ' });
check('a secretaria marca uma reunião (o local sem espaços à volta)', reuniao.local === 'Salão nobre' && reuniao.fim === null, reuniao);
const [ferias] = await evento(direccao, { titulo: 'Férias do Carnaval', tipo: 'ferias', inicio: '2027-02-08', fim: '2027-02-09' });
const [umDia] = await evento(direccao, { titulo: 'Feriado nacional', tipo: 'feriado', inicio: '2027-02-04', fim: '2027-02-04' });
check('um fim igual ao início é um dia só', umDia.fim === null, umDia);
await evento(direccao, { titulo: 'Conselho de notas (interno)', tipo: 'evento', inicio: '2027-02-12', publico: false });
await raises('o fim antes do início', () => evento(direccao, { titulo: 'Ao contrário', inicio: '2027-02-10', fim: '2027-02-01' }), /escola_eventos_datas/);
await raises('uma hora que não existe', () => evento(direccao, { titulo: 'Hora má', inicio: '2027-02-10', hora: '25:00' }), /escola_eventos_hora/);
await raises('um tipo que não existe', () => evento(direccao, { titulo: 'Tipo mau', inicio: '2027-02-10', tipo: 'festa' }), /escola_eventos_tipo/);
await raises('a tesouraria não marca eventos', () => evento(tesouraria, { titulo: 'Da tesouraria', inicio: '2027-02-10' }), /row-level security|permission/);
check('o público não vê os eventos internos', (await anon(`select titulo from public.escola_eventos`)).length === 3);

// O ano lectivo e os trimestres entram no calendário.
const [ano] = await q(`insert into public.anos_lectivos (nome, inicio, fim, activo) values ('2026/2027', '2026-09-01', '2027-07-31', true) returning id`);
await q(`update public.trimestres set inicio = '2026-09-01', fim = '2026-12-11' where ano_lectivo_id = $1 and numero = 1`, [ano.id]);
await q(`update public.trimestres set inicio = '2027-01-11', fim = '2027-04-02' where ano_lectivo_id = $1 and numero = 2`, [ano.id]);
const cal = await lista(`select public.escola_calendario_publico('2027-02-01', '2027-04-30') as r`);
const titulos = cal.map((e) => e.titulo);
check('o calendário junta os eventos públicos e o fim do 2.º trimestre, por data', titulos.join(' | ')
  === 'Feriado nacional | Férias do Carnaval | Reunião de pais da 7.ª classe | Fim do 2.º trimestre (2026/2027)', titulos);
check('sem os eventos internos', !titulos.some((t) => /interno/.test(t)));
check('cada um diz de onde vem e de que tipo é', cal.find((e) => e.origem === 'trimestre')?.tipo === 'escola' && cal.find((e) => e.titulo === 'Férias do Carnaval').fim === '2027-02-09', cal);
const comOAno = await lista(`select public.escola_calendario_publico('2026-08-25', '2026-09-05') as r`);
check('o início do ano lectivo e do 1.º trimestre', comOAno.map((e) => e.titulo).join(' | ') === 'Início do 1.º trimestre (2026/2027) | Início do ano lectivo 2026/2027', comOAno);
const meio = await lista(`select public.escola_calendario_publico('2027-02-09', '2027-02-09') as r`);
check('um evento de vários dias aparece em qualquer dia dele', meio.map((e) => e.titulo).join() === 'Férias do Carnaval', meio);
const porOmissao = await lista(`select public.escola_calendario_publico() as r`);
check('sem datas, de hoje a 90 dias (sem erro)', Array.isArray(porOmissao), porOmissao);
await raises('o fim antes do início do período', () => lista(`select public.escola_calendario_publico('2027-03-01', '2027-02-01') as r`), /depois do início/);
await raises('mais de um ano de cada vez', () => lista(`select public.escola_calendario_publico('2026-01-01', '2027-06-01') as r`), /um ano de cada vez/);
await as(direccao, `delete from public.escola_eventos where id = $1`, [ferias.id]);
check('apagar um evento tira-o do calendário', !(await lista(`select public.escola_calendario_publico('2027-02-01', '2027-02-28') as r`)).some((e) => e.titulo === 'Férias do Carnaval'));

// 4. As imagens das notícias no balde media ------------------------------------------------------------------
const pode = async (u) => (await as(u, `select private.can_write_media('escola_site/uploads/foto.jpg') as r`))[0].r;
check('a direcção e quem gere a publicidade carregam imagens das notícias', (await pode(direccao)) && (await pode(marketing)));
check('a tesouraria não', !(await pode(tesouraria)));
check('as outras pastas continuam como eram', (await as(marketing, `select private.can_write_media('anuncios/a/x.jpg') as r`))[0].r === true
  && (await as(direccao, `select private.can_write_media('stock_books/x.jpg') as r`))[0].r === false);

console.log(`site-do-colegio: ${ok} ok, ${fail} falhas`);
if (fail) process.exit(1);
