# Redesign da Venda Rápida — Especificação Técnica

## Objetivo

Transformar a tela `/pdv/rapido` em um terminal de frente de caixa compacto, legível e rápido, preservando integralmente os fluxos de negócio existentes. A tela continuará sendo a venda sem comanda e com pagamento imediato.

## Limites do escopo

- Alterar somente a página Venda Rápida e componentes visuais específicos dela.
- Não alterar sidebar, navegação global, banco, migrations, APIs, contratos, autenticação, estoque, promoções, preço, rateio, persistência ou fluxo de comandas.
- Não introduzir dados fictícios. O endpoint atual do catálogo entrega nome, código de barras, categoria, preço e apresentações, mas não entrega saldo ou status de estoque. Portanto, cards não exibirão alerta de estoque inventado; o servidor continua sendo a autoridade de validação.
- Reutilizar `Button`, `Input`, `ScrollArea`, `Dialog`, `QuantityControl` e os demais componentes shadcn/Radix existentes. Não adicionar dependências visuais.

## Arquitetura

`QuickSale` permanece como contêiner cliente e dono de todos os estados, hooks e mutações atuais: carrinho, descontos, cotação, pagamento, divisão por clientes, comprovantes, confirmação de estoque e leitura de código de barras.

Os componentes extraídos recebem apenas dados derivados e callbacks. Eles não fazem fetch, não conhecem payloads de venda e não duplicam validações de negócio.

| Componente | Responsabilidade | Dependências permitidas |
|---|---|---|
| `QuickSaleHeader` | Título, subtítulo, situação e data operacional do caixa | props, Lucide |
| `QuickSaleCatalog` | Busca, limpeza, filtros, estados de carregamento/erro/vazio e rolagem | `Input`, `Button`, `ScrollArea` |
| `QuickSaleProductCard` | Produto, preço, promoções, contador no carrinho e apresentações | props, `Button`, Lucide |
| `QuickSaleCart` | Cabeçalho do carrinho, itens, resumo e ações de checkout | props, `ScrollArea`, `QuantityControl`, `Button` |

## Layout e comportamento

Em desktop, a área interna será um grid de duas colunas: catálogo fluido e checkout entre 340px e 400px. Cada coluna terá rolagem independente; resumo e finalização ficam fora da rolagem de itens. Em resoluções menores, permanece o padrão atual de painel alternável de produtos/carrinho para não comprimir controles críticos.

O grid do catálogo usará colunas automáticas com largura mínima, permitindo duas, três ou quatro colunas conforme o espaço real restante após sidebar e checkout. Cards terão botão semântico como ação principal, apresentações em botões separados e foco visível. O contador no card continuará somando todas as apresentações do mesmo produto.

A busca continuará consultando o endpoint atual por nome e código de barras. Recebe botão de limpeza, `Escape` quando estiver focada e `Enter` para adicionar somente uma correspondência inequívoca. O scanner existente continua capturando teclado rápido e, após o item ser incluído, a busca é preparada para a próxima leitura sem roubar foco de campos de pagamento.

O carrinho ganhará confirmação em `AlertDialog` antes de limpar itens. Quantidade, remoção, descontos, formas de pagamento, débito/crédito, troco, divisão e finalização conservam callbacks e validações existentes. Nenhum cálculo será reimplementado nos componentes de apresentação.

## Aparência e acessibilidade

- Usar os tokens de tema existentes; escuro é a referência e claro permanece funcional.
- Reservar dourado para total, foco de operação e CTA principal.
- Evitar gradientes e sombras novas; animações existentes ficam limitadas a 100–150ms e respeitam redução de movimento quando aplicável.
- Todos os controles novos serão botões ou campos semânticos, com `aria-label` quando o texto não for suficiente, `focus-visible` e feedback textual para erros.
- Nenhum texto operacional novo terá menos de 12px.

## Validação

O repositório possui testes de domínio em `node:test`, mas não define um script único de testes e contém ao menos um arquivo que importa Vitest sem a dependência declarada. O redesign não modificará essa configuração automaticamente. Serão executados os testes compatíveis disponíveis, build/lint e verificação manual no navegador para os fluxos visuais; qualquer indisponibilidade será reportada de forma explícita.
