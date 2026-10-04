import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { resolverBancoDemo, selecionarBancoDemo } from "./seed-safety";

test("demo aceita somente o arquivo isolado esperado", () => {
  assert.equal(resolverBancoDemo("./santa-adega-demo.db", "C:/workspace"), path.resolve("C:/workspace", "santa-adega-demo.db"));
  assert.throws(() => resolverBancoDemo("./santa-adega.db", "C:/workspace"), /recusado/i);
  assert.throws(() => resolverBancoDemo("C:/dados/producao.db", "C:/workspace"), /recusado/i);
});

test("demo prioriza override explícito e senão usa o mesmo DATABASE_URL da aplicação", () => {
  assert.equal(selecionarBancoDemo(" C:/demo/santa-adega-demo.db ", "C:/app/santa-adega-demo.db"), "C:/demo/santa-adega-demo.db");
  assert.equal(selecionarBancoDemo(undefined, " C:/app/santa-adega-demo.db "), "C:/app/santa-adega-demo.db");
  assert.equal(selecionarBancoDemo(undefined, undefined), "./santa-adega-demo.db");
});
