-- Permite que o ADMIN leia os vínculos professor × turma da própria escola.
-- (Sem isso o RLS devolve 0 linhas e a página mostra "nenhuma turma vinculada".)
-- Rodar no SQL Editor do Supabase com role = postgres.

create or replace function public.admin_da_escola_do(p_prof uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.perfis adm
    join public.perfis prof on prof.escola_id = adm.escola_id
    where adm.id = auth.uid() and adm.papel = 'admin' and prof.id = p_prof
  );
$$;

drop policy if exists "admin le vinculos da escola" on public.professor_turmas;
create policy "admin le vinculos da escola"
  on public.professor_turmas for select to authenticated
  using (public.admin_da_escola_do(professor_id));
