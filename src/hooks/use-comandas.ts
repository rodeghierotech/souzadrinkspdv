import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ComandaAPI } from "@/types";

const API = "/api/comandas";

export const comandaKeys = {
  all: ["comandas"] as const,
  list: (params: Record<string, string | undefined>) =>
    [...comandaKeys.all, "list", params] as const,
  detail: (id: number) => [...comandaKeys.all, id] as const,
};

export function useComandasAbertas() {
  return useQuery({
    queryKey: comandaKeys.list({ status: "aberta" }),
    queryFn: async (): Promise<ComandaAPI[]> => {
      const res = await fetch(`${API}?status=aberta&limit=50`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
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
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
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
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    enabled: !!id,
    staleTime: 30 * 1000, // 30 segundos
    gcTime: 2 * 60 * 1000, // 2 minutos
  });
}

export function useCreateComanda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      identificador: string;
      observacao?: string;
    }): Promise<ComandaAPI> => {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: comandaKeys.all });
    },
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
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: comandaKeys.all });
      qc.invalidateQueries({ queryKey: comandaKeys.detail(id) });
    },
  });
}

export function useAddItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      comandaId,
      produtoId,
      quantidade = 1,
    }: {
      comandaId: number;
      produtoId: number;
      quantidade?: number;
    }) => {
      const res = await fetch(`${API}/${comandaId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ produtoId, quantidade }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    onSuccess: (_, { comandaId }) => {
      qc.invalidateQueries({ queryKey: comandaKeys.detail(comandaId) });
      qc.invalidateQueries({ queryKey: comandaKeys.list({ status: "aberta" }) });
    },
  });
}

export function useRemoveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      comandaId,
      itemId,
      removeAll = false,
    }: {
      comandaId: number;
      itemId: number;
      removeAll?: boolean;
    }) => {
      const url = `${API}/${comandaId}/items?itemId=${itemId}&removeAll=${removeAll}`;
      const res = await fetch(url, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    onSuccess: (_, { comandaId }) => {
      qc.invalidateQueries({ queryKey: comandaKeys.detail(comandaId) });
      qc.invalidateQueries({ queryKey: comandaKeys.list({ status: "aberta" }) });
    },
  });
}
