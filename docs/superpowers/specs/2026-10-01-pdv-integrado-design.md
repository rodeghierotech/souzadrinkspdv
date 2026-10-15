# PDV Integrado — Estoque, Rateio, Caixa e Financeiro

## Objetivo

Evoluir o PDV da SOUZA DRINKS para controlar estoque por apresentações e conversões, preparar copões por ficha técnica, dividir consumos entre clientes, manter comandas com saldo, operar um caixa diário obrigatório e calcular o resultado financeiro mensal.

O dono é o único operador. Não haverá divisão de vendas, comissão ou permissões por funcionário nesta versão.

## Princípio central

Cada consumo físico será registrado uma única vez e produzirá uma única baixa de estoque. O valor financeiro desse consumo poderá ser dividido entre pagamento imediato e uma ou mais comandas.

Consumo, rateio, recebimentos e movimentações de estoque serão gravados em uma única transação de banco. Uma falha não poderá deixar partes da operação salvas.

## Clientes, rateio e comandas

- Cliente terá nome obrigatório e telefone opcional.
- Uma comanda pertencerá a um cliente e representará cobranças menos recebimentos.
- O operador poderá dividir o subtotal de cada item entre duas ou mais pessoas.
- O rateio começará com partes iguais e permitirá ajuste manual dos valores.
- A soma das partes deverá ser exatamente igual ao subtotal do item. Diferenças de centavos ficarão na última parte.
- Cada parte terá como destino um pagamento imediato, uma comanda existente ou uma nova comanda criada durante a operação.
- Mover ou dividir uma cobrança não produzirá uma segunda baixa de estoque.
- A comanda aceitará pagamentos parciais e permanecerá aberta enquanto houver saldo.
- A comanda será fechada automaticamente quando o saldo chegar a zero.
- Pagamentos poderão combinar dinheiro, PIX e cartão.
- O total das parcelas deverá ser igual ao valor recebido.
- Recebimentos acima do saldo da comanda serão rejeitados.
- Uma comanda com recebimentos não poderá ser cancelada sem o estorno prévio desses recebimentos.
- Comandas pendentes poderão atravessar dias e não impedirão o fechamento do caixa.

### Exemplo obrigatório

Um litrão é consumido por duas pessoas. O estoque é baixado uma única vez. Metade do valor é paga imediatamente e entra no caixa atual; a outra metade é lançada em uma comanda criada para o segundo cliente. Quando essa comanda for paga em outro dia, o recebimento entrará no caixa daquele dia sem nova baixa de estoque.

## Novo modelo de estoque

O novo estoque substituirá integralmente qualquer controle, saldo ou movimentação anterior. O cadastro atual de produtos será preservado, incluindo nome, preço, categoria e código de barras, mas todos os produtos iniciarão sem saldo no novo estoque. O dono deverá registrar uma contagem ou entrada inicial.

### Cadastro de produto

- Adicionar marca ao produto. O campo poderá ficar vazio nos registros migrados e será editável.
- Todo produto controlado terá uma unidade base e uma ou mais apresentações de entrada ou venda.
- Unidades suportadas: `ml`, `litro`, `unidade`, `caixa` e `dose`.
- Um litro equivale a 1.000 ml.
- Uma caixa terá quantidade configurável de unidades.
- Uma dose terá quantidade de ml configurável por produto.
- As conversões serão sempre do mesmo produto; caixa, unidade, litro, ml e dose não criarão produtos duplicados.

### Produtos unitários

Produtos como cerveja litrão terão saldo em unidades fechadas. Uma apresentação `caixa` converterá sua quantidade para unidades. Com 13 litrões disponíveis, a venda de uma caixa configurada com 12 unidades deixará 1 litrão.

### Bebidas abertas e doses

Bebidas que podem ser usadas em copões terão dois saldos:

- embalagens fechadas;
- volume aberto disponível em ml.

Abrir uma garrafa reduzirá uma unidade fechada e transferirá todo o conteúdo configurado da embalagem para o saldo aberto. Uma dose será apenas uma apresentação configurável desse volume, por exemplo 40 ml ou 50 ml conforme o produto.

Se uma ficha técnica exigir mais volume do que o saldo aberto disponível, o PDV interromperá a finalização e pedirá confirmação para abrir outra garrafa. Sem confirmação, a venda não será concluída. Com confirmação, a abertura da garrafa e o consumo serão registrados na mesma transação da venda.

### Copões e ficha técnica

- Copão será um produto preparado.
- Sua ficha técnica listará ingredientes líquidos e a quantidade em ml de cada um.
- A venda baixará os ingredientes da ficha, e não um estoque fictício do copão.
- Cada consumo guardará uma cópia da ficha utilizada; alterações posteriores afetarão somente novas vendas.
- Caso o saldo total, incluindo embalagens fechadas, seja insuficiente, o sistema alertará quais itens ficarão negativos e solicitará confirmação.
- O dono poderá confirmar a venda e permitir saldo negativo.

### Movimentações

O histórico de estoque distinguirá:

- saldo inicial;
- compra ou entrada;
- venda de apresentação;
- abertura de embalagem;
- consumo de ficha técnica;
- estorno;
- ajuste manual com motivo obrigatório.

A baixa ocorrerá quando o item for servido. Remover um item ou cancelar uma comanda estornará apenas os movimentos efetivamente criados por aquela operação.

## Compras e despesas

- Uma entrada de mercadoria poderá conter um ou mais produtos e suas apresentações.
- A entrada converterá caixa, unidade, litro ou ml para o saldo base correspondente.
- Toda compra de estoque exigirá custo total e será registrada automaticamente no resultado mensal.
- Despesas gerais representarão apenas valores já realizados.
- Cada despesa terá descrição, categoria, valor e data.
- Não haverá controle de contas futuras, fornecedores ou vencimentos nesta versão.
- Compras e despesas reduzirão o resultado mensal, mas não reduzirão o valor físico esperado no fechamento do caixa diário.

## Caixa diário

- Existirá uma única sessão de caixa por data, usando o horário de Brasília.
- Vendas e recebimentos serão bloqueados sem caixa aberto.
- A abertura registrará o fundo inicial em dinheiro, que não será receita.
- Se houver um caixa de dia anterior ainda aberto, ele deverá ser fechado antes da abertura do novo dia.
- O fechamento mostrará recebimentos separados por dinheiro, PIX e cartão.
- O valor esperado em dinheiro será o fundo inicial somado aos recebimentos líquidos em dinheiro.
- O operador informará o valor contado; o sistema salvará diferença e observação.
- Comandas pendentes não impedirão o fechamento.
- Depois do fechamento, a data não aceitará novas operações.

## Resultado mensal

O painel mensal exibirá:

- total efetivamente recebido;
- despesas gerais realizadas;
- compras de estoque;
- resultado do mês: recebimentos menos despesas menos compras;
- total pendente em comandas, apresentado separadamente.

Uma dívida aberta não será considerada receita. O valor entrará no resultado somente quando for recebido.

## Experiência de uso

- Ao acessar o PDV sem caixa aberto, o sistema mostrará a abertura antes de liberar as operações.
- O cabeçalho mostrará permanentemente o estado do caixa.
- Venda rápida e comanda terão a ação `Dividir entre clientes`.
- O modal de rateio permitirá buscar uma comanda ou criar cliente e comanda sem abandonar a venda.
- A ação atual de finalizar comanda será substituída por `Receber`, com pagamento parcial ou integral.
- A comanda exibirá consumos, rateios, recebimentos, estornos e saldo.
- Produtos ganharão marca, controle de estoque, apresentações, conversões, tamanho da dose e ficha técnica.
- A área `Estoque` mostrará saldos fechados, volume aberto, entradas, ajustes e movimentações.
- A área `Caixa` concentrará abertura, resumo e fechamento.
- A área `Financeiro` mostrará despesas, compras, resultado mensal e comandas pendentes.
- No celular, Caixa, Estoque e Financeiro ficarão agrupados em `Mais`, preservando a navegação principal atual.

## Integridade e erros

- Operações críticas usarão uma chave de idempotência para impedir duplicidade por clique repetido ou reenvio.
- Valores financeiros novos serão armazenados em centavos inteiros.
- O servidor recalculará subtotais, rateios, saldos e conversões; valores calculados pelo cliente serão apenas prévias visuais.
- Erros identificarão caixa fechado, rateio inválido, pagamento acima do saldo, estoque insuficiente, necessidade de abrir embalagem e operação já processada.
- Confirmações de saldo negativo e abertura de embalagem deverão ser explícitas no pedido enviado ao servidor.

## Migração e compatibilidade

- Preservar produtos, vendas e comandas existentes.
- Não preservar nem inferir nenhum saldo ou movimento do estoque anterior.
- Produtos migrados começarão com o novo estoque zerado até receberem contagem inicial.
- Vendas e comandas encerradas permanecerão disponíveis no histórico como registros legados.
- Comandas abertas serão convertidas em cobranças pendentes sem gerar baixa retroativa de estoque.
- Movimentos legados inexistentes nunca poderão produzir estorno de estoque.
- O histórico e os relatórios deverão distinguir registros legados quando faltar informação que não existia no modelo antigo.

## Fora de escopo

- Múltiplas lojas ou múltiplos caixas simultâneos.
- Funcionários, comissões e permissões por função.
- Contas a pagar futuras.
- Cadastro de fornecedores e notas fiscais.
- Custo médio, CMV ou lucro contábil por produto.
- Alteração retroativa de fichas técnicas e movimentos já concluídos.

## Critérios de aceite

- Uma venda rateada baixa o estoque uma única vez e distribui corretamente pagamento e dívida.
- Rateios com centavos sempre fecham exatamente o subtotal.
- Pagamento parcial reduz o saldo e pagamento integral fecha a comanda.
- Pagamento misto registra corretamente cada forma e o troco da parcela em dinheiro.
- Venda de caixa converte e baixa a quantidade configurada de unidades.
- Copão consome a ficha técnica no volume aberto.
- Falta de volume aberto exige confirmação antes de abrir nova garrafa.
- Abertura de garrafa transfere o volume configurado sem criar ou perder saldo.
- Saldo total insuficiente alerta e permite confirmação para saldo negativo.
- Remoção ou cancelamento estorna somente os movimentos da operação original.
- Falha em qualquer etapa não deixa pagamento, comanda ou estoque parcial.
- Nenhuma venda ou recebimento ocorre sem caixa aberto.
- O fechamento aceita comandas pendentes e bloqueia novas operações no dia.
- O resultado mensal não inclui fundo inicial nem dívidas ainda não recebidas.
- Produtos e históricos existentes continuam acessíveis, enquanto o novo estoque inicia zerado.

## Restrição de validação

Testes, builds, migrações e outras validações executáveis somente serão rodados mediante autorização explícita do usuário.
