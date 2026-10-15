"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type DespesaAPI = { id: number; descricao: string; categoria: string; valorCentavos: number; data: string; createdAt: string };
export type DespesaInputAPI = Pick<DespesaAPI, "descricao" | "categoria" | "valorCentavos" | "data">;
export type CompraResumoAPI = { id: number; data: string; custoTotalCentavos: number; observacao: string | null };
export type ResumoMensalAPI = {
  anoMes: string; totalRecebidoCentavos: number; despesasCentavos: number; comprasCentavos: number;
  resultadoCentavos: number; pendenteComandasCentavos: number; despesas: DespesaAPI[]; compras: CompraResumoAPI[];
};

async function requisitar<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Erro ao carregar financeiro");
  return json.data;
}
const resumoKey = ["financeiro", "resumo"] as const;
const despesasKey = ["financeiro", "despesas"] as const;
export function useResumoMensal(mes: string) { return useQuery({ queryKey: [...resumoKey, mes], queryFn: () => requisitar<ResumoMensalAPI>(`/api/financeiro/resumo?mes=${encodeURIComponent(mes)}`) }); }
export function useDespesas(mes: string) { return useQuery({ queryKey: [...despesasKey, mes], queryFn: () => requisitar<DespesaAPI[]>(`/api/despesas?mes=${encodeURIComponent(mes)}`) }); }
function useMutacaoDespesa<TInput>(mutationFn: (input: TInput) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => { qc.invalidateQueries({ queryKey: resumoKey }); qc.invalidateQueries({ queryKey: despesasKey }); qc.invalidateQueries({ queryKey: ["dashboard"] }); } });
}
export function useCriarDespesa() { return useMutacaoDespesa((input: DespesaInputAPI) => requisitar<DespesaAPI>("/api/despesas", "POST", input)); }
export function useAtualizarDespesa() { return useMutacaoDespesa((input: DespesaInputAPI & { id: number }) => requisitar<DespesaAPI>(`/api/despesas/${input.id}`, "PUT", input)); }
export function useExcluirDespesa() { return useMutacaoDespesa((id: number) => requisitar<DespesaAPI>(`/api/despesas/${id}`, "DELETE")); }
