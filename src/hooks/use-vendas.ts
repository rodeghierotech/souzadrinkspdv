import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormaPagamento } from "@/db/schema";

const API = "/api/vendas";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface VendaItemPayload {
  produtoId: number;
  quantidade: number;
}

export interface VendaPayload {
  /** Opcional para consumidores legados; a venda rápida interna sempre envia. */
  idempotencyKey?: string;
  itens: VendaItemPayload[];
  formaPagamento: FormaPagamento;
  valorRecebido?: number;
  descontoValor?: number;
  descontoPercentual?: number;
}

export interface VendaItemAPI {
  id: number;
  vendaId: number;
  produtoId: number;
  nomeProduto: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
}

export interface VendaAPI {
  id: number;
  /** Subtotal bruto: soma dos itens sem desconto */
  total: number;
  descontoValor: number | null;
  descontoPercentual: number | null;
  /** Total que o cliente paga (total - desconto) */
  totalFinal: number | null;
  formaPagamento: FormaPagamento;
  valorRecebido: number | null;
  troco: number | null;
  createdAt: string | null;
  itens: VendaItemAPI[];
}

export interface CartItem {
  produtoId: number;
  nome: string;
  /** Preço original sem promoção */
  preco: number;
  quantidade: number;
  /** Preço efetivo aplicado (com promoção, se existir) */
  precoComPromocao: number;
  /** Promoção aplicada, se houver */
  promocao: { id: number; nome: string; tipo: string; valor: number } | null;
}

// ─── Desconto state type (usado no quick-sale) ────────────────────────────────

export type TipoDesconto = "valor" | "percentual";

export interface DescontoState {
  tipo: TipoDesconto;
  valor: string; // string para controle do input, parseado antes de enviar
}

// ─── Cálculo client-side (espelho do servidor, para exibição em tempo real) ──
// Usa a mesma lógica de arredondamento da API para garantir consistência.

// Cálculo de desconto client-side usa precoComPromocao (preço já com promoção)
export function calcDescontoPreview(
  subtotal: number,
  desconto: DescontoState
): { valorDesconto: number; totalFinal: number } {
  const base = Math.round(subtotal * 100) / 100;
  const raw = parseFloat(desconto.valor.replace(",", "."));

  if (isNaN(raw) || raw <= 0) {
    return { valorDesconto: 0, totalFinal: base };
  }

  if (desconto.tipo === "percentual") {
    const pct = Math.min(raw, 100);
    const valorDesconto = Math.round(base * pct) / 100;
    const totalFinal = Math.max(0, Math.round((base - valorDesconto) * 100) / 100);
    return { valorDesconto, totalFinal };
  }

  // valor fixo
  const valorDesconto = Math.min(Math.round(raw * 100) / 100, base);
  const totalFinal = Math.max(0, Math.round((base - valorDesconto) * 100) / 100);
  return { valorDesconto, totalFinal };
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

export const vendaKeys = {
  all: ["vendas"] as const,
  list: () => [...vendaKeys.all, "list"] as const,
};

export function useVendas() {
  return useQuery({
    queryKey: vendaKeys.list(),
    queryFn: async (): Promise<VendaAPI[]> => {
      const res = await fetch(`${API}?limit=50`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json.data;
    },
    staleTime: 60 * 1000, // 1 minuto
    gcTime: 5 * 60 * 1000, // 5 minutos
    refetchOnWindowFocus: false,
  });
}

export function useFinalizarVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: VendaPayload): Promise<VendaAPI> => {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Erro ao registrar venda");
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: vendaKeys.all });
    },
  });
}
