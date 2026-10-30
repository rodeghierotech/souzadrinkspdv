"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type CaixaSessaoAPI = {
  id: number; dataOperacional: string; status: "aberto" | "fechado" | "cancelado"; fundoInicialCentavos: number;
  totalDinheiroCentavos: number; totalPixCentavos: number; totalCartaoCentavos: number;
  valorEsperadoDinheiroCentavos: number | null; valorContadoCentavos: number | null; diferencaCentavos: number | null;
  observacaoFechamento: string | null; abertaAt: string; fechadaAt: string | null; canceladaAt: string | null; fechamentoCanceladoAt: string | null;
};
export type TotaisCaixaAPI = { totalDinheiroCentavos: number; totalPixCentavos: number; totalCartaoCentavos: number; totalRecebidoCentavos: number; totalVendidoCentavos: number; totalPendenteSessaoCentavos: number; comandasPendentes: number; totalSangriasCentavos: number; dinheiroFisicoEsperadoCentavos: number };
export type CaixaAtualAPI = { sessao: CaixaSessaoAPI; totais: TotaisCaixaAPI; dataOperacionalHoje: string; caixaAnteriorAberto: boolean } | null;

export function formatarCentavos(valor: number) { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor / 100); }
export function lerCentavos(texto: string) {
  const valor = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(valor)) throw new Error("Informe um valor em reais com até duas casas decimais.");
  const [reais, centavos = ""] = valor.split(".");
  const total = Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
  if (!Number.isSafeInteger(total)) throw new Error("Valor acima do limite permitido.");
  return total;
}

async function requisitar<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Erro no caixa");
  return json.data;
}

export const caixaKey = ["caixa", "atual"] as const;
export function useCaixaAtual() { return useQuery({ queryKey: caixaKey, queryFn: () => requisitar<CaixaAtualAPI>("/api/caixa/atual"), refetchInterval: 15000 }); }
function invalidarCaixaEDashboard(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([qc.invalidateQueries({ queryKey: caixaKey }), qc.invalidateQueries({ queryKey: ["dashboard"] })]);
}
export function useAbrirCaixa() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (fundoInicialCentavos: number) => requisitar<CaixaAtualAPI>("/api/caixa/abrir", { fundoInicialCentavos }), onSuccess: () => invalidarCaixaEDashboard(qc) });
}
export function useFecharCaixa() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: { caixaId: number; valorRetiradoCentavos: number }) => requisitar<CaixaAtualAPI>("/api/caixa/fechar", input), onSettled: () => invalidarCaixaEDashboard(qc) });
}
export function useCancelarAberturaCaixa() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (caixaId: number) => requisitar<unknown>(`/api/caixa/${caixaId}/cancelar-abertura`, {}), onSettled: () => invalidarCaixaEDashboard(qc) });
}
export function useCancelarFechamentoCaixa() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (caixaId: number) => requisitar<unknown>(`/api/caixa/${caixaId}/cancelar-fechamento`, {}), onSettled: () => invalidarCaixaEDashboard(qc) });
}
export function useRegistrarSangria() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: { caixaId: number; valorCentavos: number; motivo: string }) => requisitar<CaixaAtualAPI>("/api/caixa/sangrias", input), onSuccess: () => invalidarCaixaEDashboard(qc) });
}
