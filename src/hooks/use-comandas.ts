import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { ClienteAPI, ComandaAPI } from "@/types";
import type { ConfirmacaoEstoque } from "@/lib/domain/inventory";
import type { FormaPagamento, TipoCartao } from "@/db/schema.postgres";
import { lerJsonHttp, mensagemErroHttp } from "@/lib/browser-safe";
import { concluirTentativaItemComanda, ErroItemComandaApi, prepararTentativaItemComanda, urlRemocaoConsumoComanda, type TentativasItemComanda } from "@/lib/command-item-request";

const API = "/api/comandas";

export const comandaKeys = {
  all: ["comandas"] as const,
  list: (params: Record<string, string | undefined>) =>
    [...comandaKeys.all, "list", params] as const,
  detail: (id: number) => [...comandaKeys.all, id] as const,
};

export type EfeitoMutacaoComanda = "comanda" | "cliente" | "consumo" | "financeiro";

export function chavesInvalidacaoComanda(comandaId: number, efeito: EfeitoMutacaoComanda): readonly (readonly unknown[])[] {
  const chaves: (readonly unknown[])[] = [comandaKeys.all, comandaKeys.detail(comandaId), ["dashboard"] as const];
  if (efeito === "cliente") chaves.push(["clientes"] as const);
  if (efeito === "consumo") chaves.push(["estoque", "saldos"] as const, ["estoque", "movimentos"] as const, ["produtos"] as const, ["vendas"] as const, ["financeiro", "resumo"] as const);
  if (efeito === "financeiro") chaves.push(["caixa", "atual"] as const, ["financeiro", "resumo"] as const, ["vendas"] as const);
  return chaves;
}

async function invalidarMutacaoComanda(qc: QueryClient, comandaId: number, efeito: EfeitoMutacaoComanda) {
  await Promise.all(chavesInvalidacaoComanda(comandaId, efeito).map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useComandasAbertas() {
  return useQuery({
    queryKey: comandaKeys.list({ status: "aberta" }),
    queryFn: async (): Promise<ComandaAPI[]> => {
      const res = await fetch(`${API}?status=aberta`);
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível carregar as comandas abertas."));
      return json.data;
    },
    staleTime: 30 * 1000, // 30 segundos
    gcTime: 60 * 1000, // 1 minuto
    refetchInterval: 30000,
  });
}

export interface HistoricoParams {
  status?: string;
  date?: string;        // filtro por dia exato "YYYY-MM-DD"
  dataInicio?: string;  // início do período "YYYY-MM-DD"
  dataFim?: string;     // fim do período "YYYY-MM-DD"
}

export function useComandasHistorico(params: HistoricoParams = {}) {
  const { status = "todos", date, dataInicio, dataFim } = params;

  return useQuery({
    queryKey: comandaKeys.list({ status, date, dataInicio, dataFim }),
    queryFn: async (): Promise<ComandaAPI[]> => {
      const qs = new URLSearchParams();
      qs.set("status", status);
      qs.set("limit", "200");
      if (date) qs.set("date", date);
      if (dataInicio) qs.set("dataInicio", dataInicio);
      if (dataFim) qs.set("dataFim", dataFim);

      const res = await fetch(`${API}?${qs}`);
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível carregar o histórico de comandas."));
      return json.data;
    },
    staleTime: 60 * 1000, // 1 minuto
    gcTime: 5 * 60 * 1000, // 5 minutos
    refetchOnWindowFocus: false,
  });
}

export function useComanda(id: number | null) {
  return useQuery({
    queryKey: comandaKeys.detail(id!),
    queryFn: async (): Promise<ComandaAPI> => {
      const res = await fetch(`${API}/${id}`);
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível carregar a comanda."));
      return json.data;
    },
    enabled: !!id,
    staleTime: 30 * 1000, // 30 segundos
    gcTime: 2 * 60 * 1000, // 2 minutos
  });
}

export function useBuscarClientes(termo: string) {
  return useQuery({
    queryKey: ["clientes", termo] as const,
    queryFn: async (): Promise<ClienteAPI[]> => { const res = await fetch(`/api/clientes?q=${encodeURIComponent(termo)}`); const json = await lerJsonHttp(res); if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível buscar clientes.")); return json.data; },
    enabled: termo.trim().length > 0,
    staleTime: 30_000,
  });
}

export function useCreateComanda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      identificador: string;
      telefone?: string;
      observacao?: string;
    }): Promise<ComandaAPI> => {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível criar a comanda."));
      return json.data;
    },
    onSuccess: (criada) => invalidarMutacaoComanda(qc, criada.id, "cliente"),
  });
}

export function useUpdateComanda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: { status?: string; identificador?: string; observacao?: string };
    }): Promise<ComandaAPI> => {
      const res = await fetch(`${API}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível atualizar a comanda."));
      return json.data;
    },
    onSuccess: (_, { id }) => invalidarMutacaoComanda(qc, id, "comanda"),
  });
}

export function useAddItem() {
  const qc = useQueryClient();
  const tentativasRef = useRef<TentativasItemComanda>(new Map());
  useEffect(() => () => tentativasRef.current.clear(), []);
  return useMutation({
    mutationFn: async ({
      comandaId,
      produtoId,
      quantidade = 1,
      apresentacaoId,
      geloNovo,
      idempotencyKey,
      confirmacoes,
    }: {
      comandaId: number;
      produtoId: number;
      quantidade?: number;
      apresentacaoId?: number;
      geloNovo?: boolean;
      idempotencyKey?: string;
      confirmacoes?: ConfirmacaoEstoque[];
    }) => {
      const tentativa = prepararTentativaItemComanda({ comandaId, produtoId, apresentacaoId, geloNovo, quantidade, confirmacoes, idempotencyKey }, tentativasRef.current);
      const res = await fetch(`${API}/${comandaId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ produtoId, apresentacaoId, geloNovo, quantidade, idempotencyKey: tentativa.idempotencyKey, confirmacoes }),
      });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new ErroItemComandaApi({ ...json, error: mensagemErroHttp(json, "Não foi possível adicionar o item à comanda.") }, res.status);
      concluirTentativaItemComanda(tentativasRef.current, tentativa);
      return json.data;
    },
    onSuccess: (_, { comandaId }) => invalidarMutacaoComanda(qc, comandaId, "consumo"),
  });
}

export function useReceberComanda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ comandaId, ...data }: { comandaId: number; idempotencyKey: string; valorCentavos: number; descontoCentavos?: number; parcelas: { formaPagamento: FormaPagamento; tipoCartao?: TipoCartao; valorCentavos: number }[]; valorRecebidoDinheiroCentavos?: number }) => {
      const res = await fetch(`${API}/${comandaId}/recebimentos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível registrar o recebimento."));
      return json.data;
    },
    onSuccess: (_, { comandaId }) => invalidarMutacaoComanda(qc, comandaId, "financeiro"),
  });
}

export function useEstornarRecebimento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ comandaId, recebimentoId }: { comandaId: number; recebimentoId: number }) => {
      const res = await fetch(`${API}/${comandaId}/recebimentos`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recebimentoId }) });
      const json = await lerJsonHttp(res); if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível estornar o recebimento.")); return json.data;
    },
    onSuccess: (_, { comandaId }) => invalidarMutacaoComanda(qc, comandaId, "financeiro"),
  });
}

export function useRemoveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      comandaId,
      itemId,
      lancamentoId,
      removeAll = false,
    }: {
      comandaId: number;
      itemId?: number;
      lancamentoId?: number | null;
      removeAll?: boolean;
    }) => {
      if (lancamentoId && !removeAll) throw new Error("Snapshot de consumo só permite remoção integral explícita.");
      const url = lancamentoId ? urlRemocaoConsumoComanda(comandaId, lancamentoId) : `${API}/${comandaId}/items?itemId=${itemId}&removeAll=${removeAll}`;
      const res = await fetch(url, { method: "DELETE" });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível remover o item da comanda."));
      return json.data;
    },
    onSuccess: (_, { comandaId, lancamentoId }) => invalidarMutacaoComanda(qc, comandaId, lancamentoId ? "consumo" : "comanda"),
  });
}

export function useRemoverCobranca() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ comandaId, lancamentoId }: { comandaId: number; lancamentoId: number }) => {
      const res = await fetch(urlRemocaoConsumoComanda(comandaId, lancamentoId), { method: "DELETE" });
      const json = await lerJsonHttp(res); if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível remover a cobrança.")); return json.data;
    },
    onSuccess: (_, { comandaId }) => invalidarMutacaoComanda(qc, comandaId, "consumo"),
  });
}
