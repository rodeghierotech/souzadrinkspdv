# Cancelamento de Operações — Design

## Intenção

Permitir cancelar venda, abertura e fechamento de caixa após confirmação em modal, sem exigir motivo e sem apagar rastros financeiros ou de estoque.

## Objetivos

- Uma venda concluída pode ser estornada enquanto o caixa correspondente está aberto.
- Uma abertura sem movimentações pode ser cancelada.
- Um fechamento pode ser revertido para reabrir a mesma sessão, desde que não exista sessão posterior.
- Histórico e totais distinguem operações confirmadas das estornadas/canceladas.

## Fora de escopo

- Exclusão física de vendas, caixa, recebimentos ou movimentos de estoque.
- Campo de motivo, permissões novas ou alteração de operações de comandas já existentes.

## Abordagens consideradas

1. Estornar e manter os registros. Escolhida: preserva o histórico e permite reverter estoque e totais com segurança.
2. Excluir registros. Rejeitada: compromete auditoria, totais e referências entre as operações.

## Decisões

- O servidor é a fonte de verdade: cada cancelamento revalida status e dependências em uma transação.
- A confirmação visual não substitui validações no servidor.
- A abertura será registrada como cancelada, não removida. Uma abertura nova do mesmo dia usa uma nova sessão, portanto a unicidade atual de `data_operacional` precisará ser substituída por uma regra que permite somente uma sessão ativa por dia.
- Os campos de status e data de cancelamento da sessão preservam a abertura cancelada e o fechamento revertido mesmo quando uma nova sessão for aberta no mesmo dia.
