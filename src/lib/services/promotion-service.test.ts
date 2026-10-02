import assert from "node:assert/strict";
import test from "node:test";
import { formatDateLocal, formatTimeLocal, isPromocaoValida, melhorPromocaoPara, type PromocaoAtiva } from "./promotion-service";

const promo: PromocaoAtiva = { id: 1, nome: "Dia 1", tipo: "percentual", valor: 10, dataInicio: "2026-10-01", dataFim: "2026-10-01", horaInicio: null, horaFim: null, produtoIds: [1] };

test("data e hora usam São Paulo na virada UTC e representam meia-noite como 00:00", () => {
  assert.equal(formatDateLocal(new Date("2026-10-02T02:59:00Z")), "2026-10-01");
  assert.equal(formatTimeLocal(new Date("2026-10-02T02:59:00Z")), "23:59");
  assert.equal(formatDateLocal(new Date("2026-10-02T03:00:00Z")), "2026-10-02");
  assert.equal(formatTimeLocal(new Date("2026-10-02T03:00:00Z")), "00:00");
});

test("validade diária encerra na meia-noite de São Paulo e não na meia-noite UTC", () => {
  assert.equal(isPromocaoValida(promo, new Date("2026-10-02T02:59:59Z")), true);
  assert.equal(isPromocaoValida(promo, new Date("2026-10-02T03:00:00Z")), false);
  assert.equal(isPromocaoValida(promo, new Date("2026-10-01T02:59:59Z")), false);
  assert.equal(isPromocaoValida(promo, new Date("2026-10-01T03:00:00Z")), true);
});

test("happy hour e seleção da melhor promoção usam horários de São Paulo", () => {
  const happyHour = { ...promo, horaInicio: "18:00", horaFim: "21:00" };
  assert.equal(isPromocaoValida(happyHour, new Date("2026-10-01T18:30:00Z")), false); // 15:30
  assert.equal(isPromocaoValida(happyHour, new Date("2026-10-01T21:00:00Z")), true); // 18:00
  assert.equal(isPromocaoValida(happyHour, new Date("2026-10-02T00:00:00Z")), true); // 21:00 dia 1
  assert.equal(isPromocaoValida(happyHour, new Date("2026-10-02T00:01:00Z")), false);
  assert.equal(melhorPromocaoPara(1, 10, [happyHour], new Date("2026-10-02T00:00:00Z"))?.id, 1);
});

test("janela dentro da madrugada obedece ao dia local, sem habilitar janelas noturnas não suportadas", () => {
  const madrugada = { ...promo, horaInicio: "00:00", horaFim: "01:00" };
  assert.equal(isPromocaoValida(madrugada, new Date("2026-10-01T03:30:00Z")), true);
  assert.equal(isPromocaoValida(madrugada, new Date("2026-10-01T00:30:00Z")), false);
  const naoSuportada = { ...promo, horaInicio: "22:00", horaFim: "02:00" };
  assert.equal(isPromocaoValida(naoSuportada, new Date("2026-10-02T02:00:00Z")), false);
});
