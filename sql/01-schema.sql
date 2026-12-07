-- Alexandria · schema do banco (Supabase / PostgreSQL)
-- Exportado do projeto em produção, apenas estrutura (sem dados).
-- Rode no SQL Editor com o papel postgres, em um projeto Supabase novo.
-- Já inclui o que os scripts 04 e 05 adicionam (eles servem para bancos que já existem).
-- Sem políticas em "documents": só o service_role (n8n) lê e escreve nela.

-- EXTENSÕES (vector é a única que o projeto exige; as demais já vêm no Supabase)

create extension if not exists vector with schema extensions;

-- SEQUÊNCIAS

create sequence if not exists public.auditoria_id_seq;
create sequence if not exists public.documents_id_seq;
create sequence if not exists public.escolas_id_seq;
create sequence if not exists public.mensagens_id_seq;
create sequence if not exists public.turmas_id_seq;

-- TABELAS

create table if not exists public.auditoria (
  id bigint not null default nextval('auditoria_id_seq'::regclass),
  escola_id bigint,
  ator_id uuid,
  acao text not null,
  alvo_id uuid,
  detalhes jsonb,
  criada_em timestamp with time zone default now()
);

create table if not exists public.documents (
  id bigint not null default nextval('documents_id_seq'::regclass),
  content text,
  metadata jsonb,
  embedding vector(3072)
);

create table if not exists public.escolas (
  id bigint not null default nextval('escolas_id_seq'::regclass),
  nome text not null,
  slug text not null,
  dominio_login text not null,
  ativo boolean not null default true,
  criado_em timestamp with time zone default now()
);

create table if not exists public.mensagens (
  id bigint not null default nextval('mensagens_id_seq'::regclass),
  sessao text,
  origem text,
  pergunta text,
  resposta text,
  status text,
  criada_em timestamp with time zone default now(),
  aluno_id uuid,
  turma_id bigint,
  nota numeric,
  escola_id bigint
);

create table if not exists public.perfis (
  id uuid not null,
  papel text not null,
  nome text,
  turma_id bigint,
  criado_em timestamp with time zone default now(),
  escola_id bigint not null,
  matricula text,
  ativo boolean not null default true,
  precisa_trocar_senha boolean not null default false
);

create table if not exists public.professor_turmas (
  professor_id uuid not null,
  turma_id bigint not null
);

create table if not exists public.turmas (
  id bigint not null default nextval('turmas_id_seq'::regclass),
  nome text not null,
  ano_letivo integer,
  escola_id bigint not null
);

alter sequence public.auditoria_id_seq owned by public.auditoria.id;
alter sequence public.documents_id_seq owned by public.documents.id;
alter sequence public.escolas_id_seq owned by public.escolas.id;
alter sequence public.mensagens_id_seq owned by public.mensagens.id;
alter sequence public.turmas_id_seq owned by public.turmas.id;

-- CHAVES E RESTRIÇÕES

alter table auditoria add constraint auditoria_pkey PRIMARY KEY (id);
alter table documents add constraint documents_pkey PRIMARY KEY (id);
alter table escolas add constraint escolas_pkey PRIMARY KEY (id);
alter table mensagens add constraint mensagens_pkey PRIMARY KEY (id);
alter table perfis add constraint perfis_pkey PRIMARY KEY (id);
alter table professor_turmas add constraint professor_turmas_pkey PRIMARY KEY (professor_id, turma_id);
alter table turmas add constraint turmas_pkey PRIMARY KEY (id);
alter table escolas add constraint escolas_dominio_login_key UNIQUE (dominio_login);
alter table escolas add constraint escolas_slug_key UNIQUE (slug);
alter table turmas add constraint turmas_escola_nome_key UNIQUE (escola_id, nome);
alter table auditoria add constraint auditoria_escola_id_fkey FOREIGN KEY (escola_id) REFERENCES escolas(id);
alter table mensagens add constraint mensagens_aluno_fk FOREIGN KEY (aluno_id) REFERENCES perfis(id) ON DELETE SET NULL;
alter table mensagens add constraint mensagens_escola_id_fkey FOREIGN KEY (escola_id) REFERENCES escolas(id);
alter table mensagens add constraint mensagens_turma_fk FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE SET NULL;
alter table perfis add constraint perfis_escola_id_fkey FOREIGN KEY (escola_id) REFERENCES escolas(id);
alter table perfis add constraint perfis_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table perfis add constraint perfis_papel_check CHECK ((papel = ANY (ARRAY['aluno'::text, 'professor'::text, 'admin'::text])));
alter table perfis add constraint perfis_turma_id_fkey FOREIGN KEY (turma_id) REFERENCES turmas(id);
alter table professor_turmas add constraint professor_turmas_professor_id_fkey FOREIGN KEY (professor_id) REFERENCES perfis(id) ON DELETE CASCADE;
alter table professor_turmas add constraint professor_turmas_turma_id_fkey FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE;
alter table turmas add constraint turmas_escola_id_fkey FOREIGN KEY (escola_id) REFERENCES escolas(id);

-- ÍNDICES

CREATE INDEX documents_file_id_idx ON public.documents USING btree (((metadata ->> 'file_id'::text)));
CREATE UNIQUE INDEX perfis_escola_matricula_key ON public.perfis USING btree (escola_id, matricula) WHERE (matricula IS NOT NULL);

-- FUNÇÕES

CREATE OR REPLACE FUNCTION public.acervo_resumo()
RETURNS TABLE(file_id text, paginas bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select metadata->>'file_id', count(*)
from public.documents
where metadata ? 'file_id'
group by 1;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_da_escola_do(p_prof uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select exists (
select 1
from public.perfis adm
join public.perfis prof on prof.escola_id = adm.escola_id
where adm.id = auth.uid() and adm.papel = 'admin' and prof.id = p_prof
);
$function$
;

CREATE OR REPLACE FUNCTION public.confirmar_troca_senha()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
update perfis set precisa_trocar_senha = false where id = auth.uid();
$function$
;

CREATE OR REPLACE FUNCTION public.match_documents(query_embedding vector, match_count integer DEFAULT NULL::integer, filter jsonb DEFAULT '{}'::jsonb)
RETURNS TABLE(id bigint, content text, metadata jsonb, similarity double precision)
LANGUAGE plpgsql
SET search_path TO 'public', 'extensions'
AS $function$
#variable_conflict use_column
begin
return query
select id, content, metadata, 1 - (documents.embedding <=> query_embedding) as similarity
from public.documents
where metadata @> filter
order by documents.embedding <=> query_embedding
limit match_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.mensagens_escola()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
if new.escola_id is null and new.aluno_id is not null then
new.escola_id := (select escola_id from public.perfis where id = new.aluno_id);
end if;
return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.meu_papel()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select papel from public.perfis where id = auth.uid() and ativo $function$
;

CREATE OR REPLACE FUNCTION public.minha_escola()
RETURNS bigint
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select escola_id from public.perfis where id = auth.uid() and ativo $function$
;

CREATE OR REPLACE FUNCTION public.minha_turma()
RETURNS bigint
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select turma_id from public.perfis where id = auth.uid()
$function$
;

-- PERMISSÕES

revoke all on function public.acervo_resumo() from public, anon, authenticated;
grant execute on function public.acervo_resumo() to service_role;

-- TRIGGERS

CREATE TRIGGER trg_mensagens_escola BEFORE INSERT ON public.mensagens FOR EACH ROW EXECUTE FUNCTION mensagens_escola();

-- RLS

alter table public.auditoria enable row level security;
alter table public.documents enable row level security;
alter table public.escolas enable row level security;
alter table public.mensagens enable row level security;
alter table public.perfis enable row level security;
alter table public.professor_turmas enable row level security;
alter table public.turmas enable row level security;

-- POLÍTICAS

create policy escolas_propria on public.escolas as permissive for select to authenticated using ((id = minha_escola()));
create policy msg_aluno on public.mensagens as permissive for select to authenticated using ((aluno_id = auth.uid()));
create policy msg_professor on public.mensagens as permissive for select to authenticated using ((turma_id IN ( SELECT professor_turmas.turma_id
FROM professor_turmas
WHERE (professor_turmas.professor_id = auth.uid()))));
create policy perfis_admin on public.perfis as permissive for select to authenticated using (((meu_papel() = 'admin'::text) AND (escola_id = minha_escola())));
create policy perfis_professor on public.perfis as permissive for select to authenticated using (((papel = 'aluno'::text) AND (turma_id IN ( SELECT professor_turmas.turma_id
FROM professor_turmas
WHERE (professor_turmas.professor_id = auth.uid())))));
create policy perfis_proprio on public.perfis as permissive for select to authenticated using ((id = auth.uid()));
create policy "admin le vinculos da escola" on public.professor_turmas as permissive for select to authenticated using (admin_da_escola_do(professor_id));
create policy proftur_proprio on public.professor_turmas as permissive for select to authenticated using ((professor_id = auth.uid()));
create policy turmas_admin on public.turmas as permissive for select to authenticated using (((meu_papel() = 'admin'::text) AND (escola_id = minha_escola())));
create policy turmas_aluno on public.turmas as permissive for select to authenticated using ((id = minha_turma()));
create policy turmas_professor on public.turmas as permissive for select to authenticated using ((id IN ( SELECT professor_turmas.turma_id
FROM professor_turmas
WHERE (professor_turmas.professor_id = auth.uid()))));
