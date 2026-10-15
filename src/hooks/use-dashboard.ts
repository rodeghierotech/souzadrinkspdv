"use client";

import { useQuery } from "@tanstack/react-query";
import type { DashboardPeriodInput } from "@/lib/domain/dashboard-period";
import type { DashboardV1 } from "@/lib/services/dashboard-service";
import { lerJsonHttp, mensagemErroHttp } from "@/lib/browser-safe";

export const dashboardKeys = {
  all: ["dashboard"] as const,
  detail: (filtros: DashboardPeriodInput) => ["dashboard", filtros] as const,
};

function queryDoDashboard(filtros: DashboardPeriodInput) {
  const query = new URLSearchParams({ periodo: filtros.periodo ?? "hoje" });
  if (filtros.inicio) query.set("inicio", filtros.inicio);
  if (filtros.fim) query.set("fim", filtros.fim);
  return query;
}

async function carregarDashboard(filtros: DashboardPeriodInput): Promise<DashboardV1> {
  const resposta = await fetch(`/api/dashboard?${queryDoDashboard(filtros)}`);
  const json = await lerJsonHttp(resposta);
  if (!resposta.ok) throw new Error(mensagemErroHttp(json, "Não foi possível carregar o dashboard."));
  return json.data;
}

export function useDashboard(filtros: DashboardPeriodInput = { periodo: "hoje" }) {
  return useQuery({
    queryKey: dashboardKeys.detail(filtros),
    queryFn: () => carregarDashboard(filtros),
    staleTime: 30_000,
  });
}

