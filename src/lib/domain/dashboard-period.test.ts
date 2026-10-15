import assert from "node:assert/strict";
import test from "node:test";
import { dashboardPeriodFromSearchParams, parseDashboardPeriod } from "./dashboard-period";

test("define hoje até o horário atual em São Paulo e compara a mesma janela ontem", () => {
  const periodo = parseDashboardPeriod({ periodo: "hoje" }, new Date("2026-10-08T15:30:00.000Z"));

  assert.equal(periodo.current.inicio.toISOString(), "2026-10-08T03:00:00.000Z");
  assert.equal(periodo.current.fim.toISOString(), "2026-10-08T15:30:00.000Z");
  assert.equal(periodo.previous.inicio.toISOString(), "2026-10-07T03:00:00.000Z");
  assert.equal(periodo.previous.fim.toISOString(), "2026-10-07T15:30:00.000Z");
  assert.equal(periodo.granularidade, "hora");
});

test("aceita período personalizado inclusivo em dias operacionais", () => {
  const periodo = parseDashboardPeriod({ periodo: "personalizado", inicio: "2026-10-01", fim: "2026-10-03" }, new Date("2026-10-08T15:30:00.000Z"));

  assert.equal(periodo.current.inicio.toISOString(), "2026-10-01T03:00:00.000Z");
  assert.equal(periodo.current.fim.toISOString(), "2026-10-04T03:00:00.000Z");
  assert.equal(periodo.granularidade, "dia");
});

test("calcula janelas fechadas para ontem e janelas correntes para 7 e 30 dias", () => {
  const agora = new Date("2026-10-08T15:30:00.000Z");
  const ontem = parseDashboardPeriod({ periodo: "ontem" }, agora);
  const seteDias = parseDashboardPeriod({ periodo: "7d" }, agora);
  const trintaDias = parseDashboardPeriod({ periodo: "30d" }, agora);

  assert.equal(ontem.current.inicio.toISOString(), "2026-10-07T03:00:00.000Z");
  assert.equal(ontem.current.fim.toISOString(), "2026-10-08T03:00:00.000Z");
  assert.equal(seteDias.current.inicioData, "2026-10-02");
  assert.equal(seteDias.current.fim.toISOString(), agora.toISOString());
  assert.equal(trintaDias.current.inicioData, "2026-09-09");
  assert.equal(trintaDias.granularidade, "dia");
});

test("rejeita intervalo personalizado incompleto ou invertido", () => {
  assert.throws(() => parseDashboardPeriod({ periodo: "personalizado", inicio: "2026-10-03" }), /início e fim/i);
  assert.throws(() => parseDashboardPeriod({ periodo: "personalizado", inicio: "2026-10-04", fim: "2026-10-03" }), /posterior/i);
});

test("lê os filtros do endpoint sem aceitar presets desconhecidos", () => {
  const filtros = dashboardPeriodFromSearchParams(new URLSearchParams("periodo=personalizado&inicio=2026-10-01&fim=2026-10-03"));
  assert.deepEqual(filtros, { periodo: "personalizado", inicio: "2026-10-01", fim: "2026-10-03" });
  assert.throws(() => dashboardPeriodFromSearchParams(new URLSearchParams("periodo=mes")), /inválido/i);
});
