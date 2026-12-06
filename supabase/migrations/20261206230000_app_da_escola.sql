-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).
--
-- A app do telemóvel da escola tem identidade própria (ao.edurede.escola, docs/APPS.md) e diz-se no navegador
-- `EduRedeEscola/1 (Android)` ou `(iOS)` (o `appendUserAgent` do app/mobile/capacitor.config.json). Os aparelhos em uso
-- (Utilizadores, no painel) passam a reconhecê-la por aí; o `LivrariaAdventistaApp/…` da app da Livraria, que não entra
-- neste projecto, conta como navegador. O resto da função fica igual à da migração 20261201120000.
--
-- Reverter: correr outra vez a função da migração 20261201120000_aparelhos_em_uso.

create or replace function public.admin_aparelhos_em_uso(p_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_resultado jsonb;
begin
  select coalesce(array_agg(distinct i), '{}'::uuid[]) into v_ids
    from (select unnest(coalesce(p_ids, '{}'::uuid[])) as i limit 200) x
   where i is not null;
  if cardinality(v_ids) = 0 then
    return '{}'::jsonb;
  end if;

  with sessoes as (
    -- as do Auth: a app da escola, o KanGest (entrada pela senha ou pelo Google) e o navegador
    select s.user_id,
           case
             when s.user_agent ilike '%EduRedeEscola/%(Android)%' then 'android'
             when s.user_agent ilike '%EduRedeEscola/%(iOS)%' then 'ios'
             when s.user_agent ilike 'KanGest/%' then 'kangest'
             else 'web'
           end as tipo,
           greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC') as visto,
           null::text as posto
      from auth.sessions s
     where s.user_id = any (v_ids)
       and (s.not_after is null or s.not_after > now())
    union all
    -- as abertas no KanGest com a conta do site (o KanGest diz quando a viu pela última vez, a cada volta)
    select u.id, 'kangest', k.visto_em, p.nome
      from auth.users u
      join public.kangest_sessoes k on k.conta_site and lower(k.login) = lower(u.email) and k.fim is null
      join public.kangest_postos p on p.id = k.posto_id and p.revogado_em is null
     where u.id = any (v_ids)
  ),
  ultimas as (
    select user_id, tipo, max(visto) as visto,
           (array_agg(posto order by visto desc) filter (where posto is not null))[1] as posto
      from sessoes
     where visto > now() - interval '30 days'
     group by user_id, tipo
  )
  select coalesce(jsonb_object_agg(user_id::text, por_tipo), '{}'::jsonb) into v_resultado
    from (
      select user_id,
             jsonb_object_agg(tipo, jsonb_strip_nulls(jsonb_build_object('visto', visto, 'posto', posto))) as por_tipo
        from ultimas
       group by user_id
    ) z;
  return v_resultado;
end;
$$;

comment on function public.admin_aparelhos_em_uso(uuid[]) is
  'Para Utilizadores no painel: por pessoa, a última vez vista na app do telemóvel (android/ios), no KanGest e no navegador (30 dias).';
revoke all on function public.admin_aparelhos_em_uso(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_aparelhos_em_uso(uuid[]) to service_role;
