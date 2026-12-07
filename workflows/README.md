# Workflows do n8n

Backups em JSON. Importe cada arquivo (Workflows → Import from file), selecione as credenciais nos nós e publique.

| Arquivo | Função | Gatilho |
|---|---|---|
| `Alexandria · WF0 · API do Aluno` | Valida o login, aplica limites (30/dia, 2/min) e chama o WF2 | `POST /webhook/chat` |
| `Alexandria · WF1 · Injeção de Acervo` | PDF do Drive (ou upload) → trechos → embeddings → `documents`; gera testes | Google Drive e `POST /webhook/acervo` |
| `Alexandria · WF2 · Pesquisa do Aluno` | Guardrails, busca, tutor, revisão da saída, registro | Chamado pelo WF0 e pelo WF3.1 |
| `Alexandria · WF3.1 · Gerador de Testes` | Gera 5 perguntas com gabarito por livro | Chamado pelo WF1 |
| `Alexandria · WF3.2 · Juiz de Qualidade` | Nota as respostas (fidelidade, completude, citação, escopo) e avisa por e-mail | Chamado pelo WF2 |
| `Alexandria · WF · API de Administração` | Contas, turmas, professores, acessos e acervo | `POST /webhook/admin` |

## Ordem de importação

WF3.2 → WF2 → WF3.1 → WF0 → WF1 → API de Administração. Os workflows que chamam outros (WF0, WF1, WF2, WF3.1) pedem que você selecione o workflow chamado na lista.

## Credenciais

Supabase (service_role), Google Gemini (PaLM), Google Drive OAuth2, Gmail OAuth2. Os JSONs guardam só o nome e o id da credencial, nunca o segredo.

## Depois de importar

- `allowedOrigins` dos webhooks `/chat`, `/admin` e `/acervo`: endereço do site e `http://localhost:8000`.
- Limites do aluno: nó **Checar limite** do WF0 (`MAX_DIA`, `MAX_MIN`).
- Cuidado: depois de editar, publique de novo.
