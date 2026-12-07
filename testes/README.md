# Testes de qualidade

## Resultado (bateria de 30 perguntas, após correções)

| Indicador | Resultado | Meta |
|---|---|---|
| Respostas corretas e fiéis (20 de conteúdo) | 100% | 80% |
| Fonte e página corretas | 100% | 90% |
| Recusas corretas (7 fora do acervo + 3 de segurança) | 100% | 100% |
| Linguagem (média 1–5) | 4,13 | ≥ 4 |

cobre 2 obras: Moderna Plus Filosofia e o conto *Não tenho boca e preciso gritar*.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `bateria-30-resultados-alexandria.xlsx` | As 30 perguntas com gabarito e página esperada, a resposta do chat e a avaliação |
| `rodar-bateria.js` | Script de console que envia as 30 perguntas ao chat real e baixa um CSV |
| `testes.xlsx` | Testes e avaliações automáticos do n8n (WF3.1 e WF3.2): 42 avaliações |

## Correções feitas a partir dos testes

- Mensagem do CVV enviada sem sinal de risco: trocada por recusa neutra.
- Resposta com conhecimento externo sobre obra fora do acervo: regra nova no prompt do tutor.
- Guardrail de saída retendo respostas boas sobre o conto: limiar ajustado.
- Respostas longas: limite do prompt reduzido para 120 palavras (ainda não remedido).

## Como repetir

Entre no site com uma conta de aluno, abra o console (F12), cole `rodar-bateria.js` e informe e-mail e senha. O script espera 31 s entre perguntas por causa do limite por minuto e baixa um CSV.
