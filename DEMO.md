# Demo Santa Adega PDV

Esta pasta deve rodar isolada da producao. Use um banco separado, dados fake e cadastro publico bloqueado.

## Ambiente recomendado

Use estes valores em `.env.local`, trocando a chave por uma string propria:

```env
BETTER_AUTH_SECRET=troque-por-uma-chave-demo-com-mais-de-32-caracteres
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000
DATABASE_URL=./santa-adega-demo.db
DEMO_DISABLE_SIGNUP=true
NEXT_PUBLIC_DEMO_DISABLE_SIGNUP=true
```

## Gerar dados fake

```bash
npm run demo:seed
```

O script aceita somente um arquivo cujo nome seja exatamente `santa-adega-demo.db`, e recria apenas esse arquivo e seus WAL/SHM. Qualquer outro nome — inclusive `santa-adega.db` — é recusado antes da exclusão.

Os dados fake incluem:

- cerveja controlada por unidade, com garrafa e caixa de 12;
- whisky de 1 L com dose configurada em 50 ml e volume aberto;
- copão preparado com ficha técnica;
- movimentos de saldo inicial, compra, abertura e venda;
- caixa aberto, despesa, pagamento misto e troco;
- venda dividida, cliente com comanda criada, recebimento parcial e saldo restante;
- registros legados para demonstrar o histórico unificado.

Login da demo:

```text
Email: demo@santaadega.local
Senha: Demo@123456
```

## Antes de mostrar para clientes

1. Rode `npm run demo:seed` para resetar dados.
2. Rode `npm run build`.
3. Rode `npm run start`.
4. Confirme que `.env.local` aponta para `santa-adega-demo.db`, nao para o banco real.

O reset demo é destrutivo somente para o banco isolado. Faça backup se quiser conservar alterações feitas durante uma apresentação.

## Roteiro rápido da demonstração

1. Abra **Estoque** e mostre as 13 cervejas iniciais mais uma caixa comprada; vender uma caixa desconta 12 unidades.
2. Mostre o whisky com garrafas fechadas e volume aberto em ml; a dose desconta do volume aberto.
3. Abra o copão para mostrar a ficha técnica.
4. Em **Caixa**, confira o fundo e os totais por dinheiro, PIX e cartão.
5. No PDV, divida uma venda: uma parte imediata e outra para um novo cliente/comanda.
6. Em **Comandas**, faça um recebimento parcial e confira o saldo.
7. Em **Histórico**, compare a venda antiga, a venda nova, o débito e o recebimento na data em que ocorreu.

As migrations, o reset demo, os testes e o build não foram executados na sessão que implementou este MVP.

Se expor na internet, use HTTPS e defina `BETTER_AUTH_URL` e `NEXT_PUBLIC_BETTER_AUTH_URL` com o dominio publico da demo.
