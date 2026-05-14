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

O script recria apenas `santa-adega-demo.db` e arquivos WAL/SHM relacionados. Ele nao altera `santa-adega.db`.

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

Se expor na internet, use HTTPS e defina `BETTER_AUTH_URL` e `NEXT_PUBLIC_BETTER_AUTH_URL` com o dominio publico da demo.
