import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { invalidarCachesProduto, produtoKeys } from "./use-produtos";

test("mutação de produto invalida catálogo e saldos de estoque", async () => {
  const qc = new QueryClient();
  qc.setQueryData(produtoKeys.list(), []);
  qc.setQueryData(["estoque", "saldos"], []);
  await invalidarCachesProduto(qc);
  assert.equal(qc.getQueryState(produtoKeys.list())?.isInvalidated, true);
  assert.equal(qc.getQueryState(["estoque", "saldos"])?.isInvalidated, true);
  qc.clear();
});
