"use client";

import { useState, useCallback, useRef } from "react";
import { useProdutos } from "@/hooks/use-produtos";
import {
  useFinalizarVenda,
  calcDescontoPreview,
  type CartItem,
  type VendaAPI,
  type DescontoState,
  type VendaPayload,
  type VendaIntegradaPayload,
  ErroVendaApi,
  cotarVenda,
  type CotacaoVendaAPI,
} from "@/hooks/use-vendas";
import {
  usePromocoesAtivas,
  melhorPromocaoPara,
  aplicarPromocao,
} from "@/hooks/use-promocoes";
import type { FormaPagamento } from "@/db/schema";
import { ReceiptModal } from "@/components/pdv/receipt-modal";
import { DiscountModal } from "@/components/pdv/discount-modal";
import { QuantityControl } from "@/components/ui/quantity-control";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useBarcodeScanner } from "@/hooks/use-barcode";
import {
  formatCurrency,
  getCategoriaEmoji,
  cn,
} from "@/lib/utils";
import {
  ShoppingCart, Trash2, Search, Scan,
  CreditCard, Banknote, Smartphone, CheckCircle,
  AlertCircle, RotateCcw, Tag, X, Flame,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import type { ProdutoAPI } from "@/types";
import { prepararTentativaVenda, type TentativaVenda } from "@/lib/sales-request";
import { useCaixaAtual } from "@/hooks/use-caixa";
import { useComandasAbertas } from "@/hooks/use-comandas";
import { alocarPartesNosItens, rotuloPrecoApresentacao } from "@/lib/pdv-checkout";
import { SplitSaleModal, type SplitCheckoutDraft } from "./split-sale-modal";
import { StockConfirmationModal } from "./stock-confirmation-modal";
import type { ConfirmacaoEstoque } from "@/lib/domain/inventory";
import Link from "next/link";

// ─── Constantes ───────────────────────────────────────────────────────────────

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

// ─── Cálculo de subtotal ──────────────────────────────────────────────────────
function calcSubtotal(cart: CartItem[]): number {
  return Math.round(
    cart.reduce((acc, item) => acc + item.precoComPromocao * item.quantidade, 0) * 100
  ) / 100;
}

// ─── Componente ───────────────────────────────────────────────────────────────
export function QuickSale() {
  // ── Estado do carrinho ──
  const [cart, setCart] = useState<CartItem[]>([]);
  const [desconto, setDesconto] = useState<DescontoState | null>(null);
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("dinheiro");
  const [valorRecebidoRaw, setValorRecebidoRaw] = useState<string>("");
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const [receiptVenda, setReceiptVenda] = useState<VendaAPI | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const tentativaRef = useRef<TentativaVenda<VendaPayload> | null>(null);
  const tentativaIntegradaRef = useRef<TentativaVenda<Omit<VendaIntegradaPayload, "idempotencyKey">> | null>(null);
  const [showSplit, setShowSplit] = useState(false);
  const [confirmacoes, setConfirmacoes] = useState<ConfirmacaoEstoque[]>([]);
  const [pedidoPendente, setPedidoPendente] = useState<VendaPayload | VendaIntegradaPayload | null>(null);
  const [cotacao, setCotacao] = useState<CotacaoVendaAPI | null>(null);
  const cotacaoRef = useRef<CotacaoVendaAPI | null>(null);
  const [cotando, setCotando] = useState(false);

  // ── Mobile: tab ativo ──
  // "produtos" = grid de produtos, "carrinho" = sacola + pagamento
  const [mobileTab, setMobileTab] = useState<"produtos" | "carrinho">("produtos");

  // ── Produtos ──
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("todos");
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: produtos = [], isLoading, isError: produtosErro, refetch: refetchProdutos } = useProdutos({
    search: search || undefined,
    categoria: categoria !== "todos" ? categoria : undefined,
  });

  const { data: promocoesAtivas = [] } = usePromocoesAtivas();
  const { data: caixaAtual, isLoading: caixaLoading } = useCaixaAtual();
  const { data: comandas = [] } = useComandasAbertas();
  const finalizarMutation = useFinalizarVenda();
  const caixaAberto = caixaAtual?.sessao.status === "aberto";

  // ── Valores derivados ──────────────────────────────────────────────────────
  const subtotal   = calcSubtotal(cart);
  const totalItens = cart.reduce((a, i) => a + i.quantidade, 0);

  const { valorDesconto, totalFinal } = desconto
    ? calcDescontoPreview(subtotal, desconto)
    : { valorDesconto: 0, totalFinal: subtotal };

  const descontoLabel = desconto
    ? desconto.tipo === "percentual" ? `${desconto.valor}% off` : `R$ ${desconto.valor} off`
    : null;

  const valorRecebido = valorRecebidoRaw.trim() === ""
    ? NaN
    : parseFloat(valorRecebidoRaw.replace(",", "."));

  const troco = formaPagamento === "dinheiro" && !isNaN(valorRecebido) && valorRecebido >= totalFinal
    ? Math.round((valorRecebido - totalFinal) * 100) / 100
    : null;

  const valorInsuficiente = formaPagamento === "dinheiro"
    && !isNaN(valorRecebido) && valorRecebido < totalFinal;

  const podeFinalizar = caixaAberto && cart.length > 0 &&
    (formaPagamento !== "dinheiro" || (!isNaN(valorRecebido) && valorRecebido >= totalFinal));

  // ── Ações do carrinho ──────────────────────────────────────────────────────

  const addToCart = useCallback((produto: ProdutoAPI, apresentacaoId?: number) => {
    const apresentacao = produto.apresentacoes?.find((a) => a.id === apresentacaoId && a.ativo);
    const precoBase = apresentacao?.precoCentavos ? apresentacao.precoCentavos / 100 : produto.preco;
    const cartKey = `${produto.id}:${apresentacao?.id ?? "base"}`;
    const promo = melhorPromocaoPara(produto.id, precoBase, promocoesAtivas);
    const precoComPromocao = promo
      ? aplicarPromocao(precoBase, promo).precoFinal
      : precoBase;

    setCart((prev) => {
      const existing = prev.find((i) => i.cartKey === cartKey);
      if (existing) {
        return prev.map((i) =>
          i.cartKey === cartKey ? { ...i, quantidade: i.quantidade + 1, precoComPromocao } : i
        );
      }
      return [...prev, {
        cartKey,
        produtoId: produto.id,
        apresentacaoId: apresentacao?.id ?? null,
        apresentacaoNome: apresentacao?.nome ?? null,
        nome: produto.nome,
        preco: precoBase,
        quantidade: 1,
        precoComPromocao,
        promocao: promo ? { id: promo.id, nome: promo.nome, tipo: promo.tipo, valor: promo.valor } : null,
      }];
    });

    if (promo) {
      const { valorDesconto: vd } = aplicarPromocao(precoBase, promo);
      toast.success(`🔥 ${promo.nome} — -${formatCurrency(vd)} em ${produto.nome}`,
        { duration: 1800, position: "bottom-center" });
    } else {
      toast.success(`+1 ${produto.nome}`, { duration: 1000, position: "bottom-center" });
    }

    setLastAdded(produto.id);
    setTimeout(() => setLastAdded((p) => (p === produto.id ? null : p)), 600);
  }, [promocoesAtivas]);

  const increaseQty = useCallback((cartKey: string) => {
    setCart((prev) =>
      prev.map((i) => i.cartKey === cartKey ? { ...i, quantidade: i.quantidade + 1 } : i)
    );
  }, []);

  const decreaseQty = useCallback((cartKey: string) => {
    setCart((prev) =>
      prev.map((i) => i.cartKey === cartKey ? { ...i, quantidade: i.quantidade - 1 } : i)
         .filter((i) => i.quantidade > 0)
    );
  }, []);

  const removeFromCart = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((i) => i.cartKey !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    tentativaRef.current = null;
    tentativaIntegradaRef.current = null;
    setCotacao(null);
    cotacaoRef.current = null;
    setCart([]);
    setDesconto(null);
    setValorRecebidoRaw("");
    setFormaPagamento("dinheiro");
  }, []);

  // ── Barcode ────────────────────────────────────────────────────────────────
  useBarcodeScanner({
    enabled: true,
    onScan: async (barcode) => {
      try {
        const res = await fetch(`/api/produtos?barcode=${encodeURIComponent(barcode)}`);
        const json = await res.json();
        if (json.data) {
          addToCart(json.data);
        } else {
          toast.warning(`Código ${barcode} não cadastrado`);
        }
      } catch {
        toast.error("Erro ao buscar código de barras");
      }
    },
  });

  // ── Finalizar ──────────────────────────────────────────────────────────────
  const handleFinalizar = async () => {
    if (!podeFinalizar) return;
    if (cart.some((item) => item.apresentacaoId)) {
      const atual = await obterCotacao();
      if (!atual) return;
      const totalCentavos = atual.totalFinalCentavos;
      await handleSplit({
        partes: [{ id: "imediato", valorCentavos: totalCentavos, destino: { tipo: "imediato", label: "Pagamento imediato" } }],
        parcelas: totalCentavos ? [{ formaPagamento, valorCentavos: totalCentavos }] : [],
        ...(formaPagamento === "dinheiro" && !isNaN(valorRecebido) ? { valorRecebidoDinheiroCentavos: Math.round(valorRecebido * 100) } : {}),
      });
      return;
    }
    try {
      const payload: VendaPayload = {
        itens: cart.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        formaPagamento,
        ...(formaPagamento === "dinheiro" && !isNaN(valorRecebido) ? { valorRecebido } : {}),
        ...(desconto?.tipo === "valor" ? { descontoValor: parseFloat(desconto.valor.replace(",", ".")) } : {}),
        ...(desconto?.tipo === "percentual" ? { descontoPercentual: parseFloat(desconto.valor.replace(",", ".")) } : {}),
      };
      const tentativa = prepararTentativaVenda(payload, tentativaRef.current);
      tentativaRef.current = tentativa;
      const vendaSalva = await finalizarMutation.mutateAsync(tentativa.variaveis);
      tentativaRef.current = null;
      setReceiptVenda(vendaSalva);
      setShowReceipt(true);
      clearCart();
      setMobileTab("produtos");
      toast.success("Venda registrada! 🎉");
    } catch (err) {
      if (err instanceof ErroVendaApi && err.status === 409 && err.confirmacoes?.length) {
        setPedidoPendente(tentativaRef.current!.variaveis);
        setConfirmacoes(err.confirmacoes);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Erro ao finalizar venda");
    }
  };

  const obterCotacao = async () => {
    try {
      setCotando(true);
      const atual = await cotarVenda({ itens: cart.map((item) => ({ produtoId: item.produtoId, apresentacaoId: item.apresentacaoId, quantidade: item.quantidade })), ...(desconto?.tipo === "valor" ? { descontoCentavos: Math.round(parseFloat(desconto.valor.replace(",", ".")) * 100) } : {}), ...(desconto?.tipo === "percentual" ? { descontoPercentual: parseFloat(desconto.valor.replace(",", ".")) } : {}) });
      setCotacao(atual); cotacaoRef.current = atual; return atual;
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erro ao calcular cotação"); return null; }
    finally { setCotando(false); }
  };

  const abrirSplit = async () => {
    const atual = await obterCotacao();
    if (atual) setShowSplit(true);
  };

  const handleSplit = async (draft: SplitCheckoutDraft) => {
    if (!caixaAberto) return;
    const atual = cotacaoRef.current ?? await obterCotacao();
    if (!atual) return;
    const finais = atual.itens.map((item) => item.subtotalCentavos);
    const rateios = alocarPartesNosItens(finais, draft.partes);
    const rascunho: Omit<VendaIntegradaPayload, "idempotencyKey"> = {
      itens: cart.map((item, indice) => ({ produtoId: item.produtoId, apresentacaoId: item.apresentacaoId, quantidade: item.quantidade, rateios: rateios[indice].map((parte) => {
        const destino = draft.partes.find((p) => p.id === parte.parteId)!.destino;
        if (destino.tipo === "imediato") return { destino: "pagamento_imediato" as const, valorCentavos: parte.valorCentavos };
        if (destino.tipo === "comanda") return { destino: "comanda" as const, valorCentavos: parte.valorCentavos, comandaId: destino.comandaId };
        return { destino: "comanda" as const, valorCentavos: parte.valorCentavos, novoCliente: { nome: destino.nome.trim(), telefone: destino.telefone?.trim() || null }, referenciaNovoCliente: destino.referencia };
      }) })),
      ...(desconto?.tipo === "valor" ? { descontoCentavos: Math.round(parseFloat(desconto.valor.replace(",", ".")) * 100) } : {}),
      ...(desconto?.tipo === "percentual" ? { descontoPercentual: parseFloat(desconto.valor.replace(",", ".")) } : {}),
      parcelas: draft.parcelas,
      ...(draft.valorRecebidoDinheiroCentavos !== undefined ? { valorRecebidoDinheiroCentavos: draft.valorRecebidoDinheiroCentavos } : {}),
      versaoRateio: 2,
      cotacaoFingerprint: atual.fingerprint,
    };
    const tentativa = prepararTentativaVenda(rascunho, tentativaIntegradaRef.current);
    tentativaIntegradaRef.current = tentativa;
    try {
      const venda = await finalizarMutation.mutateAsync(tentativa.variaveis);
      tentativaIntegradaRef.current = null;
      setReceiptVenda(venda); setShowReceipt(true); setShowSplit(false); clearCart(); setMobileTab("produtos"); toast.success("Venda dividida registrada!");
    } catch (err) {
      if (err instanceof ErroVendaApi && err.code === "COTACAO_ALTERADA" && err.cotacao) { setCotacao(err.cotacao); cotacaoRef.current = err.cotacao; toast.warning("A cotação mudou. Revise os valores antes de reenviar."); return; }
      if (err instanceof ErroVendaApi && err.status === 409 && err.confirmacoes?.length) { setPedidoPendente(tentativa.variaveis); setConfirmacoes(err.confirmacoes); return; }
      toast.error(err instanceof Error ? err.message : "Erro ao finalizar divisão");
    }
  };

  const confirmarEstoque = async (aceitas: ConfirmacaoEstoque[]) => {
    if (!pedidoPendente || !caixaAberto) return;
    try {
      const venda = await finalizarMutation.mutateAsync({ ...pedidoPendente, confirmacoes: aceitas });
      setConfirmacoes([]); setPedidoPendente(null); tentativaRef.current = null; tentativaIntegradaRef.current = null;
      setReceiptVenda(venda); setShowReceipt(true); setShowSplit(false); clearCart(); setMobileTab("produtos"); toast.success("Venda registrada!");
    } catch (err) {
      if (err instanceof ErroVendaApi && err.code === "COTACAO_ALTERADA" && err.cotacao) {
        setCotacao(err.cotacao); cotacaoRef.current = err.cotacao; setConfirmacoes([]); setPedidoPendente(null);
        toast.warning("A cotação mudou. Revise os valores antes de reenviar."); return;
      }
      if (err instanceof ErroVendaApi && err.status === 409 && err.confirmacoes?.length) { setConfirmacoes(err.confirmacoes); return; }
      toast.error(err instanceof Error ? err.message : "Erro ao confirmar estoque");
    }
  };

  const getPromocaoProduto = useCallback(
    (produto: ProdutoAPI) => melhorPromocaoPara(produto.id, produto.preco, promocoesAtivas),
    [promocoesAtivas]
  );

  // ─── Seção do Grid de Produtos ────────────────────────────────────────────
  const ProdutosPanel = (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Busca + filtros */}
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
        ) : produtosErro ? (
          <div className="flex flex-col items-center justify-center h-40 text-center gap-3"><AlertCircle className="w-8 h-8 text-danger/40" /><p className="text-text-muted text-sm">Erro ao carregar produtos</p><Button variant="outline" size="sm" onClick={() => refetchProdutos()}>Tentar novamente</Button></div>
        ) : produtos.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-center">
            <p className="text-text-muted text-sm">
              {search ? `Sem resultados para "${search}"` : "Nenhum produto cadastrado"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {produtos.map((produto) => {
              const inCart   = cart.find((i) => i.produtoId === produto.id);
              const wasAdded = lastAdded === produto.id;
              const promo    = getPromocaoProduto(produto);
              const precoFinal = promo ? aplicarPromocao(produto.preco, promo).precoFinal : null;

              return (
                <div
                  key={produto.id}
                  className={cn(
                    "relative p-3 rounded-xl border text-left transition-all duration-150 overflow-hidden",
                    "focus:outline-none active:scale-95",
                    wasAdded
                      ? "bg-success/10 border-success/40"
                      : promo
                      ? "bg-orange-500/5 border-orange-500/30 hover:bg-orange-500/10"
                      : inCart
                      ? "bg-gold/8 border-gold/30"
                      : "bg-surface-elevated border-border hover:border-gold/25 hover:bg-surface-hover"
                  )}
                >
                  {wasAdded && (
                    <div className="absolute inset-0 flex items-center justify-center bg-success/10 rounded-xl z-10">
                      <span className="text-success text-2xl font-bold">✓</span>
                    </div>
                  )}
                  <div className={cn("transition-opacity", wasAdded ? "opacity-0" : "opacity-100")}>
                    <div className="flex items-start justify-between gap-1 mb-1.5">
                      <span className="text-lg leading-none">{getCategoriaEmoji(produto.categoria)}</span>
                      <div className="flex items-center gap-1">
                        {promo && (
                          <span className="text-[10px] bg-orange-500/15 border border-orange-500/30 text-orange-400 px-1 py-0.5 rounded-full leading-none flex items-center gap-0.5 font-medium">
                            <Flame className="w-2.5 h-2.5" />Promo
                          </span>
                        )}
                        {inCart && (
                          <span className="text-[10px] bg-gold text-background font-bold px-1.5 py-0.5 rounded-full leading-none">
                            {inCart.quantidade}
                          </span>
                        )}
                      </div>
                    </div>
                    <button className="w-full text-left" onClick={() => addToCart(produto)}><p className="text-text-primary text-xs font-semibold leading-tight line-clamp-2 mb-2 min-h-[2.4em]">
                      {produto.nome}
                    </p>
                    {promo && precoFinal ? (
                      <div>
                        <p className="text-text-muted text-[11px] line-through leading-none mb-0.5">
                          {formatCurrency(produto.preco)}
                        </p>
                        <p className="text-orange-400 font-bold font-mono text-base leading-none">
                          {formatCurrency(precoFinal)}
                        </p>
                      </div>
                    ) : (
                      <p className="text-gold font-bold font-mono text-base leading-none">
                        {formatCurrency(produto.preco)}
                      </p>
                    )}</button>
                    {(produto.apresentacoes ?? []).filter((a) => a.ativo).length > 0 && <div className="flex flex-wrap gap-1 mt-2">{produto.apresentacoes!.filter((a) => a.ativo).map((a) => <button key={a.id} onClick={() => addToCart(produto, a.id)} className="text-[10px] px-1.5 py-1 rounded border border-gold/20 text-gold hover:bg-gold/10">{rotuloPrecoApresentacao(a.nome, a.precoCentavos, produto.preco)}</button>)}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // ─── Seção do Carrinho + Pagamento ────────────────────────────────────────
  const CarrinhoPanel = (
    <div className="flex flex-col h-full overflow-hidden bg-surface">
      {!caixaLoading && !caixaAberto && <div className="px-3 py-2.5 bg-danger/8 border-b border-danger/20 text-xs text-danger">
        Caixa fechado. Você pode montar o carrinho, mas precisa <Link href="/caixa" className="font-semibold underline">abrir o caixa</Link> para registrar a venda.
      </div>}
      {/* Header */}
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
          >
            <RotateCcw className="w-3 h-3" />
            Limpar
          </button>
        )}
      </div>

      {/* Itens */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <ShoppingCart className="w-9 h-9 text-text-muted/25 mb-2" />
              <p className="text-text-muted text-sm">Carrinho vazio</p>
              <p className="text-text-muted text-xs mt-1">
                {/* instrução adaptada por device */}
                <span className="md:hidden">Toque nos produtos para adicionar</span>
                <span className="hidden md:inline">Clique nos produtos ao lado</span>
              </p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.cartKey}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl border",
                  item.promocao ? "bg-orange-500/5 border-orange-500/20" : "bg-surface-elevated border-border"
                )}
              >
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-text-primary text-xs font-medium truncate leading-tight">
                    {item.nome}
                  </p>
                  {item.apresentacaoNome && <p className="text-gold text-[10px]">{item.apresentacaoNome}</p>}
                  {item.promocao && (
                    <p className="text-orange-400 text-[10px] flex items-center gap-0.5 mt-0.5 leading-tight">
                      <Flame className="w-2.5 h-2.5 shrink-0" />
                      {item.promocao.nome}
                    </p>
                  )}
                  {item.promocao && item.precoComPromocao !== item.preco ? (
                    <div className="flex items-center gap-1 mt-0.5">
                      <p className="text-text-muted text-[11px] line-through">{formatCurrency(item.preco)}</p>
                      <p className="text-orange-400 text-[11px] font-medium">{formatCurrency(item.precoComPromocao)}</p>
                    </div>
                  ) : (
                    <p className="text-text-muted text-[11px]">{formatCurrency(item.preco)}</p>
                  )}
                </div>

                {/* Subtotal + controles */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className={cn(
                    "font-bold text-xs font-mono min-w-[52px] text-right",
                    item.promocao ? "text-orange-400" : "text-gold"
                  )}>
                    {formatCurrency(item.precoComPromocao * item.quantidade)}
                  </span>

                  {/* [-] qty [+] — sempre visível */}
                  <QuantityControl
                    quantity={item.quantidade}
                    onIncrease={() => increaseQty(item.cartKey)}
                    onDecrease={() => decreaseQty(item.cartKey)}
                    size="sm"
                  />

                  {/* Remover tudo */}
                  <button
                    onClick={() => removeFromCart(item.cartKey)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-text-muted hover:text-danger hover:bg-danger/8 active:scale-90 transition-all"
                    title="Remover item"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>

      {/* Resumo + Pagamento + Finalizar */}
      <div className="border-t border-border shrink-0 p-3 space-y-3">
        {/* Totais */}
        <div className="space-y-1 px-1">
          {cart.length > 0 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-muted">Subtotal</span>
              <span className="text-text-secondary font-mono">{formatCurrency(subtotal)}</span>
            </div>
          )}
          {desconto && valorDesconto > 0 && (
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-1.5">
                <span className="text-danger">Desconto manual</span>
                <span className="text-danger/60 text-[11px]">({descontoLabel})</span>
              </div>
              <span className="text-danger font-mono">-{formatCurrency(valorDesconto)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-text-secondary text-sm">Total final</span>
            <span
              className={cn("text-2xl font-bold font-mono", cart.length > 0 ? "gold-text" : "text-text-muted")}
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {formatCurrency(totalFinal)}
            </span>
          </div>
        </div>

        {/* Desconto manual */}
        {cart.length > 0 && (
          desconto ? (
            <div className="flex items-center justify-between bg-danger/5 border border-danger/20 rounded-lg px-3 py-2">
              <div className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-danger" />
                <span className="text-danger text-xs font-medium">{descontoLabel}</span>
              </div>
              <div className="flex gap-1">
                <button onClick={() => setShowDiscountModal(true)} className="text-text-muted hover:text-text-primary text-xs px-1.5 py-0.5 rounded">Editar</button>
                <button onClick={() => setDesconto(null)} className="text-danger/60 hover:text-danger"><X className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowDiscountModal(true)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium text-text-muted border-border hover:border-gold/25 hover:text-gold hover:bg-gold/5 transition-all"
            >
              <Tag className="w-3.5 h-3.5" />
              Aplicar desconto manual
            </button>
          )
        )}

        {/* Forma de pagamento */}
        <div>
          <p className="text-text-muted text-xs mb-1.5 uppercase tracking-wide font-medium">Forma de pagamento</p>
          <div className="grid grid-cols-3 gap-1.5">
            {FORMAS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                onClick={() => { setFormaPagamento(value); setValorRecebidoRaw(""); }}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 rounded-lg border text-xs font-medium transition-all",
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

        {/* Troco */}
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
                  className={cn("pl-9 h-11 font-mono text-base", valorInsuficiente && "border-danger/50")}
                  placeholder="0,00"
                  value={valorRecebidoRaw}
                  onChange={(e) => setValorRecebidoRaw(e.target.value)}
                />
              </div>
            </div>
            {valorInsuficiente && (
              <div className="flex items-center gap-1.5 text-danger text-xs bg-danger/8 border border-danger/20 rounded-lg px-2.5 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Faltam <strong>{formatCurrency(totalFinal - valorRecebido)}</strong></span>
              </div>
            )}
            {troco !== null && (
              <div className="flex items-center justify-between bg-success/8 border border-success/20 rounded-lg px-3 py-2.5">
                <span className="text-success text-sm font-medium">Troco</span>
                <span className="text-success text-2xl font-bold font-mono">{formatCurrency(troco)}</span>
              </div>
            )}
          </div>
        )}

        {/* Finalizar */}
        <Button
          variant="outline"
          className="w-full h-10 font-semibold"
          onClick={abrirSplit}
          disabled={!caixaAberto || cart.length === 0 || totalFinal <= 0 || finalizarMutation.isPending || cotando}
        >
          Dividir por clientes
        </Button>
        <Button
          className="w-full h-12 text-base font-bold gap-2"
          onClick={handleFinalizar}
          disabled={!podeFinalizar || finalizarMutation.isPending}
        >
          {finalizarMutation.isPending
            ? <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
            : <CheckCircle className="w-5 h-5" />
          }
          {finalizarMutation.isPending ? "Registrando..." : "Finalizar Venda"}
        </Button>
      </div>
    </div>
  );

  // ─── Layout final: desktop = side-by-side | mobile = tabs ────────────────

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className={cn("shrink-0 px-3 py-1.5 text-[11px] border-b", caixaAberto ? "bg-success/5 border-success/15 text-success" : "bg-danger/5 border-danger/15 text-danger")}>
        {caixaLoading ? "Consultando caixa..." : caixaAberto ? `Caixa aberto · ${caixaAtual?.sessao.dataOperacional}` : "Caixa fechado · vendas bloqueadas"}
      </div>

      {/* ── Tabs mobile (hidden em md+) ── */}
      <div className="md:hidden flex shrink-0 border-b border-border bg-surface">
        <button
          onClick={() => setMobileTab("produtos")}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium",
            "transition-colors border-b-2",
            mobileTab === "produtos"
              ? "text-gold border-gold bg-gold/5"
              : "text-text-muted border-transparent"
          )}
        >
          <Search className="w-4 h-4" />
          Produtos
          {produtos.length > 0 && mobileTab !== "produtos" && (
            <span className="text-[10px] text-text-muted bg-surface-hover px-1.5 py-0.5 rounded-full">
              {produtos.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setMobileTab("carrinho")}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium",
            "transition-colors border-b-2 relative",
            mobileTab === "carrinho"
              ? "text-gold border-gold bg-gold/5"
              : "text-text-muted border-transparent"
          )}
        >
          <ShoppingCart className="w-4 h-4" />
          Carrinho
          {/* Badge de quantidade */}
          {totalItens > 0 && (
            <span className={cn(
              "text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none",
              mobileTab === "carrinho"
                ? "bg-gold/20 text-gold"
                : "bg-gold text-background"
            )}>
              {totalItens > 99 ? "99+" : totalItens}
            </span>
          )}
        </button>
      </div>

      {/* ── Conteúdo ── */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* Desktop: dois painéis lado a lado */}
        {/* Painel de Produtos */}
        <div className={cn(
          "flex-col overflow-hidden border-r border-border",
          // Mobile: exibir apenas quando tab "produtos" está ativa
          // Desktop (md+): sempre visível, flex-1
          mobileTab === "produtos"
            ? "flex flex-1"
            : "hidden md:flex md:flex-1"
        )}>
          {ProdutosPanel}
        </div>

        {/* Painel do Carrinho */}
        <div className={cn(
          "flex-col overflow-hidden bg-surface",
          // Mobile: exibir apenas quando tab "carrinho" está ativa (largura total)
          // Desktop (md+): sempre visível, largura fixa
          mobileTab === "carrinho"
            ? "flex flex-1"
            : "hidden md:flex md:w-[300px] md:shrink-0"
        )}>
          {CarrinhoPanel}
        </div>
      </div>

      {/* Floating CTA mobile: "Ver carrinho" quando há itens e está na aba produtos */}
      {cart.length > 0 && mobileTab === "produtos" && (
        <div className="md:hidden shrink-0 px-3 pb-3 pt-2 border-t border-border bg-surface">
          <button
            onClick={() => setMobileTab("carrinho")}
            className={cn(
              "w-full flex items-center justify-between",
              "bg-gold text-background rounded-xl px-4 h-12",
              "font-bold text-sm active:scale-[0.98] transition-transform shadow-gold-sm"
            )}
          >
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              <span>{totalItens} {totalItens === 1 ? "item" : "itens"}</span>
            </div>
            <span>{formatCurrency(totalFinal)}</span>
          </button>
        </div>
      )}

      {/* Modais */}
      <DiscountModal
        open={showDiscountModal}
        subtotal={subtotal}
        current={desconto}
        onApply={setDesconto}
        onRemove={() => setDesconto(null)}
        onClose={() => setShowDiscountModal(false)}
      />
      <ReceiptModal
        open={showReceipt}
        venda={receiptVenda}
        onClose={() => { setShowReceipt(false); setReceiptVenda(null); }}
      />
      <SplitSaleModal open={showSplit} totalCentavos={cotacao?.totalFinalCentavos ?? Math.round(totalFinal * 100)} comandas={comandas} onClose={() => setShowSplit(false)} onSubmit={handleSplit} pending={finalizarMutation.isPending || cotando || !caixaAberto} />
      <StockConfirmationModal
        open={confirmacoes.length > 0}
        confirmacoes={confirmacoes}
        nomes={Object.fromEntries(cart.map((item) => [item.produtoId, item.nome]))}
        onDismiss={() => { setConfirmacoes([]); setPedidoPendente(null); }}
        onConfirm={confirmarEstoque}
        pending={finalizarMutation.isPending}
        disabled={!caixaAberto}
      />
    </div>
  );
}
