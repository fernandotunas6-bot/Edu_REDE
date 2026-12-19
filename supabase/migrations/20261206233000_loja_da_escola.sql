-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A loja da escola (pedido do dono a 6/12: «uma parte da loja para ser loja da escola, onde se possa comprar os
-- produtos da escola, uniformes e outros produtos comestíveis»). Os uniformes (com tamanhos), o material escolar e o
-- didáctico já eram tipos do catálogo. Entram dois:
--
--   escola     Produto da escola: com o nome e o emblema (agendas, mochilas, garrafas, cadernos)   ESC-001, ESC-002…
--   alimentar  Comestível / lanche: o que se compra para o intervalo                                ALI-001, ALI-002…
--
-- Os comestíveis levantam-se na escola: o checkout da Edge Function recusa outra entrega (checkoutRules.ts,
-- TIPOS_SO_NA_ESCOLA), e o carrinho só oferece o levantamento. A lista de tipos está também em
-- app/web/src/lib/productTypes.js: mudar um lado obriga a mudar o outro.
--
-- E a editora deixa de ser «Livraria Adventista» por omissão em tudo: só os livros, as bíblias e as lições têm editora.
-- Um uniforme ou um sumo com «Editora: Livraria Adventista» na ficha era o que o gatilho fazia até aqui.

alter table public.stock_books drop constraint if exists stock_books_product_type_check;
alter table public.stock_books add constraint stock_books_product_type_check check (product_type in (
  'livro', 'biblia', 'revista', 'papelaria', 'musica', 'vestuario', 'uniforme', 'didatico', 'desbravadores',
  'escola', 'alimentar'
));

create or replace function public.product_code_prefix(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'biblia' then 'BIB-'
    when 'revista' then 'REV-'
    when 'papelaria' then 'MAT-'
    when 'musica' then 'MUS-'
    when 'vestuario' then 'VES-'
    when 'uniforme' then 'UNI-'
    when 'didatico' then 'DID-'
    when 'desbravadores' then 'DBV-'
    when 'escola' then 'ESC-'
    when 'alimentar' then 'ALI-'
    else 'LIV-'
  end;
$$;

-- O mesmo gatilho de 20261105054213_tipos_de_produto, com a editora por omissão só nos livros.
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
  new.product_type := coalesce(nullif(btrim(new.product_type), ''), 'livro');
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
  if coalesce(new.publisher, '') = '' and new.product_type in ('livro', 'biblia', 'revista') then new.publisher := 'Livraria Adventista'; end if;
  if coalesce(new.language, '') = '' and new.product_type in ('livro', 'biblia', 'revista') then new.language := 'Português'; end if;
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

-- Os produtos que não são livros e ficaram com a editora do gatilho antigo.
update public.stock_books
set publisher = ''
where product_type not in ('livro', 'biblia', 'revista') and publisher = 'Livraria Adventista';

comment on column public.stock_books.product_type is
  'O tipo do produto (app/web/src/lib/productTypes.js). Edu_REDE: escola, uniforme, papelaria, didatico e alimentar são a loja da escola; os comestíveis (alimentar) só se levantam na escola.';
