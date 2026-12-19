-- O ecrã dos membros da escola: ver quem pertence, com nome e email, e acrescentar pelo email.
--
-- A RLS de `escola_membros` (migração escolas_multi_tenant) já decide quem vê e quem muda as
-- pertenças, mas o site não chega ao nome nem ao email das outras pessoas (`profiles` só mostra o
-- próprio perfil), nem encontra a conta de alguém pelo email. Duas funções `security definer`,
-- com as mesmas regras das políticas:
--
--   public.membros_da_escola(escola)                       os membros, com nome e email, a quem
--                                                          tem `gerir_membros` nessa escola; aos
--                                                          outros, nenhuma linha
--   public.adicionar_membro_por_email(escola, email, papel, permissoes)
--                                                          acrescenta (ou reactiva) a pertença de
--                                                          uma conta que já existe
--
-- O email só é procurado para quem gere os membros da escola. A pessoa tem de ter criado conta
-- antes: não se criam contas em nome de ninguém.
--
-- Activar, desactivar, mudar permissões e retirar fazem-se na própria tabela, pela RLS.
--
-- Reverter: drop function public.membros_da_escola(uuid), public.adicionar_membro_por_email(uuid, text, text, jsonb).

create or replace function public.membros_da_escola(p_escola uuid)
returns table (
  id uuid, user_id uuid, nome text, email text, papel text, permissoes jsonb, activo boolean, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.user_id, coalesce(nullif(btrim(p.name), ''), u.email, '') as nome, coalesce(u.email, p.email, '') as email,
         m.papel, m.permissoes, m.activo, m.created_at
  from public.escola_membros m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.escola_id = p_escola
    and private.pode_na_escola(p_escola, 'gerir_membros')
  order by m.activo desc,
           array_position(array['direccao', 'secretaria', 'tesouraria', 'professor', 'encarregado', 'aluno'], m.papel),
           nome;
$$;

create or replace function public.adicionar_membro_por_email(
  p_escola uuid, p_email text, p_papel text, p_permissoes jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_id uuid;
  v_perms jsonb := coalesce(p_permissoes, '{}'::jsonb);
begin
  if not private.pode_na_escola(p_escola, 'gerir_membros') then
    raise exception 'Sem permissão para gerir os membros desta escola' using errcode = '42501';
  end if;
  if not private.e_direccao(p_escola) then
    if p_papel = 'direccao' then
      raise exception 'Só a direcção põe alguém na direcção' using errcode = '42501';
    end if;
    if not private.permissoes_contidas(p_escola, v_perms) then
      raise exception 'Não pode dar permissões que não tem' using errcode = '42501';
    end if;
  end if;

  select u.id into v_user
  from auth.users u
  where lower(u.email) = lower(btrim(coalesce(p_email, ''))) and u.deleted_at is null
  limit 1;
  if v_user is null then
    raise exception 'Não há nenhuma conta com esse email: a pessoa tem de criar conta primeiro'
      using errcode = 'P0002';
  end if;

  insert into public.escola_membros (escola_id, user_id, papel, permissoes, criado_por)
  values (p_escola, v_user, p_papel, v_perms, auth.uid())
  on conflict (escola_id, user_id, papel)
    do update set activo = true, permissoes = excluded.permissoes
  returning escola_membros.id into v_id;
  return v_id;
end;
$$;

revoke all on function public.membros_da_escola(uuid) from public, anon;
revoke all on function public.adicionar_membro_por_email(uuid, text, text, jsonb) from public, anon;
grant execute on function public.membros_da_escola(uuid) to authenticated, service_role;
grant execute on function public.adicionar_membro_por_email(uuid, text, text, jsonb) to authenticated, service_role;
