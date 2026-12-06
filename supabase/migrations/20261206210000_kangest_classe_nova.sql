-- Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

-- A turma do KanGest de uma classe que o site não tem (docs/GESTAO-ESCOLAR.md §8).
--
-- Até aqui, uma turma do KanGest cuja classe o site não tinha era recusada, e a escola tinha de criar a classe no
-- painel. Agora o site procura a classe pelo nome e depois pelo número à frente («7.ª classe» → a de ordem 7), como
-- antes, e, se não houver nenhuma, cria-a com esse nome e essa ordem, com as regras de nota do nível (como as classes
-- de base: até à 6.ª de 0 a 10, positiva a partir de 5; da 7.ª em diante de 0 a 20, a partir de 10; sem negativas nas
-- classes de exame, 6.ª, 9.ª, 12.ª e 13.ª). A área pedagógica acerta-as e junta o plano curricular no painel. A
-- iniciação e o pré-escolar, sem número, são a ordem 0. Uma classe sem número nenhum continua recusada: o site não
-- sabe onde a pôr.

create or replace function private.escola_classe_do_texto(p text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v uuid;
  v_n int;
  v_nome text := left(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'), 60);
  v_chave text := private.escola_chave(p);
  v_ciclo text;
begin
  select c.id into v from public.classes c where private.escola_chave(c.nome) = v_chave limit 1;
  if v is not null then return v; end if;
  v_n := nullif(substring(v_nome from '^([0-9]{1,2})'), '')::int;
  if v_n is null and (v_chave like 'iniciacao%' or v_chave like 'preescolar%' or v_chave like 'preprimari%') then
    v_n := 0;
  end if;
  if v_n is null or v_n > 20 or length(v_nome) < 2 then return null; end if;
  select c.id into v from public.classes c where c.ordem = v_n;
  if v is not null then return v; end if;

  -- não há: cria-se, com as regras do nível
  v_ciclo := case when v_chave like 'preescolar%' then 'pre_escolar' when v_n <= 6 then 'primario'
                  when v_n <= 9 then 'i_ciclo' else 'ii_ciclo' end;
  insert into public.classes (nome, ordem, ciclo, nota_maxima, nota_minima, max_negativas)
  values (v_nome, v_n, v_ciclo,
          case when v_n <= 6 then 10 else 20 end,
          case when v_n <= 6 then 5 else 10 end,
          case when v_n in (6, 9, 12, 13) then 0 else 2 end)
  returning id into v;
  perform private.audit_write('classes', v::text, 'insert',
    format('Classe «%s» criada pelo KanGest da escola (uma turma dela chegou e o site não a tinha)', v_nome),
    jsonb_build_object('ordem', v_n, 'ciclo', v_ciclo), false);
  return v;
end $$;
revoke all on function private.escola_classe_do_texto(text) from public, anon, authenticated;
