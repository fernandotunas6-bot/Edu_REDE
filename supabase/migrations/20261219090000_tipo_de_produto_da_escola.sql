-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- Sem a Livraria, 2.º corte (docs/PASSAGEM-EDU-REDE.md 3.5): a loja é só a da escola.
--
-- 1. Um produto novo sem tipo é um «Produto da escola» (antes era um livro). Os tipos da Livraria e da igreja
--    (bíblias e hinários, lições e revistas, música) deixam de se oferecer no painel (app/web/src/lib/productTypes.js);
--    a base continua a aceitá-los, para os produtos antigos e o histórico das vendas não ficarem inválidos.
-- 2. Nenhum produto ganha editora por omissão: um manual tem a editora que se escrever; um uniforme não tem nenhuma.
--    A língua «Português» por omissão fica só nos manuais e livros de leitura.
-- 3. O catálogo da Livraria que as migrações antigas trazem (os livros da Editora, as bíblias, os hinários, as lições,
--    os artigos da igreja e dos Desbravadores, o catálogo do KiGest) fica inactivo: deixa de aparecer na loja da
--    escola. Não se apaga, porque as encomendas, os movimentos do stock e a produção apontam para estes produtos; o
--    painel pode voltar a activar um a um.
-- 4. As edições digitais (PDF) também eram da Livraria: nenhum produto nem variante fica digital. O painel já não as
--    oferece, e a biblioteca da conta saiu do site.

alter table public.stock_books alter column product_type set default 'escola';

-- O mesmo gatilho de 20261206233000_loja_da_escola, com o tipo «escola» por omissão e sem editora por omissão.
create or replace function public.stock_books_before_save()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_prefix text;
  v_threshold int;
  v_code text;
  v_next int;
begin
  select nullif(s.book_code_prefix, ''), s.low_stock_threshold
    into v_prefix, v_threshold
  from public.site_settings s
  order by s.created asc, s.id desc
  limit 1;
  new.product_type := coalesce(nullif(btrim(new.product_type), ''), 'escola');
  v_prefix := case when new.product_type = 'livro' then coalesce(v_prefix, 'LIV-') else public.product_code_prefix(new.product_type) end;
  v_threshold := coalesce(v_threshold, 5);

  new.book_code := upper(btrim(coalesce(new.book_code, '')));
  if new.book_code = '' then
    loop
      insert into private.product_code_counters as c (prefix, last_value) values (v_prefix, 1)
      on conflict (prefix) do update set last_value = c.last_value + 1
      returning c.last_value into v_next;
      v_code := v_prefix || lpad(v_next::text, 3, '0');
      exit when not exists (select 1 from public.stock_books b where b.book_code = v_code);
    end loop;
    new.book_code := v_code;
  end if;
  if coalesce(new.sku, '') = '' then new.sku := new.book_code; end if;
  if coalesce(new.language, '') = '' and new.product_type = 'livro' then new.language := 'Português'; end if;
  if coalesce(new.price, 0) < 0 then new.price := 0; end if;
  if coalesce(new.stock, 0) < 0 then new.stock := 0; end if;
  new.cover := public.normalize_drive_url(new.cover);
  new.author_photo := public.normalize_drive_url(new.author_photo);
  if coalesce(new.stock, 0) <= 0 then
    new.stock_alert := true; new.stock_low := false;
  elsif new.stock <= v_threshold then
    new.stock_low := true; new.stock_alert := false;
  else
    new.stock_low := false; new.stock_alert := false;
  end if;
  return new;
end;
$function$;

-- O catálogo da Livraria: os tipos que só a Livraria vendia, o que veio do KiGest e o que tem a editora da Livraria,
-- da Casa Publicadora, da Sociedade Bíblica ou da igreja.
update public.stock_books
set active = false, featured = false
where active
  and (
    product_type in ('biblia', 'revista', 'musica', 'desbravadores', 'vestuario')
    or coalesce(kigest_ref, '') <> ''
    or publisher in (
      'Livraria e Editora Adventista', 'Livraria Adventista', 'Casa Publicadora Brasileira',
      'Sociedade Bíblica do Brasil', 'União Angolana dos Adventistas do Sétimo Dia',
      'Divisão África Austral-Oceano Índico'
    )
  );

-- Sem edições digitais: nem no produto, nem nas variantes (a chave «digital» de cada elemento de versions).
update public.stock_books set digital = false where digital;
update public.stock_books b
set versions = (
  select jsonb_agg(case when jsonb_typeof(e.v) = 'object' then e.v - 'digital' else e.v end order by e.o)
  from jsonb_array_elements(b.versions) with ordinality as e(v, o)
)
where jsonb_typeof(b.versions) = 'array'
  and exists (select 1 from jsonb_array_elements(b.versions) x(v) where jsonb_typeof(x.v) = 'object' and x.v ? 'digital');

comment on column public.stock_books.product_type is
  'O tipo do produto (app/web/src/lib/productTypes.js). Edu_REDE: escola (por omissão), uniforme, papelaria, didatico, alimentar e livro (manuais e livros de leitura) são a loja da escola; os comestíveis (alimentar) só se levantam na escola. biblia, revista e musica são da Livraria: a base aceita-os, o painel já não os oferece.';
