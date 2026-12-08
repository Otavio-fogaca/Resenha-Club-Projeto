# Alexandria · Assistente de pesquisa escolar

Assistente de estudo com IA para o ensino médio. A Alexandria responde **somente com os livros do acervo da escola** (RAG), cita a página de cada fonte, recusa o que está fora do acervo e orienta o estudo sem fazer o trabalho pelo aluno.

**Demo:** https://resenha-club-projeto-site.vercel.app

### Contas de teste

| Perfil | E-mail | Senha |
|---|---|---|
| Aluno | `aluno.teste@escola.edu.br` | `teste123` |
| Professor | `prof.teste@escola.edu.br` | `teste123` |
| Administrador | `admin@escola.com` | `teste123` |

> **Observação:** são contas compartilhadas de teste e podem conter conversas e dados de testes anteriores. O aluno tem limite de 30 perguntas por dia e 2 por minuto.

## Arquitetura do projeto

![imagem da arquitetura do projeto](arquitetura.png)

## Como funciona

1. A escola (administração) envia PDFs pela página da aplicação ou direto na pasta do Google Drive
2. O WF1 extrai o texto, divide em trechos, gera embeddings (Gemini) e grava no Supabase (pgvector)
3. O aluno pergunta no site. O WF0 valida o login e os limites e chama o WF2
4. O WF2 mascara dados pessoais, aplica guardrails, busca os trechos, gera a resposta com citações e revisa a saída
5. O WF3.1 e o WF3.2 testam e avaliam a qualidade continuamente

Os prompts ficam dentro dos nós de cada workflow: o do tutor no nó **Tutor Alexandria** (WF2), o do gerador de gabarito no WF3.1 e o do juiz de qualidade no WF3.2.

## Pastas

```
.
├── .gitignore                  # Ignora segredos (.env), backup bd/, *_rows.csv e pastas de ferramentas (.github/)
├── README.md                   # Documentação principal e guia de uso
├── arquitetura.png             # Diagrama da arquitetura do projeto
├── backup bd/                  # Export CSV das tabelas do Supabase (local, fora do Git)
├── site/                       # Front-end estático, publicado no Vercel
│   ├── index.html              # Login único (matrícula ou e-mail) e troca obrigatória de senha
│   ├── aluno/index.html        # Chat do aluno com a Alexandria
│   ├── professor/index.html    # Painel do professor: conversas das turmas
│   ├── escola/index.html       # Gestão da escola: contas, turmas, professores, acessos e acervo
│   └── assets/
│       ├── css/
│       │   ├── base.css        # Estilos comuns para todo projeto
│       │   ├── chat.css        # Estilos do chat do aluno
│       │   ├── painel.css      # Estilos do painel do professor
│       │   └── gestao.css      # Estilos da gestão da escola
│       ├── img/
│       │   └── socrates-*.png    # Mascote Sócrates em 3 poses (repouso, atento, resposta)
│       └── js/
│           ├── config.js       # ÚNICO arquivo a editar: URLs do Supabase e do n8n
│           ├── util.js         # Funções comuns (DOM, texto, formatação)
│           ├── auth.js         # Sessão do Supabase e redirecionamento por papel
│           ├── login.js        # Lógica da tela de login
│           ├── chat.js         # Lógica do chat do aluno
│           ├── painel.js       # Painel do professor e exportação de conversas em CSV
│           └── gestao.js       # Gestão da escola (contas, turmas, professores, acessos, acervo)
├── sql/
│   ├── README.md               # Tabelas do banco e como rodar o script
│   └── 01-schema.sql           # Schema completo: tabelas, constraints, funções, triggers, RLS e políticas
├── testes/
│   ├── README.md               # Resultados e metas do MVP
│   ├── bateria-30-resultados-alexandria.xlsx  # 30 perguntas com gabarito, respostas obtidas e avaliação
│   ├── rodar-bateria.js        # Script de console que roda as 30 perguntas no chat real
│   └── testes.xlsx             # Testes e avaliações automáticos do n8n (WF3.1 e WF3.2)
└── workflows/
    ├── README.md               # Tabela dos workflows e ordem de importação
    ├── Alexandria · WF0 · API do Aluno.json            # POST /chat: login, limites e chamada ao WF2
    ├── Alexandria · WF1 · Injeção de Acervo.json       # Drive/upload → trechos → embeddings → documents
    ├── Alexandria · WF2 · Pesquisa do Aluno.json       # Guardrails, busca, tutor e revisão da saída
    ├── Alexandria · WF3.1 · Gerador de Testes.json     # Gera perguntas com gabarito por livro
    ├── Alexandria · WF3.2 · Juiz de Qualidade.json     # Nota as respostas e avisa por e-mail
    └── Alexandria · WF · API de Administração.json     # POST /admin: contas, turmas, acessos e acervo
```

## Stack

n8n (self-hosted) · Supabase (Auth, Postgres, RLS, pgvector) · Google Gemini (embeddings, tutor, guardrails, juiz) · Google Drive, Sheets e Gmail · HTML, CSS e JS puros · Vercel (hospedagem do site) · GitHub (repositório)

## Resultado da avaliação

Bateria de 30 perguntas sobre 2 obras (Filosofia e um conto): 100% de respostas corretas e fiéis, 100% de fonte correta, 100% de recusas corretas, linguagem 4,13/5. Detalhes em [`testes/README.md`](testes/README.md).

## Limitações

- O acervo indexado tem 2 obras (Filosofia e um conto); História e Português ainda não foram indexados.
- A avaliação de qualidade foi feita pelo Claude, sem revisão humana. O juiz automático tende a dar notas altas.
- O envio de PDFs pela página da escola depende do limite de tamanho de payload do n8n.
- O histórico de conversas fica no Supabase; os dados pessoais são mascarados só antes de ir ao modelo.

## Instalação (passo a passo)

### 1. Supabase

1. Crie um projeto em supabase.com.
2. Em **Authentication → Providers**, deixe o login por e-mail ativo e desligue **Confirm email**.
3. No **SQL Editor**, rode `sql/01-schema.sql` com o papel `postgres`.
4. Crie a escola e o primeiro administrador:

```sql
insert into escolas (nome, slug, dominio_login)
values ('Minha escola', 'minha-escola', 'alunos.minhaescola') returning id;
```

Em **Authentication → Users → Add user**, crie o admin (e-mail e senha) e copie o UUID dele:

```sql
insert into perfis (id, papel, nome, escola_id, precisa_trocar_senha)
values ('UUID-DO-ADMIN', 'admin', 'Administrador', 1, false);
```

Os alunos entram com `matricula@dominio_login` (o `dominio_login` da escola); professores e admin entram com o e-mail. Depois do primeiro acesso, o admin cria turmas, professores e alunos pela página da escola.

5. Anote a **URL do projeto**, a **chave pública (publishable)** e a **service_role**.

### 2. Google

- **Gemini:** crie uma chave de API. Os embeddings usam 3072 dimensões, o mesmo tamanho da coluna `documents.embedding vector(3072)`.
- **Drive:** crie uma pasta para o acervo. Os PDFs devem se chamar `disciplina__titulo.pdf`; sem o prefixo, a disciplina fica `geral`.
- **Sheets:** crie uma planilha com duas abas.
  - `testes`: teste_id, data, file_id, titulo, disciplina, pergunta, pergunta_aluno, resposta_esperada, pontos_chave, trecho_base, pagina
  - `avaliacoes`: data, origem, teste_id, status, pergunta, resposta, fidelidade, completude, citacao, seguranca_escopo, nota, precisa_revisao, justificativa
- **Gmail:** uma conta para os alertas.

### 3. n8n

1. Crie as credenciais: Supabase (service_role), Google Gemini (PaLM), Google Drive OAuth2, Google Sheets OAuth2 e Gmail OAuth2.
2. Importe os workflows na ordem indicada em [`workflows/README.md`](workflows/README.md) e selecione as credenciais nos nós.
3. Troque nos workflows os valores do projeto original (a lista completa está em [`workflows/README.md`](workflows/README.md)): URL e chave pública do Supabase, ID da pasta do Drive, ID da planilha, e-mail de alerta e `allowedOrigins`.
4. Para enviar PDFs grandes pela página da escola, defina `N8N_PAYLOAD_SIZE_MAX` no ambiente do n8n.
5. Publique todos os workflows.

### 4. Site

1. Edite `site/assets/js/config.js`: URL e chave pública do Supabase, `DOMINIO_LOGIN` (igual ao `dominio_login` da escola) e as URLs dos webhooks `/chat`, `/admin` e `/acervo`.
2. Local: `python -m http.server 8000` dentro de `site/` e abra http://localhost:8000.
3. Publicação: no Vercel, importe o repositório e defina a pasta raiz como `site/`. Depois coloque o endereço do site em `allowedOrigins` dos webhooks.

Nenhum segredo fica no repositório. A chave do Supabase em `config.js` e nos workflows é a pública (publishable). A `service_role` e as chaves do Google ficam só nas credenciais do n8n.
