-- Mudar um aluno de turma, e não apagar turmas com alunos.
--
-- 1. public.mudar_de_turma(matricula, turma): fecha a matrícula activa (estado `transferida`) e abre
--    outra na turma nova, do mesmo ano lectivo, numa só transacção. Feito em duas chamadas pelo
--    site, uma falha a meio deixava o aluno sem matrícula activa (ou com duas, se a ordem fosse a
--    outra). Mesmas regras da RLS: só com `gerir_turmas` na escola da matrícula, e a turma nova
--    tem de ser da mesma escola e do mesmo ano (as chaves compostas confirmam-no também).
--
-- 2. Apagar uma turma (ou um ano lectivo) apagava em cascata as matrículas (migração
--    alunos_turmas_matriculas). Passa a ser recusado enquanto houver matrículas activas: primeiro
--    mudam-se ou anulam-se. Só para o pedido directo (`pg_trigger_depth() = 1`): apagar a escola
--    inteira, que é da administração da rede, continua a levar tudo em cascata.
--
-- Reverter: drop function public.mudar_de_turma(uuid, uuid); drop trigger turmas_sem_alunos on
-- public.turmas; drop trigger anos_lectivos_sem_alunos on public.anos_lectivos; drop function
-- private.turmas_sem_alunos(), private.anos_lectivos_sem_alunos().

create or replace function public.mudar_de_turma(p_matricula uuid, p_turma uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.matriculas%rowtype;
  v_nova uuid;
begin
  select * into m from public.matriculas where id = p_matricula for update;
  -- Sem permissão responde como se a matrícula não existisse: não diz que existe noutra escola.
  if not found or not private.pode_na_escola(m.escola_id, 'gerir_turmas') then
    raise exception 'Matrícula não encontrada' using errcode = 'P0002';
  end if;
  if m.estado <> 'activa' then
    raise exception 'Só uma matrícula activa muda de turma' using errcode = '22023';
  end if;
  if m.turma_id = p_turma then
    raise exception 'O aluno já está nessa turma' using errcode = '22023';
  end if;
  if not exists (select 1 from public.turmas t where t.id = p_turma and t.escola_id = m.escola_id and t.ano_lectivo_id = m.ano_lectivo_id) then
    raise exception 'A turma tem de ser desta escola e do mesmo ano lectivo' using errcode = '22023';
  end if;

  update public.matriculas set estado = 'transferida' where id = m.id;
  insert into public.matriculas (escola_id, aluno_id, turma_id, ano_lectivo_id)
  values (m.escola_id, m.aluno_id, p_turma, m.ano_lectivo_id)
  returning id into v_nova;
  return v_nova;
end;
$$;

revoke all on function public.mudar_de_turma(uuid, uuid) from public, anon;
grant execute on function public.mudar_de_turma(uuid, uuid) to authenticated, service_role;

create or replace function private.turmas_sem_alunos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1
     and exists (select 1 from public.matriculas m where m.turma_id = old.id and m.estado = 'activa') then
    raise exception 'A turma tem alunos matriculados: mude-os de turma ou anule as matrículas antes de a apagar'
      using errcode = '23503';
  end if;
  return old;
end;
$$;
revoke all on function private.turmas_sem_alunos() from public, anon, authenticated;

drop trigger if exists turmas_sem_alunos on public.turmas;
create trigger turmas_sem_alunos before delete on public.turmas
  for each row execute function private.turmas_sem_alunos();

create or replace function private.anos_lectivos_sem_alunos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1
     and exists (select 1 from public.matriculas m where m.ano_lectivo_id = old.id and m.estado = 'activa') then
    raise exception 'O ano lectivo tem alunos matriculados: anule ou conclua as matrículas antes de o apagar'
      using errcode = '23503';
  end if;
  return old;
end;
$$;
revoke all on function private.anos_lectivos_sem_alunos() from public, anon, authenticated;

drop trigger if exists anos_lectivos_sem_alunos on public.anos_lectivos;
create trigger anos_lectivos_sem_alunos before delete on public.anos_lectivos
  for each row execute function private.anos_lectivos_sem_alunos();
