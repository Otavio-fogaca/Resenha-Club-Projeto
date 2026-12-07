-- Resumo do acervo indexado (usado pelo WF1 > ramo "listar" da página Acervo).
-- Rodar no SQL Editor do Supabase com role = postgres.
create or replace function public.acervo_resumo()
returns table(file_id text, paginas bigint)
language sql stable security definer set search_path = public as $$
  select metadata->>'file_id', count(*)
  from public.documents
  where metadata ? 'file_id'
  group by 1;
$$;
revoke all on function public.acervo_resumo() from public, anon, authenticated;
grant execute on function public.acervo_resumo() to service_role;
