-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- Os recibos do KanGest no site, um a um (docs/GESTAO-ESCOLAR.md §8).
--
-- Com um KanGest a mandar na escola, as facturas das propinas recebem-se lá, com o recibo fiscal (RC, ou a
-- factura-recibo FR de um emolumento pago na hora). Até aqui o site só via, em cada factura, o que faltava pagar. Agora
-- o KanGest manda também os recibos (sinc/escola.rs, depois das facturas): o número, quando, a forma de pagamento e o
-- que pagou de cada factura. No site, cada recibo fica em pagamentos_escolares (origem «kangest»), um por aluno: um
-- recibo do encarregado que pagou as propinas de dois irmãos fica nos dois, com o mesmo número e a parte de cada um. O
-- encarregado vê-os em «A minha escola», a tesouraria na ficha do aluno e na caixa do dia.
--
-- O que já está pago em cada factura continua a vir da factura (valor_pago): as linhas do recibo só dizem qual pagou
-- o quê. Um recibo do KanGest não se anula no site enquanto o KanGest manda: anula-se lá, e a anulação chega na volta
-- seguinte (fica no site, marcado como anulado).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. A chave do KanGest nos recibos
-- ---------------------------------------------------------------------------------------------------------------
alter table public.pagamentos_escolares
  add column if not exists kangest_posto uuid references public.kangest_postos (id) on delete set null,
  add column if not exists kangest_id bigint;
create unique index if not exists pagamentos_escolares_kangest_idx
  on public.pagamentos_escolares (kangest_posto, kangest_id, aluno_id) where kangest_id is not null;
create index if not exists pagamentos_escolares_kangest_posto_idx on public.pagamentos_escolares (kangest_posto);
comment on column public.pagamentos_escolares.kangest_id is
  'O recibo (RC) ou a factura-recibo (FR) no KanGest da escola. O número (recibo) é o do KanGest, e repete-se nos irmãos.';

-- O número é único nos recibos do site (REC-…); um recibo do KanGest com irmãos repete-o, um por aluno.
alter table public.pagamentos_escolares drop constraint if exists pagamentos_escolares_recibo_key;
create unique index if not exists pagamentos_escolares_recibo_idx on public.pagamentos_escolares (recibo) where kangest_id is null;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Só de leitura no site, enquanto o KanGest manda
-- ---------------------------------------------------------------------------------------------------------------
drop trigger if exists pagamentos_escolares_kangest on public.pagamentos_escolares;
create trigger pagamentos_escolares_kangest before update or delete on public.pagamentos_escolares
  for each row execute function private.escola_kangest_protege(
    'recibo', 'aluno_id', 'valor', 'metodo', 'referencia', 'recebido_em', 'anulado', 'motivo_anulacao');

-- As linhas: a sincronização escreve-as (edu.kangest); a tesouraria do site continua sem receber as facturas do KanGest.
create or replace function private.escola_kangest_pagamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_numero text;
begin
  if coalesce(current_setting('edu.kangest', true), '') = 'on' then
    return new;
  end if;
  select c.kangest_numero into v_numero from public.cobrancas c
  where c.id = new.cobranca_id and c.kangest_id is not null and private.escola_kangest_manda(c.kangest_posto);
  if found then
    raise exception 'Esta cobrança é uma factura do KanGest da escola (%): recebe-se lá, com o recibo fiscal.', nullif(v_numero, '');
  end if;
  return new;
end $$;

-- Anular: um recibo do KanGest diz logo onde se anula (antes de mexer nas cobranças).
create or replace function public.escola_anular_pagamento(p_pagamento uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.pagamentos_escolares%rowtype;
begin
  perform private.escola_exigir(array['escola_tesouraria']);
  if length(btrim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Diga o motivo da anulação.';
  end if;
  select * into v_p from public.pagamentos_escolares where id = p_pagamento for update;
  if not found then raise exception 'Recibo não encontrado.'; end if;
  if v_p.anulado then raise exception 'O recibo % já está anulado.', v_p.recibo; end if;
  if v_p.kangest_id is not null and private.escola_kangest_manda(v_p.kangest_posto) then
    raise exception 'O recibo % é do KanGest da escola: anula-se lá, e a anulação chega ao site na sincronização seguinte.', v_p.recibo;
  end if;

  update public.cobrancas c set valor_pago = c.valor_pago - pc.valor
  from public.pagamento_cobrancas pc
  where pc.pagamento_id = p_pagamento and pc.cobranca_id = c.id;

  update public.pagamentos_escolares
  set anulado = true, anulado_em = now(), anulado_por = auth.uid(), motivo_anulacao = left(btrim(p_motivo), 300)
  where id = p_pagamento;

  perform private.audit_write('pagamentos_escolares', p_pagamento::text, 'update',
    'Recibo ' || v_p.recibo || ' anulado (' || v_p.valor || ' Kz): ' || left(btrim(p_motivo), 200),
    jsonb_build_object('valor', v_p.valor), true);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. A recepção de um recibo
-- ---------------------------------------------------------------------------------------------------------------
-- i: { tipo: 'recibo', id, numero, data (a hora do KanGest, em Luanda), metodo (numerario, transferencia, multicaixa,
-- tpa, deposito ou outro), anulado, motivo, linhas: [{ cobranca_id (a factura no KanGest), valor (cêntimos) }] }.
-- Devolve { estado, erro }: «espera» enquanto uma das facturas não chegou ao site.
create or replace function private.kangest_escola_recibo(p_posto uuid, i jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kid bigint := case when jsonb_typeof(i -> 'id') = 'number' then (i ->> 'id')::bigint end;
  v_numero text := left(btrim(coalesce(i ->> 'numero', '')), 60);
  v_linhas jsonb := case when jsonb_typeof(i -> 'linhas') = 'array' then i -> 'linhas' else '[]'::jsonb end;
  v_metodo text := case when i ->> 'metodo' in ('numerario', 'transferencia', 'multicaixa', 'tpa', 'deposito', 'outro')
                        then i ->> 'metodo' else 'outro' end;
  v_anulado boolean := coalesce(jsonb_typeof(i -> 'anulado') = 'boolean' and (i ->> 'anulado')::boolean, false);
  v_motivo text := left(coalesce(nullif(btrim(i ->> 'motivo'), ''), 'Anulado no KanGest.'), 300);
  v_quando timestamptz;
  v_falta text;
  v_pag uuid;
  v_antes boolean;
  v_alunos uuid[] := '{}';
  r record;
begin
  if v_kid is null or v_kid <= 0 then
    return jsonb_build_object('estado', 'recusada', 'erro', 'Sem id.');
  end if;
  if v_numero = '' then
    return jsonb_build_object('estado', 'recusada', 'erro', 'O recibo não tem número.');
  end if;
  if jsonb_array_length(v_linhas) = 0 or jsonb_array_length(v_linhas) > 100 then
    return jsonb_build_object('estado', 'recusada', 'erro', 'O recibo não diz que facturas da escola pagou.');
  end if;
  begin
    v_quando := case when (i ->> 'data') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
                     then (left(replace(i ->> 'data', 'T', ' '), 19))::timestamp at time zone 'Africa/Luanda' end;
  exception when others then
    v_quando := null;
  end;

  -- todas as facturas que pagou têm de estar no site
  select string_agg(coalesce(x ->> 'cobranca_id', '?'), ', ') into v_falta
  from jsonb_array_elements(v_linhas) x
  where jsonb_typeof(x -> 'cobranca_id') <> 'number'
     or not exists (select 1 from public.cobrancas c where c.kangest_posto = p_posto and c.kangest_id = (x ->> 'cobranca_id')::bigint);
  if v_falta is not null then
    return jsonb_build_object('estado', 'espera', 'erro', 'Uma das facturas deste recibo ainda não chegou ao site.');
  end if;

  -- um recibo por aluno, com a parte dele
  for r in
    select c.aluno_id, sum(round((x ->> 'valor')::numeric / 100, 2)) as valor
    from jsonb_array_elements(v_linhas) x
    join public.cobrancas c on c.kangest_posto = p_posto and c.kangest_id = (x ->> 'cobranca_id')::bigint
    where jsonb_typeof(x -> 'valor') = 'number' and (x ->> 'valor')::numeric > 0
    group by c.aluno_id
  loop
    select p.id, p.anulado into v_pag, v_antes from public.pagamentos_escolares p
    where p.kangest_posto = p_posto and p.kangest_id = v_kid and p.aluno_id = r.aluno_id;
    if v_pag is null then
      insert into public.pagamentos_escolares (recibo, aluno_id, valor, metodo, escola_id, origem, observacoes, recebido_em,
        anulado, anulado_em, motivo_anulacao, kangest_posto, kangest_id)
      values (v_numero, r.aluno_id, r.valor, v_metodo, (select a.escola_id from public.alunos a where a.id = r.aluno_id), 'kangest',
        '', coalesce(v_quando, now()),
        v_anulado, case when v_anulado then now() end, case when v_anulado then v_motivo else '' end, p_posto, v_kid)
      returning id into v_pag;
    else
      update public.pagamentos_escolares set
        recibo = v_numero, valor = r.valor, metodo = v_metodo, recebido_em = coalesce(v_quando, recebido_em),
        anulado = v_anulado,
        anulado_em = case when v_anulado then coalesce(anulado_em, now()) end,
        motivo_anulacao = case when v_anulado then v_motivo else '' end
      where id = v_pag;
      if v_anulado and not v_antes then
        perform private.audit_write('pagamentos_escolares', v_pag::text, 'update',
          'Recibo ' || v_numero || ' do KanGest anulado lá (' || r.valor || ' Kz): ' || left(v_motivo, 200),
          jsonb_build_object('valor', r.valor), false);
      end if;
    end if;
    -- as linhas: que factura do aluno pagou quanto (o que está pago vem da factura)
    delete from public.pagamento_cobrancas where pagamento_id = v_pag;
    insert into public.pagamento_cobrancas (pagamento_id, cobranca_id, valor)
    select v_pag, c.id, sum(round((x ->> 'valor')::numeric / 100, 2))
    from jsonb_array_elements(v_linhas) x
    join public.cobrancas c on c.kangest_posto = p_posto and c.kangest_id = (x ->> 'cobranca_id')::bigint
    where c.aluno_id = r.aluno_id and jsonb_typeof(x -> 'valor') = 'number' and (x ->> 'valor')::numeric > 0
    group by c.id;
    v_alunos := v_alunos || r.aluno_id;
    v_pag := null;
  end loop;

  if cardinality(v_alunos) = 0 then
    return jsonb_build_object('estado', 'recusada', 'erro', 'O recibo não tem valores.');
  end if;
  -- um aluno que deixou de estar no recibo sai dele
  delete from public.pagamentos_escolares p
  where p.kangest_posto = p_posto and p.kangest_id = v_kid and not (p.aluno_id = any (v_alunos));
  return jsonb_build_object('estado', 'feita');
end $$;
revoke all on function private.kangest_escola_recibo(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. A recepção da escola passa a conhecer os recibos
-- ---------------------------------------------------------------------------------------------------------------
-- A recepção dos outros registos (anos, turmas, alunos, matrículas e facturas) fica como estava, com outro nome; a
-- pública passa os recibos à de cima e os outros a ela, pela ordem em que vieram (as facturas antes dos recibos).
alter function public.kangest_escola_do_posto(uuid, jsonb) rename to kangest_escola_do_posto_registos;
alter function public.kangest_escola_do_posto_registos(uuid, jsonb) set schema private;
revoke all on function private.kangest_escola_do_posto_registos(uuid, jsonb) from public, anon, authenticated, service_role;

create or replace function public.kangest_escola_do_posto(p_posto uuid, p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  i jsonb;
  v_out jsonb := '[]'::jsonb;
  v_lote jsonb := '[]'::jsonb;
  v_r jsonb;
begin
  if not exists (select 1 from public.kangest_postos p where p.id = p_posto and p.manda_escola and p.estado = 'activo') then
    raise exception 'Este KanGest não manda na escola (painel → Configurações → KanGest → Postos).';
  end if;
  perform set_config('edu.kangest', 'on', true);
  for i in select value from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 200 loop
    if i ->> 'tipo' = 'recibo' then
      if jsonb_array_length(v_lote) > 0 then
        v_out := v_out || private.kangest_escola_do_posto_registos(p_posto, v_lote);
        v_lote := '[]'::jsonb;
      end if;
      begin
        v_r := private.kangest_escola_recibo(p_posto, i);
      exception when others then
        v_r := jsonb_build_object('estado', 'erro', 'erro', left(sqlerrm, 300));
      end;
      v_out := v_out || jsonb_build_array(jsonb_build_object('tipo', 'recibo', 'id', i -> 'id') || v_r);
    else
      v_lote := v_lote || jsonb_build_array(i);
    end if;
  end loop;
  if jsonb_array_length(v_lote) > 0 then
    v_out := v_out || private.kangest_escola_do_posto_registos(p_posto, v_lote);
  end if;
  return v_out;
end $$;
revoke all on function public.kangest_escola_do_posto(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.kangest_escola_do_posto(uuid, jsonb) to service_role;
