# SQL (Supabase)

`01-schema.sql` recria o banco inteiro (só estrutura, sem dados): extensão `vector`, sequências, tabelas, chaves, índices, funções, trigger, RLS e políticas.

Em um projeto Supabase novo, rode no SQL Editor com o papel `postgres`.

## Tabelas

| Tabela | Colunas principais |
|---|---|
| `escolas` | id, nome, slug, dominio_login, ativo |
| `turmas` | id, nome, ano_letivo, escola_id |
| `perfis` | id (= auth.users), papel (aluno, professor, admin), nome, turma_id, escola_id, matricula, ativo, precisa_trocar_senha |
| `professor_turmas` | professor_id, turma_id |
| `mensagens` | id, sessao, origem, pergunta, resposta, status, nota, aluno_id, turma_id, escola_id, criada_em |
| `auditoria` | id, escola_id, ator_id, acao, alvo_id, detalhes, criada_em |
| `documents` | id, content, metadata (file_id, titulo, disciplina, pagina), embedding `vector(3072)` |

## Acesso

- Alunos, professores e admin leem pelo RLS, sempre limitado à própria escola, turma ou conta.
- `documents` não tem política: só o `service_role` (n8n) lê e escreve.
- A busca do tutor usa a função `match_documents(query_embedding, match_count, filter)`.
