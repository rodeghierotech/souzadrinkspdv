import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormaPagamento, TipoCartao } from "@/db/schema.postgres";
import type { ConfirmacaoEstoque } from "@/lib/domain/inventory";
import { lerJsonHttp, mensagemErroHttp } from "@/lib/browser-safe";

const API = "/api/vendas";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface VendaItemPayload {
  produtoId: number;
  quantidade: number;
  geloNovo?: boolean;
}

export interface VendaPayload {
  /** Opcional para consumidores legados; a venda rápida interna sempre envia. */
  idempotencyKey?: string;
  itens: VendaItemPayload[];
  formaPagamento: FormaPagamento;
  tipoCartao?: TipoCartao;
  valorRecebido?: number;
  descontoValor?: number;
  descontoPercentual?: number;
  confirmacoes?: ConfirmacaoEstoque[];
}

export type RateioVendaPayload =
  | { destino: "pagamento_imediato"; valorCentavos: number }
  | { destino: "comanda"; valorCentavos: number; comandaId: number }
  | { destino: "comanda"; valorCentavos: number; novoCliente: { nome: string; telefone?: string | null }; referenciaNovoCliente: string };

export interface VendaIntegradaPayload {
  idempotencyKey: string;
  itens: { produtoId: number; apresentacaoId?: number | null; quantidade: number; geloNovo?: boolean; rateios: RateioVendaPayload[] }[];
  descontoCentavos?: number;
  descontoPercentual?: number;
  parcelas: { formaPagamento: FormaPagamento; tipoCartao?: TipoCartao; valorCentavos: number }[];
  valorRecebidoDinheiroCentavos?: number;
  confirmacoes?: ConfirmacaoEstoque[];
  versaoRateio: 2;
  cotacaoFingerprint: string;
}

export interface CotacaoVendaAPI { fingerprint: string; totalBrutoCentavos: number; descontoCentavos: number; totalFinalCentavos: number; itens: { produtoId: number; apresentacaoId: number | null; nomeProduto: string; apresentacaoNome: string | null; quantidade: number; geloNovo: boolean | null; precoUnitarioCentavos: number; subtotalCentavos: number }[] }

export class ErroVendaApi extends Error {
  readonly code?: string; readonly confirmacoes?: ConfirmacaoEstoque[]; readonly idempotencyKey?: string; readonly cotacao?: CotacaoVendaAPI; readonly status: number;
  constructor(payload: { error?: string; code?: string; confirmacoes?: ConfirmacaoEstoque[]; idempotencyKey?: string; cotacao?: CotacaoVendaAPI }, status: number) {
    super(payload.error || "Erro ao registrar venda"); this.code = payload.code; this.confirmacoes = payload.confirmacoes; this.idempotencyKey = payload.idempotencyKey; this.cotacao = payload.cotacao; this.status = status;
  }
}

export interface VendaItemAPI {
  id: number;
  vendaId: number;
  produtoId: number;
  nomeProduto: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
  geloNovo?: boolean | null;
}

export interface VendaAPI {
  id: number;
  /** Subtotal bruto: soma dos itens sem desconto */
  total: number;
  descontoValor: number | null;
  descontoPercentual: number | null;
  /** Total que o cliente paga (total - desconto) */
  totalFinal: number | null;
  formaPagamento: FormaPagamento | "misto" | null;
  valorRecebido: number | null;
  troco: number | null;
  createdAt: string | null;
  itens: VendaItemAPI[];
  consumoId?: number;
  parcelas?: { formaPagamento: FormaPagamento; tipoCartao?: TipoCartao | null; valorCentavos: number }[];
  recebimento?: { totalCentavos: number; valorRecebidoDinheiroCentavos: number | null; trocoCentavos: number | null } | null;
  destinos?: { label: string; tipo: "imediato" | "comanda"; valorCentavos: number; saldoRestanteCentavos: number | null }[];
  historicoId?: string;
  origem?: "legado" | "novo";
  tipo?: "venda" | "recebimento_comanda" | "debito_comanda" | "abertura_caixa" | "fechamento_caixa" | "sangria_caixa";
  statusHistorico?: "confirmado" | "pendente" | "estornado";
  formaPagamentoLabel?: string;
  totalCentavos?: number;
  comandaLabel?: string | null;
  comandaId?: number;
  clienteLabel?: string | null;
  saldoRestanteCentavos?: number | null;
  detalhes?: { label: string; value: string }[];
  podeCancelar?: boolean;
}

export interface CartItem {
  cartKey: string;
  produtoId: number;
  apresentacaoId?: number | null;
  apresentacaoNome?: string | null;
  nome: string;
  geloNovo?: boolean;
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

export function useVendas(filtros?: { limit?: number; dataInicio?: string; dataFim?: string; busca?: string; status?: string; formaPagamento?: string }) {
  return useQuery({
    queryKey: [...vendaKeys.list(), filtros ?? {}],
    queryFn: async (): Promise<VendaAPI[]> => {
      const params = new URLSearchParams({ limit: String(filtros?.limit ?? 100) });
      if (filtros?.dataInicio) params.set("dataInicio", filtros.dataInicio);
      if (filtros?.dataFim) params.set("dataFim", filtros.dataFim);
      if (filtros?.busca) params.set("busca", filtros.busca);
      if (filtros?.status) params.set("status", filtros.status);
      if (filtros?.formaPagamento) params.set("formaPagamento", filtros.formaPagamento);
      const res = await fetch(`${API}?${params}`);
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível carregar as vendas."));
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
    mutationFn: async (payload: VendaPayload | VendaIntegradaPayload): Promise<VendaAPI> => {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new ErroVendaApi({ ...json, error: mensagemErroHttp(json, "Não foi possível registrar a venda.") }, res.status);
      return json.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: vendaKeys.all }),
        qc.invalidateQueries({ queryKey: ["comandas"] }),
        qc.invalidateQueries({ queryKey: ["clientes"] }),
        qc.invalidateQueries({ queryKey: ["caixa", "atual"] }),
        qc.invalidateQueries({ queryKey: ["financeiro", "resumo"] }),
        qc.invalidateQueries({ queryKey: ["estoque", "saldos"] }),
        qc.invalidateQueries({ queryKey: ["estoque", "movimentos"] }),
        qc.invalidateQueries({ queryKey: ["produtos"] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
}

export function useCancelarVenda() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (consumoId: number) => {
      const res = await fetch(`${API}/${consumoId}/cancelar`, { method: "POST" });
      const json = await lerJsonHttp(res);
      if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível cancelar a venda."));
      return json.data;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: vendaKeys.all }), qc.invalidateQueries({ queryKey: ["caixa"] }),
        qc.invalidateQueries({ queryKey: ["comandas"] }), qc.invalidateQueries({ queryKey: ["estoque"] }),
        qc.invalidateQueries({ queryKey: ["financeiro"] }), qc.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
}

export async function cotarVenda(payload: { itens: { produtoId: number; apresentacaoId?: number | null; quantidade: number; geloNovo?: boolean }[]; descontoCentavos?: number; descontoPercentual?: number }): Promise<CotacaoVendaAPI> {
  const res = await fetch("/api/vendas/cotacao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await lerJsonHttp(res);
  if (!res.ok) throw new Error(mensagemErroHttp(json, "Não foi possível calcular a cotação da venda."));
  return json.data;
}
