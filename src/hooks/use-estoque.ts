"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ProdutoAPI, TipoMovimentoEstoque, TipoSaldoEstoque } from "@/types";
import { lerJsonHttp, mensagemErroHttp } from "@/lib/browser-safe";
import type { StatusEstoque } from "@/lib/domain/stock-status";

export type SaldoProduto = ProdutoAPI & { unidadesFechadas: number; volumeAbertoMl: number; statusEstoque?: StatusEstoque | null };
export type MovimentoAPI = { id: number; produtoId: number; tipoSaldo: TipoSaldoEstoque; quantidadeBase: number; tipoMovimento: TipoMovimentoEstoque; origemTipo: string | null; origemId: number | null; observacao: string | null; createdAt: string };
const keys = { saldos: ["estoque", "saldos"] as const, movimentos: ["estoque", "movimentos"] as const };

async function obter<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const json = await lerJsonHttp(response);
  if (!response.ok) throw new Error(mensagemErroHttp(json, "Não foi possível carregar o estoque."));
  return json.data;
}
async function enviar<T>(url: string, input: unknown): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  const json = await lerJsonHttp(response);
  if (!response.ok) throw Object.assign(new Error(mensagemErroHttp(json, "Não foi possível salvar a movimentação de estoque.")), { code: json.code as string | undefined });
  return json.data;
}

export function useSaldosEstoque() { return useQuery({ queryKey: keys.saldos, queryFn: () => obter<SaldoProduto[]>("/api/estoque/saldos") }); }
export function useMovimentosEstoque(filtros: { produtoId?: number; inicio?: string; fim?: string; limit?: number } = {}) {
  const query = new URLSearchParams();
  if (filtros.produtoId) query.set("produtoId", String(filtros.produtoId));
  if (filtros.inicio) query.set("inicio", filtros.inicio);
  if (filtros.fim) query.set("fim", filtros.fim);
  if (filtros.limit) query.set("limit", String(filtros.limit));
  return useQuery({ queryKey: [...keys.movimentos, filtros], queryFn: () => obter<MovimentoAPI[]>(`/api/estoque/movimentos?${query}`) });
}
async function invalidarCachesEstoque(qc: QueryClient) {
  await Promise.all([qc.invalidateQueries({ queryKey: keys.saldos }), qc.invalidateQueries({ queryKey: keys.movimentos }), qc.invalidateQueries({ queryKey: ["dashboard"] })]);
}
export async function invalidarCachesEntrada(qc: QueryClient) {
  await Promise.all([qc.invalidateQueries({ queryKey: keys.saldos }), qc.invalidateQueries({ queryKey: keys.movimentos }), qc.invalidateQueries({ queryKey: ["financeiro", "resumo"] }), qc.invalidateQueries({ queryKey: ["dashboard"] })]);
}
function useOperacao(url: string, compraPossivel = false) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: unknown) => enviar(url, input), onSuccess: () => compraPossivel ? invalidarCachesEntrada(qc) : invalidarCachesEstoque(qc) });
}
export function useRegistrarEntrada() { return useOperacao("/api/estoque/entradas", true); }
export function useRegistrarAjuste() { return useOperacao("/api/estoque/ajustes"); }
