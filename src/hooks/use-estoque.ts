"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ProdutoAPI, TipoMovimentoEstoque, TipoSaldoEstoque } from "@/types";

export type SaldoProduto = ProdutoAPI & { unidadesFechadas: number; volumeAbertoMl: number };
export type MovimentoAPI = { id: number; produtoId: number; tipoSaldo: TipoSaldoEstoque; quantidadeBase: number; tipoMovimento: TipoMovimentoEstoque; origemTipo: string | null; origemId: number | null; observacao: string | null; createdAt: string };
const keys = { saldos: ["estoque", "saldos"] as const, movimentos: ["estoque", "movimentos"] as const };

async function obter<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Erro ao carregar estoque");
  return json.data;
}
async function enviar<T>(url: string, input: unknown): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  const json = await response.json();
  if (!response.ok) throw Object.assign(new Error(json.error || "Erro ao salvar estoque"), { code: json.code as string | undefined });
  return json.data;
}

export function useSaldosEstoque() { return useQuery({ queryKey: keys.saldos, queryFn: () => obter<SaldoProduto[]>("/api/estoque/saldos") }); }
export function useMovimentosEstoque(filtros: { produtoId?: number; inicio?: string; fim?: string } = {}) {
  const query = new URLSearchParams();
  if (filtros.produtoId) query.set("produtoId", String(filtros.produtoId));
  if (filtros.inicio) query.set("inicio", filtros.inicio);
  if (filtros.fim) query.set("fim", filtros.fim);
  return useQuery({ queryKey: [...keys.movimentos, filtros], queryFn: () => obter<MovimentoAPI[]>(`/api/estoque/movimentos?${query}`) });
}
async function invalidarCachesEstoque(qc: QueryClient) {
  await Promise.all([qc.invalidateQueries({ queryKey: keys.saldos }), qc.invalidateQueries({ queryKey: keys.movimentos })]);
}
export async function invalidarCachesEntrada(qc: QueryClient) {
  await Promise.all([qc.invalidateQueries({ queryKey: keys.saldos }), qc.invalidateQueries({ queryKey: keys.movimentos }), qc.invalidateQueries({ queryKey: ["financeiro", "resumo"] })]);
}
function useOperacao(url: string, compraPossivel = false) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: unknown) => enviar(url, input), onSuccess: () => compraPossivel ? invalidarCachesEntrada(qc) : invalidarCachesEstoque(qc) });
}
export function useRegistrarEntrada() { return useOperacao("/api/estoque/entradas", true); }
export function useRegistrarAjuste() { return useOperacao("/api/estoque/ajustes"); }
