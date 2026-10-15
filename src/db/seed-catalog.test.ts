import assert from "node:assert/strict";
import test from "node:test";
import { metadadosAusentesDoExemplo } from "./seed-catalog";
import type { Produto } from "./schema.postgres";

function produtoExistente(parcial: Partial<Produto> = {}): Produto {
  return { id: 1, nome: "Whisky", preco: 100, custoCentavos: parcial.custoCentavos ?? null, codigoBarras: null, categoria: "bebida", marca: null, tipoEstoque: "sem_controle", conteudoEmbalagemMl: null, volumeDoseMl: null, ativo: true, createdAt: new Date(0), updatedAt: new Date(0), ...parcial, estoqueMinimo: parcial.estoqueMinimo ?? 0 };
}

test("seed aditivo completa somente metadados ausentes", () => {
  assert.deepEqual(metadadosAusentesDoExemplo(produtoExistente(), { nome: "Whisky", preco: 110, marca: "Marca demo", tipoEstoque: "liquido", conteudoEmbalagemMl: 1000, volumeDoseMl: 50 }), {
    marca: "Marca demo",
    conteudoEmbalagemMl: 1000,
    volumeDoseMl: 50,
  });
});

test("seed aditivo não sobrescreve configuração existente", () => {
  assert.deepEqual(metadadosAusentesDoExemplo(produtoExistente({ marca: "Do operador", tipoEstoque: "liquido", conteudoEmbalagemMl: 750, volumeDoseMl: 30 }), { nome: "Whisky", preco: 110, marca: "Marca demo", tipoEstoque: "liquido", conteudoEmbalagemMl: 1000, volumeDoseMl: 50 }), {});
});
