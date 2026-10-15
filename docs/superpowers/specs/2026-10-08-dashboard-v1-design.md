# Dashboard V1 — SOUZA DRINKS & Conveniência

## Objetivo

Remodelar a página `/dashboard` como uma visão gerencial única do PDV. A nova página deve apresentar indicadores financeiros, desempenho de produtos e estado operacional atual, mantendo o PDV, comandas, caixa, estoque e autenticação sem mudanças de fluxo.

## Decisões de domínio

### Faturamento

Faturamento representa o valor dos consumos concluídos no período. A fonte autoritativa é `consumo.totalFinalCentavos` com `consumo.status = "concluido"`.

- Um consumo lançado para uma comanda conta uma vez, na data em que foi criado.
- Um recebimento posterior da comanda não aumenta faturamento.
- Descontos já estão incorporados em `totalFinalCentavos`.
- Consumos estornados não entram no resultado.
- As tabelas legadas `venda` e `venda_item` permanecem visíveis no histórico, mas ficam fora dos indicadores do Dashboard V1 para evitar misturar modelos sem estado de estorno equivalente.

### Recebimentos

Recebimentos representam dinheiro efetivamente apropriado no período. A fonte é `recebimento` com status `confirmado`, discriminada por `recebimento_parcela`.

- Dinheiro, Pix, cartão de débito e cartão de crédito são segmentos independentes.
- Troco não é somado novamente: as parcelas representam o valor apropriado, não o valor entregue em espécie.
- Recebimentos estornados são excluídos.
- Recebimentos de dívidas antigas entram no indicador de recebido e na distribuição de pagamentos do dia do recebimento, mas não no faturamento daquele dia.

### Quantidade de vendas e ticket médio

- Quantidade de vendas: número de consumos concluídos no período.
- Ticket médio: faturamento dividido por quantidade de vendas.
- Sem vendas, o ticket médio é exibido como ausência de dados, sem divisão por zero.

### Estado operacional

- Comandas abertas: todas as linhas de `comanda` com status `aberta`, sem filtro de data.
- Saldo em aberto: soma de `comanda.total`, que é sincronizado pelo extrato de lançamentos atual.
- Comanda antiga: status aberta e idade superior a 24 horas, calculada a partir de `createdAt`.
- Estoque baixo e sem estoque: regras existentes em `obterStatusEstoque`; produtos preparados e sem controle não recebem alerta de saldo próprio.

## Períodos e timezone

O timezone operacional é `America/Sao_Paulo`.

| Período | Janela atual | Janela comparativa |
| --- | --- | --- |
| Hoje | 00:00 até agora | ontem de 00:00 até o mesmo horário |
| Ontem | dia completo | anteontem completo |
| 7 dias | sete dias até agora | sete dias imediatamente anteriores |
| 30 dias | trinta dias até agora | trinta dias imediatamente anteriores |
| Personalizado | início local a fim local | janela anterior de mesma duração |

Se a base anterior for zero, a interface mostra “Sem base para comparação”.

## Contrato do agregador

`GET /api/dashboard` passa a aceitar:

- `periodo`: `hoje`, `ontem`, `7d`, `30d` ou `personalizado`;
- `inicio` e `fim`: obrigatórios somente no período personalizado, no formato `YYYY-MM-DD`.

A resposta única contém:

- período efetivo e período anterior;
- faturamento, quantidade de vendas, ticket médio e comparação;
- série de faturamento adaptada ao período;
- recebimentos agrupados por forma/modalidade;
- top cinco produtos por quantidade, com valor vendido;
- comandas abertas, saldo aberto e comandas antigas;
- estoque baixo e sem estoque;
- últimas cinco vendas globais concluídas.

O serviço faz as agregações no servidor. O navegador não recebe listas completas de transações para somar valores financeiros.

## Interface

O Dashboard usa a identidade atual do sistema:

1. Cabeçalho com filtro global e atalhos para Venda Rápida e Nova Comanda.
2. Quatro indicadores: faturamento, vendas, ticket médio e comandas abertas.
3. Série de vendas e distribuição de pagamentos.
4. Top produtos e alertas operacionais.
5. Últimas cinco vendas.

Gráficos serão feitos com CSS/SVG leve. Não haverá biblioteca adicional de gráficos.

Em desktop, os quatro indicadores ocupam uma linha quando houver largura. Em mobile, o layout flui verticalmente sem rolagem horizontal.

## Integração e cache

O cliente usará uma chave React Query que inclui os parâmetros de período. Mutações de vendas, comandas, despesas, estoque e produtos invalidarão a chave base `dashboard`.

O atalho “Nova Comanda” navegará para `/pdv?novaComanda=1`; a página do PDV abrirá seu próprio modal existente e removerá o parâmetro, sem duplicar formulário ou rota.

## Escopo e limites

- Não alterar tabelas, migrations, regras de estoque, pagamentos ou permissões.
- Não instalar dependências.
- Não alterar a sidebar, Venda Rápida ou a remodelação do PDV.
- Não incluir vendas legadas nos indicadores do Dashboard V1.
- Não tornar configurável o limite de 24 horas neste MVP.

## Verificação prevista

- Testes de serviço para faturamento, recebimentos, estornos, descontos, rateios e períodos vazios.
- Testes de rota para validação de períodos e autenticação.
- Testes de query/cache para invalidação após mutações relevantes.
- Verificações visuais em desktop e mobile.
