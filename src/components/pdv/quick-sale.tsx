"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useProdutos } from "@/hooks/use-produtos";
import { useFinalizarVenda } from "@/hooks/use-vendas";
import type { CartItem, VendaAPI } from "@/hooks/use-vendas";
import type { FormaPagamento } from "@/db/schema";
import { ReceiptModal } from "@/components/pdv/receipt-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useBarcodeScanner } from "@/hooks/use-barcode";
import {
  formatCurrency,
  getCategoriaEmoji,
  getCategoriaColor,
  cn,
} from "@/lib/utils";
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Search,
  Scan,
  CreditCard,
  Banknote,
  Smartphone,
  CheckCircle,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import type { ProdutoAPI } from "@/types";

// ─── Categorias para filtro ───────────────────────────────────────────────────
const CATEGORIAS = [
  { value: "todos", label: "Todos" },
  { value: "cerveja", label: "🍺 Cerveja" },
  { value: "copao", label: "🍹 Copão" },
  { value: "combo", label: "🎯 Combo" },
  { value: "bebida", label: "🥤 Bebida" },
  { value: "outro", label: "📦 Outro" },
];

const FORMAS: { value: FormaPagamento; label: string; icon: React.ElementType }[] = [
  { value: "dinheiro", label: "Dinheiro", icon: Banknote },
  { value: "cartao", label: "Cartão", icon: CreditCard },
  { value: "pix", label: "Pix", icon: Smartphone },
];

// ─── Helpers de cálculo ───────────────────────────────────────────────────────

function calcTotal(cart: CartItem[]): number {
  // Somar subtotais inteiros (preco * qty) e arredondar para 2 casas
  return Math.round(
    cart.reduce((acc, item) => acc + item.preco * item.quantidade, 0) * 100
  ) / 100;
}

function calcTroco(valorRecebido: number, total: number): number {
  // Arredondar para evitar floating-point (ex: 10 - 9.8 = 0.19999...)
  return Math.round((valorRecebido - total) * 100) / 100;
}

// ─── Componente principal ─────────────────────────────────────────────────────
export function QuickSale() {
  // ── Cart state ──
  const [cart, setCart] = useState<CartItem[]>([]);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("dinheiro");
  const [valorRecebidoRaw, setValorRecebidoRaw] = useState<string>("");
  const [receiptVenda, setReceiptVenda] = useState<VendaAPI | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastAdded, setLastAdded] = useState<number | null>(null);

  // ── Products ──
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("todos");

  const { data: produtos = [], isLoading } = useProdutos({
    search: search || undefined,
    categoria: categoria !== "todos" ? categoria : undefined,
  });

  const finalizarMutation = useFinalizarVenda();
  const searchRef = useRef<HTMLInputElement>(null);

  // ── Derived values ──
  const total = calcTotal(cart);
  const totalItens = cart.reduce((a, i) => a + i.quantidade, 0);

  // Valor recebido como número (NaN se vazio/inválido)
  const valorRecebido =
    valorRecebidoRaw.trim() === ""
      ? NaN
      : parseFloat(valorRecebidoRaw.replace(",", "."));

  // Troco — calculado em tempo real, preciso
  const troco =
    formaPagamento === "dinheiro" && !isNaN(valorRecebido) && valorRecebido >= total
      ? calcTroco(valorRecebido, total)
      : null;

  // Validações
  const valorInsuficiente =
    formaPagamento === "dinheiro" &&
    !isNaN(valorRecebido) &&
    valorRecebido < total;

  const podeFinalizarDinheiro =
    formaPagamento === "dinheiro"
      ? !isNaN(valorRecebido) && valorRecebido >= total
      : true;

  const podeFinalizar = cart.length > 0 && podeFinalizarDinheiro;

  // ── Cart actions ──
  const addToCart = useCallback((produto: ProdutoAPI) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.produtoId === produto.id);
      if (existing) {
        return prev.map((i) =>
          i.produtoId === produto.id
            ? { ...i, quantidade: i.quantidade + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          produtoId: produto.id,
          nome: produto.nome,
          preco: produto.preco,
          quantidade: 1,
        },
      ];
    });

    // Flash feedback no produto
    setLastAdded(produto.id);
    setTimeout(() => setLastAdded((p) => (p === produto.id ? null : p)), 600);
  }, []);

  const decreaseQty = useCallback((produtoId: number) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.produtoId === produtoId ? { ...i, quantidade: i.quantidade - 1 } : i
        )
        .filter((i) => i.quantidade > 0)
    );
  }, []);

  const removeFromCart = useCallback((produtoId: number) => {
    setCart((prev) => prev.filter((i) => i.produtoId !== produtoId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setValorRecebidoRaw("");
    setFormaPagamento("dinheiro");
  }, []);

  // ── Barcode scanner ──
  useBarcodeScanner({
    enabled: true,
    onScan: async (barcode) => {
      try {
        const res = await fetch(`/api/produtos?barcode=${encodeURIComponent(barcode)}`);
        const json = await res.json();
        if (json.data) {
          addToCart(json.data);
          toast.success(`+1 ${json.data.nome}`, { duration: 1200, position: "bottom-center" });
        } else {
          toast.warning(`Código ${barcode} não cadastrado`);
        }
      } catch {
        toast.error("Erro ao buscar código de barras");
      }
    },
  });

  // ── Finalizar venda ──
  const handleFinalizar = async () => {
    if (!podeFinalizar) return;

    try {
      const payload = {
        itens: cart.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        formaPagamento,
        ...(formaPagamento === "dinheiro" && !isNaN(valorRecebido)
          ? { valorRecebido }
          : {}),
      };

      const vendaSalva = await finalizarMutation.mutateAsync(payload);
      setReceiptVenda(vendaSalva);
      setShowReceipt(true);
      clearCart();
      toast.success("Venda registrada! 🎉");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao finalizar venda");
    }
  };

  // ─── Layout: 3 colunas ───────────────────────────────────────────────────
  return (
    <div className="h-full flex overflow-hidden">

      {/* ═══ COL 1 — Produtos ═══════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col overflow-hidden border-r border-border">
        {/* Search + filtros */}
        <div className="p-3 border-b border-border space-y-2 shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
            <Input
              ref={searchRef}
              className="pl-9 pr-9 h-10"
              placeholder="Buscar ou escanear código..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Scan className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {CATEGORIAS.map((cat) => (
              <button
                key={cat.value}
                onClick={() => setCategoria(cat.value)}
                className={cn(
                  "text-xs px-3 py-1.5 rounded-full border whitespace-nowrap transition-all shrink-0 font-medium",
                  categoria === cat.value
                    ? "bg-gold/15 border-gold/40 text-gold"
                    : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grid de produtos */}
        <div className="flex-1 overflow-y-auto p-3">
          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="h-[90px] rounded-xl bg-surface-elevated border border-border shimmer-bg" />
              ))}
            </div>
          ) : produtos.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-center">
              <p className="text-text-muted text-sm">
                {search ? `Sem resultados para "${search}"` : "Nenhum produto cadastrado"}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {produtos.map((produto) => {
                const inCart = cart.find((i) => i.produtoId === produto.id);
                const wasAdded = lastAdded === produto.id;

                return (
                  <button
                    key={produto.id}
                    onClick={() => addToCart(produto)}
                    className={cn(
                      "relative p-3 rounded-xl border text-left transition-all duration-150 overflow-hidden",
                      "focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/40 active:scale-95",
                      wasAdded
                        ? "bg-success/10 border-success/40"
                        : inCart
                        ? "bg-gold/8 border-gold/30"
                        : "bg-surface-elevated border-border hover:border-gold/25 hover:bg-surface-hover cursor-pointer"
                    )}
                  >
                    {/* Flash de adição */}
                    {wasAdded && (
                      <div className="absolute inset-0 flex items-center justify-center bg-success/10 rounded-xl z-10">
                        <span className="text-success text-2xl font-bold">✓</span>
                      </div>
                    )}

                    <div className={cn("transition-opacity", wasAdded ? "opacity-0" : "opacity-100")}>
                      <div className="flex items-start justify-between gap-1 mb-1.5">
                        <span className="text-lg leading-none">{getCategoriaEmoji(produto.categoria)}</span>
                        {inCart && (
                          <span className="text-[10px] bg-gold text-background font-bold px-1.5 py-0.5 rounded-full leading-none">
                            {inCart.quantidade}
                          </span>
                        )}
                      </div>
                      <p className="text-text-primary text-xs font-semibold leading-tight line-clamp-2 mb-2 min-h-[2.4em]">
                        {produto.nome}
                      </p>
                      <p className="text-gold font-bold font-mono text-base leading-none">
                        {formatCurrency(produto.preco)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ═══ COL 2 — Carrinho + Pagamento ════════════════════════════════════ */}
      <div className="w-[300px] shrink-0 flex flex-col overflow-hidden bg-surface">

        {/* Cabeçalho carrinho */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-gold" />
            <span className="text-text-primary font-semibold text-sm">Carrinho</span>
            {totalItens > 0 && (
              <span className="text-[11px] bg-gold text-background font-bold px-1.5 py-0.5 rounded-full leading-none">
                {totalItens}
              </span>
            )}
          </div>
          {cart.length > 0 && (
            <button
              onClick={clearCart}
              className="text-text-muted hover:text-danger text-xs flex items-center gap-1 transition-colors"
              title="Limpar carrinho"
            >
              <RotateCcw className="w-3 h-3" />
              Limpar
            </button>
          )}
        </div>

        {/* Lista de itens */}
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-1.5">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <ShoppingCart className="w-9 h-9 text-text-muted/25 mb-2" />
                <p className="text-text-muted text-sm">Carrinho vazio</p>
                <p className="text-text-muted text-xs mt-1">Clique nos produtos ao lado</p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.produtoId}
                  className="flex items-center gap-2 px-3 py-2.5 bg-surface-elevated border border-border rounded-xl group"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-text-primary text-xs font-medium truncate leading-tight">
                      {item.nome}
                    </p>
                    <p className="text-text-muted text-[11px]">
                      {formatCurrency(item.preco)} × {item.quantidade}
                    </p>
                  </div>
                  <span className="text-gold font-bold text-xs font-mono shrink-0 min-w-[52px] text-right">
                    {formatCurrency(item.preco * item.quantidade)}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="w-6 h-6"
                      onClick={() => decreaseQty(item.produtoId)}
                      title="Diminuir"
                    >
                      <Minus className="w-3 h-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="w-6 h-6 text-danger hover:text-danger hover:bg-danger/10"
                      onClick={() => removeFromCart(item.produtoId)}
                      title="Remover"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>

        {/* ─── Pagamento + Finalizar ─── */}
        <div className="border-t border-border shrink-0 p-3 space-y-3">
          {/* Total */}
          <div className="flex items-center justify-between px-1">
            <span className="text-text-secondary text-sm">Total</span>
            <span
              className={cn(
                "text-2xl font-bold font-mono",
                cart.length > 0 ? "gold-text" : "text-text-muted"
              )}
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {formatCurrency(total)}
            </span>
          </div>

          {/* Forma de pagamento */}
          <div>
            <p className="text-text-muted text-xs mb-1.5 uppercase tracking-wide font-medium">
              Forma de pagamento
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {FORMAS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  onClick={() => {
                    setFormaPagamento(value);
                    setValorRecebidoRaw("");
                  }}
                  className={cn(
                    "flex flex-col items-center gap-1 py-2 rounded-lg border text-xs font-medium transition-all duration-150",
                    formaPagamento === value
                      ? "bg-gold/10 border-gold/40 text-gold"
                      : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Troco (apenas dinheiro) */}
          {formaPagamento === "dinheiro" && (
            <div className="space-y-2">
              <div>
                <label className="text-text-muted text-xs uppercase tracking-wide font-medium mb-1.5 block">
                  Valor recebido (R$)
                </label>
                <div className="relative">
                  <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    className={cn(
                      "pl-9 h-10 font-mono text-base",
                      valorInsuficiente && "border-danger/50 focus-visible:border-danger/70 focus-visible:ring-danger/20"
                    )}
                    placeholder="0,00"
                    value={valorRecebidoRaw}
                    onChange={(e) => setValorRecebidoRaw(e.target.value)}
                  />
                </div>
              </div>

              {/* Erro: valor insuficiente */}
              {valorInsuficiente && (
                <div className="flex items-center gap-1.5 text-danger text-xs bg-danger/8 border border-danger/20 rounded-lg px-2.5 py-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Faltam{" "}
                    <strong>{formatCurrency(total - valorRecebido)}</strong>
                  </span>
                </div>
              )}

              {/* Troco calculado em tempo real */}
              {troco !== null && (
                <div className="flex items-center justify-between bg-success/8 border border-success/20 rounded-lg px-3 py-2">
                  <span className="text-success text-sm font-medium">Troco</span>
                  <span className="text-success text-xl font-bold font-mono">
                    {formatCurrency(troco)}
                  </span>
                </div>
              )}

              {/* Aguardando valor */}
              {!isNaN(valorRecebido) === false && cart.length > 0 && (
                <p className="text-text-muted text-xs text-center">
                  Informe o valor recebido
                </p>
              )}
            </div>
          )}

          {/* Botão finalizar */}
          <Button
            className="w-full h-12 text-base font-bold gap-2"
            onClick={handleFinalizar}
            disabled={!podeFinalizar || finalizarMutation.isPending}
          >
            {finalizarMutation.isPending ? (
              <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
            ) : (
              <CheckCircle className="w-5 h-5" />
            )}
            {finalizarMutation.isPending ? "Registrando..." : "Finalizar Venda"}
          </Button>
        </div>
      </div>

      {/* Comprovante */}
      <ReceiptModal
        open={showReceipt}
        venda={receiptVenda}
        onClose={() => {
          setShowReceipt(false);
          setReceiptVenda(null);
        }}
      />
    </div>
  );
}
