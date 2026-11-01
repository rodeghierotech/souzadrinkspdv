"use client";

import Link from "next/link";
import { AlertCircle, Banknote, CheckCircle, CreditCard, Flame, RotateCcw, ShoppingCart, Smartphone, Tag, Trash2, X } from "lucide-react";
import type { FormaPagamento, TipoCartao } from "@/db/schema.postgres";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QuantityControl } from "@/components/ui/quantity-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { CartItem, DescontoState } from "@/hooks/use-vendas";
import { cn, formatCurrency } from "@/lib/utils";

const FORMAS: { value: FormaPagamento; label: string; icon: React.ElementType }[] = [
  { value: "dinheiro", label: "Dinheiro", icon: Banknote },
  { value: "cartao", label: "Cartão", icon: CreditCard },
  { value: "pix", label: "Pix", icon: Smartphone },
];

type QuickSaleCartProps = {
  cart: CartItem[];
  totalItens: number;
  subtotal: number;
  desconto: DescontoState | null;
  descontoLabel: string | null;
  valorDesconto: number;
  totalFinal: number;
  formaPagamento: FormaPagamento;
  tipoCartao: TipoCartao | null;
  valorRecebidoRaw: string;
  valorInsuficiente: boolean;
  troco: number | null;
  caixaAberto: boolean;
  caixaLoading: boolean;
  cotando: boolean;
  finalizando: boolean;
  onIncrease: (cartKey: string) => void;
  onDecrease: (cartKey: string) => void;
  onRemove: (cartKey: string) => void;
  onClear: () => void;
  onOpenDiscount: () => void;
  onRemoveDiscount: () => void;
  onFormaPagamento: (forma: FormaPagamento) => void;
  onTipoCartao: (tipo: TipoCartao) => void;
  onValorRecebido: (valor: string) => void;
  onAbrirSplit: () => void;
  onFinalizar: () => void;
};

export function QuickSaleCart({ cart, totalItens, subtotal, desconto, descontoLabel, valorDesconto, totalFinal, formaPagamento, tipoCartao, valorRecebidoRaw, valorInsuficiente, troco, caixaAberto, caixaLoading, cotando, finalizando, onIncrease, onDecrease, onRemove, onClear, onOpenDiscount, onRemoveDiscount, onFormaPagamento, onTipoCartao, onValorRecebido, onAbrirSplit, onFinalizar }: QuickSaleCartProps) {
  return (
    <section className="flex min-h-full flex-col bg-surface-elevated lg:h-full lg:min-h-0 lg:grid lg:grid-cols-[minmax(0,1fr)_clamp(360px,30vw,420px)] lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden" aria-label="Checkout da venda rápida">
      {!caixaLoading && !caixaAberto && <div className="border-b border-danger/20 bg-danger/5 px-3 py-2.5 text-xs text-danger lg:col-span-2">Caixa fechado. Você pode montar o carrinho, mas precisa <Link href="/caixa" className="font-semibold underline">abrir o caixa</Link> para registrar a venda.</div>}

      <div className="flex min-h-0 flex-1 flex-col lg:row-start-2 lg:border-r lg:border-border">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2"><ShoppingCart className="size-4 text-gold" aria-hidden="true" /><h2 className="text-sm font-semibold text-text-primary">Itens da venda</h2>{totalItens > 0 && <span className="rounded-full bg-gold px-1.5 py-0.5 text-[11px] font-bold leading-none text-background" aria-label={`${totalItens} itens`}>{totalItens}</span>}</div>
          {cart.length > 0 && <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="sm" className="h-7 px-1.5 text-text-muted hover:text-danger"><RotateCcw className="size-3" aria-hidden="true" />Limpar</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Limpar carrinho?</AlertDialogTitle><AlertDialogDescription>Todos os itens, descontos e dados de pagamento desta venda serão removidos.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-danger text-white hover:bg-danger/90" onClick={onClear}>Limpar carrinho</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}
        </div>

        <ScrollArea className="min-h-56 flex-1 lg:min-h-0">
          <div className="divide-y divide-border/70 px-3">
            {cart.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center px-6 text-center"><ShoppingCart className="mb-3 size-9 text-text-muted/30" aria-hidden="true" /><p className="text-sm text-text-secondary">Nenhum produto adicionado.</p><p className="mt-1 text-xs text-text-muted">Busque ou escaneie um produto para iniciar a venda.</p></div> : cart.map((item) => <article key={item.cartKey} className="py-2.5 first:pt-3 last:pb-3">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-medium text-text-primary">{item.nome}</h3><p className="mt-0.5 text-xs text-text-muted">{item.apresentacaoNome ?? "Preço padrão"} · {formatCurrency(item.preco)}{item.geloNovo !== undefined ? ` · ${item.geloNovo ? "Gelo novo" : "Sem gelo"}` : ""}</p>{item.promocao && <p className="mt-1 flex items-center gap-1 text-xs text-orange-400"><Flame className="size-3" aria-hidden="true" />{item.promocao.nome}</p>}{!item.promocao && item.geloNovo === false && <p className="mt-1 text-xs text-success">R$ 2,00 de desconto</p>}</div><p className={cn("shrink-0 font-mono text-sm font-bold", item.promocao ? "text-orange-400" : "text-gold")}>{formatCurrency(item.precoComPromocao * item.quantidade)}</p></div>
              <div className="mt-3 flex items-center justify-between gap-2"><QuantityControl quantity={item.quantidade} onIncrease={() => onIncrease(item.cartKey)} onDecrease={() => onDecrease(item.cartKey)} size="sm" /><Button type="button" variant="ghost" size="icon-sm" onClick={() => onRemove(item.cartKey)} aria-label={`Remover ${item.nome}`} className="text-text-muted hover:text-danger"><Trash2 className="size-3.5" /></Button></div>
            </article>)}
          </div>
        </ScrollArea>
      </div>

      <aside className="flex min-h-0 flex-col border-t border-border bg-surface-elevated lg:row-start-2 lg:border-t-0">
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <div className="space-y-1.5 border-b border-border/70 pb-3">
          {cart.length > 0 && <div className="flex justify-between text-sm"><span className="text-text-muted">Subtotal</span><span className="font-mono text-text-secondary">{formatCurrency(subtotal)}</span></div>}
          {desconto && valorDesconto > 0 && <div className="flex justify-between text-sm"><span className="text-danger">Desconto {descontoLabel ? `(${descontoLabel})` : ""}</span><span className="font-mono text-danger">-{formatCurrency(valorDesconto)}</span></div>}
          <div className="flex items-end justify-between gap-3 pt-1"><span className="text-sm font-medium text-text-secondary">Total a pagar</span><span className={cn("font-mono text-3xl font-bold leading-none", cart.length ? "text-gold" : "text-text-muted")}>{formatCurrency(totalFinal)}</span></div>
        </div>

        {cart.length > 0 && (desconto ? <div className="flex items-center justify-between rounded-lg border border-danger/20 bg-danger/5 px-2.5 py-2"><span className="flex items-center gap-1.5 text-xs font-medium text-danger"><Tag className="size-3.5" aria-hidden="true" />{descontoLabel}</span><span className="flex gap-1"><Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-xs" onClick={onOpenDiscount}>Editar</Button><Button type="button" variant="ghost" size="icon-sm" className="size-6 text-danger" aria-label="Remover desconto" onClick={onRemoveDiscount}><X className="size-3.5" /></Button></span></div> : <Button type="button" variant="outline" size="sm" className="w-full text-text-muted hover:text-gold" onClick={onOpenDiscount}><Tag className="size-3.5" aria-hidden="true" />Aplicar desconto manual</Button>)}

        <div><p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-text-muted">Forma de pagamento</p><div className="grid grid-cols-3 gap-1.5">{FORMAS.map(({ value, label, icon: Icon }) => <Button key={value} type="button" variant={formaPagamento === value ? "default" : "outline"} onClick={() => onFormaPagamento(value)} className={cn("h-14 flex-col gap-1 px-1 text-xs", formaPagamento !== value && "text-text-muted")} aria-pressed={formaPagamento === value}><Icon className="size-4" aria-hidden="true" />{label}</Button>)}</div></div>

        {formaPagamento === "cartao" && <div className="space-y-1.5"><p className="text-xs font-medium uppercase tracking-wide text-text-muted">Modalidade do cartão</p><div className="grid grid-cols-2 gap-2">{(["debito", "credito"] as const).map((tipo) => <Button key={tipo} type="button" variant={tipoCartao === tipo ? "default" : "outline"} size="sm" className={cn("h-9", tipoCartao !== tipo && "text-text-secondary")} onClick={() => onTipoCartao(tipo)} aria-pressed={tipoCartao === tipo}>{tipo === "debito" ? "Débito" : "Crédito"}</Button>)}</div>{!tipoCartao && <p className="text-xs text-danger">Escolha débito ou crédito para continuar.</p>}</div>}

        {formaPagamento === "dinheiro" && <div className="space-y-2"><label className="block text-xs font-medium uppercase tracking-wide text-text-muted" htmlFor="valor-recebido">Valor recebido (R$)</label><div className="relative w-full sm:max-w-xs"><Banknote className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" /><Input id="valor-recebido" type="number" inputMode="decimal" min={0} step="0.01" className={cn("h-14 pl-10 font-mono text-xl", valorInsuficiente && "border-danger/50")} placeholder="0,00" value={valorRecebidoRaw} onChange={(event) => onValorRecebido(event.target.value)} /></div>{valorInsuficiente && <div className="flex items-center gap-1.5 rounded-lg border border-danger/20 bg-danger/5 px-2.5 py-2 text-xs text-danger"><AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />Faltam <strong>{formatCurrency(totalFinal - Number(valorRecebidoRaw.replace(",", ".")))}</strong></div>}{troco !== null && <div className="flex items-center justify-between rounded-lg border border-success/20 bg-success/5 px-3 py-2.5"><span className="text-sm font-medium text-success">Troco</span><span className="font-mono text-3xl font-bold text-success">{formatCurrency(troco)}</span></div>}</div>}

        </div>
        <div className="grid shrink-0 gap-2 border-t border-border p-3"><Button variant="outline" className="h-10" onClick={onAbrirSplit} disabled={!caixaAberto || cart.length === 0 || totalFinal <= 0 || finalizando || cotando}>Dividir por clientes</Button><Button className="h-12 text-base font-bold" onClick={onFinalizar} disabled={!caixaAberto || cart.length === 0 || finalizando || (formaPagamento === "cartao" && !tipoCartao) || (formaPagamento === "dinheiro" && (valorRecebidoRaw.trim() === "" || valorInsuficiente))}>{finalizando ? <span className="size-4 animate-spin rounded-full border-2 border-background/30 border-t-background" /> : <CheckCircle className="size-5" aria-hidden="true" />}{finalizando ? "Registrando..." : "Finalizar venda"}</Button></div>
      </aside>
    </section>
  );
}
