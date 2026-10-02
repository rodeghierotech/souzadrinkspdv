import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { invalidarCachesEntrada } from "./use-estoque";

test("entrada de estoque invalida saldos, movimentos e resultado financeiro após compra", async () => {
  const qc = new QueryClient();
  try {
    qc.setQueryData(["estoque", "saldos"], []);
    qc.setQueryData(["estoque", "movimentos"], []);
    qc.setQueryData(["financeiro", "resumo", "2026-10"], { comprasCentavos: 0 });
    await invalidarCachesEntrada(qc);
    assert.equal(qc.getQueryState(["estoque", "saldos"])?.isInvalidated, true);
    assert.equal(qc.getQueryState(["estoque", "movimentos"])?.isInvalidated, true);
    assert.equal(qc.getQueryState(["financeiro", "resumo", "2026-10"])?.isInvalidated, true);
  } finally { qc.clear(); }
});
