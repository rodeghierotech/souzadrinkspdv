"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PromocaoAtiva } from "@/lib/services/promotion-service";
import {
  melhorPromocaoPara,
  aplicarPromocao,
  isPromocaoValida,
} from "@/lib/services/promotion-service";

const API = "/api/promocoes";

// ─── API Types ────────────────────────────────────────────────────────────────

export interface ProdutoResumido {
  id: number;
  nome: string;
  preco: number;
}

export interface PromocaoAPI {
  id: number;
  nome: string;
  tipo: "valor" | "percentual";
  valor: number;
  dataInicio: string;
  dataFim: string;
  horaInicio: string | null;
  horaFim: string | null;
  ativo: boolean;
  produtoIds: number[];
  produtos?: ProdutoResumido[];
  createdAt: string | null;
}

export interface PromocaoInput {
  nome: string;
  tipo: "valor" | "percentual";
  valor: number;
  dataInicio: string;
  dataFim: string;
  horaInicio?: string | null;
  horaFim?: string | null;
  ativo: boolean;
  produtoIds: number[];
}

// ─── Keys ─────────────────────────────────────────────────────────────────────

export const promocaoKeys = {
  all: ["promocoes"] as const,
  list: () => [...promocaoKeys.all, "list"] as const,
  ativas: () => [...promocaoKeys.all, "ativas"] as const,
};

// ─── Hooks ────────────────────────────────────────────────────────────────────

export function usePromocoes() {
  return useQuery({
    queryKey: promocaoKeys.list(),
    queryFn: async (): Promise<PromocaoAPI[]> => {
      const res = await fetch(API);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
  });
}

/**
 * Busca promoções atualmente válidas (ativas + dentro do período/horário).
 * Revalida a cada 60s para capturar promoções que começam/terminam no horário.
 */
export function usePromocoesAtivas() {
  return useQuery({
    queryKey: promocaoKeys.ativas(),
    queryFn: async (): Promise<PromocaoAtiva[]> => {
      const res = await fetch(`${API}?ativas=true`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data as PromocaoAtiva[];
    },
    refetchInterval: 60_000, // re-verifica a cada 1 minuto
    staleTime: 30_000,
  });
}

export function useCreatePromocao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: PromocaoInput): Promise<PromocaoAPI> => {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: promocaoKeys.all }),
  });
}

export function useUpdatePromocao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<PromocaoInput> }): Promise<PromocaoAPI> => {
      const res = await fetch(`${API}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: promocaoKeys.all }),
  });
}

export function useDeletePromocao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API}/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: promocaoKeys.all }),
  });
}

// ─── Helper: preço com promoção ───────────────────────────────────────────────

export { melhorPromocaoPara, aplicarPromocao, isPromocaoValida };
