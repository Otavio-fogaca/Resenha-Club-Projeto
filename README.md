# Alexandria · Assistente de pesquisa escolar

Assistente de estudo com IA para o ensino médio. A Alexandria responde **somente com os livros do acervo da escola** (RAG), cita a página de cada fonte, recusa o que está fora do acervo e orienta o estudo sem fazer o trabalho pelo aluno

**Demo:** https://resenha-club-projeto-site.vercel.app

## Arquitetura do projeto

![imagem da arquitetura do projeto](arquitetura.png)

## Como funciona

1. A escola/administraão envia PDFs epela página da aplivação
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
│   ├── LEIA-ME.txt            # Como configurar, testar e publicar o site
│   ├── aluno/index.html        # Chat do aluno com a Alexandria
│   ├── professor/index.html    # Painel do professor: conversas das turmas
│   ├── escola/index.html       # Gestão da escola: contas, turmas, professores, acessos e acervo
│   └── assets/
│       ├── css/
│       │   ├── base.css        # Estilos comuns (visual inspirado na Biblioteca de Alexandria)
│       │   ├── chat.css        # Estilos do chat do aluno
│       │   ├── painel.css      # Estilos do painel do professor
│       │   └── gestao.css      # Estilos da gestão da escola
│       ├── img/
│       │   └── platao-*.png    # Mascote Platão em 3 poses (repouso, atento, resposta)
│       └── js/
│           ├── config.js       # ÚNICO arquivo a editar: URLs do Supabase e do n8n
│           ├── util.js         # Funções comuns (DOM, texto, formatação)
│           ├── auth.js         # Sessão do Supabase e redirecionamento por papel
│           ├── login.js        # Lógica da tela de login
│           ├── chat.js         # Lógica do chat do aluno
│           ├── painel.js       # Painel do professor e exportação de conversas em CSV
│           └── gestao.js       # Gestão da escola (contas, turmas, professores, acessos, acervo)
├── sql/
│   ├── README.md               # Ordem de execução dos scripts
│   ├── 04-admin-ve-vinculos.sql  # Admin vê os vínculos professor × turma da escola
│   └── 05-acervo-resumo.sql    # Função acervo_resumo() usada pela aba Acervo
├── testes/
│   ├── README.md               # Resultados e metas do MVP
│   ├── bateria-30-perguntas-alexandria.xlsx   # 30 perguntas com gabarito e página esperada
│   ├── bateria-30-resultados-alexandria.xlsx  # Respostas obtidas e avaliação
│   ├── avaliacao-manual.xlsx   # Planilha para revisão humana (aba legenda)
│   ├── testes.xlsx             # Testes e avaliações automáticos do n8n (WF3.1 e WF3.2)
│   ├── rodar-bateria.js        # Script de console que roda as 30 perguntas no chat real
│   └── rodar-reteste.js        # Reenvia só as perguntas que falharam (T25, T29, T30)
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

n8n | Supabase (Auth, Postgres, RLS, pgvector) | Google Gemini (embeddings, tutor, guardrails, juiz) | Google Drive e Gmail | HTML/CSS/JS | Vercel (hospedagm dinâmica) | github (repositório)

## Resultado da avaliação

Bateria de 30 perguntas sobre 2 obras (Filosofia e um conto): 100% de respostas corretas e fiéis, 100% de fonte correta, 100% de recusas corretas, linguagem 4,13/5. Detalhes em [`testes/README.md`](testes/README.md).

## Como rodar

1. Crie o projeto no Supabase e rode os scripts de `sql/` em ordem (como `postgres`).
2. No n8n, crie as credenciais (Supabase service_role, Gemini, Google Drive, Gmail) e importe os workflows.
3. Edite `site/assets/js/config.js` com a URL e a chave pública do Supabase e as URLs dos webhooks.
4. Em cada webhook do n8n, ajuste `allowedOrigins` para o endereço do site e publique.
5. Rode o site local: `python -m http.server 8000` dentro de `site/`.

Nenhum segredo fica no repositório. A chave do Supabase em `config.js` é a pública (publishable).
