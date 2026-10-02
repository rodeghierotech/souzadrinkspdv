import assert from "node:assert/strict";
import test from "node:test";
import { dataOperacional } from "./business-date";

test("usa o dia de São Paulo mesmo quando UTC já passou da meia-noite", () => {
  assert.equal(dataOperacional(new Date("2026-10-02T02:30:00Z")), "2026-10-01");
});

test("retorna uma data ISO operacional no limite do dia local", () => {
  assert.equal(dataOperacional(new Date("2026-10-02T03:00:00Z")), "2026-10-02");
});

test("rejeita uma data inválida", () => {
  assert.throws(() => dataOperacional(new Date(Number.NaN)), /data/i);
});
