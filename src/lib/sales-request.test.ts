import assert from "node:assert/strict";
import test from "node:test";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { createTestDb } from "../test/create-test-db";
import { consumo, produto, recebimento } from "../db/schema.postgres";
import { abrirCaixa } from "./services/cash-register-service";
import { adaptarVendaLegada, finalizarConsumo } from "./services/sales-service";
import { prepararTentativaVenda } from "./sales-request";

const dados = { itens: [{ produtoId: 1, quantidade: 1 }], formaPagamento: "pix" as const };

test("retry manual conserva as variáveis; venda intencional nova recebe UUID mesmo com dados iguais", () => {
  let sequencia = 0;
  const gerarChave = () => `uuid-${++sequencia}`;
  const primeira = prepararTentativaVenda(dados, null, gerarChave);
  const retry = prepararTentativaVenda({ ...dados, itens: [{ produtoId: 1, quantidade: 1 }] }, primeira, gerarChave);
  assert.equal(retry.variaveis, primeira.variaveis);
  assert.equal(retry.variaveis.idempotencyKey, "uuid-1");
  const novaVenda = prepararTentativaVenda(dados, null, gerarChave);
  assert.equal(novaVenda.variaveis.idempotencyKey, "uuid-2");
  const editada = prepararTentativaVenda({ ...dados, itens: [{ produtoId: 1, quantidade: 2 }] }, retry, gerarChave);
  assert.equal(editada.variaveis.idempotencyKey, "uuid-3");
});

test("gesto sem mudança semântica conserva a tentativa; valor efetivamente diferente renova a chave", () => {
  let sequencia = 0;
  const gerarChave = () => `semantica-${++sequencia}`;
  type Rascunho = { itens: typeof dados.itens; formaPagamento: "pix" | "cartao"; descontoValor: number };
  const primeira = prepararTentativaVenda<Rascunho>({ ...dados, descontoValor: 10 }, null, gerarChave);

  const mesmoMetodo = prepararTentativaVenda(
    { ...dados, formaPagamento: "pix" as const, descontoValor: 10.0 },
    primeira,
    gerarChave
  );
  assert.equal(mesmoMetodo, primeira);

  const metodoAlterado = prepararTentativaVenda(
    { ...dados, formaPagamento: "cartao" as const, descontoValor: 10 },
    mesmoMetodo,
    gerarChave
  );
  assert.equal(metodoAlterado.variaveis.idempotencyKey, "semantica-2");
});

test("variáveis preparadas são snapshot e não mudam com edição posterior do carrinho", () => {
  const rascunho = { ...dados, itens: [{ produtoId: 1, quantidade: 1 }] };
  const tentativa = prepararTentativaVenda(rascunho, null, () => "snapshot");
  rascunho.itens[0].quantidade = 9;
  assert.equal(tentativa.variaveis.itens[0].quantidade, 1);
});

test("React Query repete as mesmas variáveis após perda de resposta e o servidor recebe uma só venda", async () => {
  const f = await createTestDb();
  const queryClient = new QueryClient();
  try {
    const agora = new Date("2026-10-02T15:00:00Z");
    await abrirCaixa(0, f.db, agora);
    await f.db.insert(produto).values({ id: 1, nome: "Teste", preco: 10, tipoEstoque: "sem_controle" });
    const tentativa = prepararTentativaVenda(dados, null, () => "uuid-antes-do-transporte");
    const vistas: string[] = [];
    let primeiraResposta = true;
    const observer = new MutationObserver(queryClient, {
      retry: 1,
      retryDelay: 0,
      mutationFn: async (variaveis: typeof tentativa.variaveis) => {
        vistas.push(JSON.stringify(variaveis));
        const resultado = await finalizarConsumo(adaptarVendaLegada(variaveis, variaveis.idempotencyKey), f.db, agora);
        // O commit ocorreu; a primeira resposta se perde antes de chegar ao cliente.
        if (primeiraResposta) { primeiraResposta = false; throw new Error("resposta perdida"); }
        return resultado;
      },
    });
    const resultado = await observer.mutate(tentativa.variaveis);
    assert.equal(vistas.length, 2);
    assert.equal(vistas[0], vistas[1]);
    assert.equal(resultado.idempotencyKey, "uuid-antes-do-transporte");
    assert.equal((await f.db.select().from(consumo)).length, 1);
    assert.equal((await f.db.select().from(recebimento)).length, 1);
    const nova = prepararTentativaVenda(dados, null, () => "uuid-nova-venda");
    await observer.mutate(nova.variaveis);
    assert.equal((await f.db.select().from(consumo)).length, 2);
  } finally { queryClient.clear(); await f.close(); }
});
