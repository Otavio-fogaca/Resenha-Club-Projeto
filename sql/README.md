# SQL (Supabase)

Rode no SQL Editor com o papel `postgres`, em ordem numérica.

| Script | O que faz |
|---|---|
| `01` a `03` | Tabelas, RLS, funções e a busca vetorial `match_documents` (ver nota abaixo) |
| `04-admin-ve-vinculos.sql` | Permite ao admin ver os vínculos professor × turma da própria escola |
| `05-acervo-resumo.sql` | Função `acervo_resumo()` usada pela aba Acervo |

Tabelas: `escolas`, `turmas`, `perfis`, `professor_turmas`, `mensagens`, `auditoria`, `documents` (pgvector).

> Os scripts 01–03 precisam ser exportados do Supabase e adicionados a esta pasta para o projeto ser reproduzível.
