import assert from "node:assert/strict";
import test from "node:test";
import { obterUrlBancoDemo } from "./seed-safety";

test("seed demonstrativo exige uma URL PostgreSQL exclusiva", () => {
  const demo = "postgresql://demo:senha@demo.example.com:5432/demo";
  assert.equal(obterUrlBancoDemo({ DEMO_DATABASE_URL: demo }), demo);
  assert.throws(() => obterUrlBancoDemo({}), /DEMO_DATABASE_URL é obrigatória/i);
  assert.throws(
    () => obterUrlBancoDemo({ DEMO_DATABASE_URL: "./souza-drinks-demo.db" }),
    /deve usar uma URL PostgreSQL/i,
  );
});

test("seed demonstrativo recusa a URL operacional ou de testes", () => {
  const demo = "postgresql://demo:senha@demo.example.com:5432/demo";
  assert.throws(
    () => obterUrlBancoDemo({ DEMO_DATABASE_URL: demo, DATABASE_URL: demo }),
    /não pode apontar para a URL operacional/i,
  );
  assert.throws(
    () => obterUrlBancoDemo({ DEMO_DATABASE_URL: demo, TEST_DATABASE_URL: demo }),
    /não pode apontar para a URL de testes/i,
  );
});
