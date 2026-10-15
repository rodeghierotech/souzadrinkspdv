import { ArrowRight, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

export function QuickSaleReviewBar({ totalItens, total, onReview }: { totalItens: number; total: number; onReview: () => void }) {
  return <footer className="shrink-0 border-t border-border bg-surface px-3 py-3 sm:px-4"><div className="mx-auto flex max-w-5xl items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs text-text-muted">{totalItens} {totalItens === 1 ? "item" : "itens"} no carrinho</p><p className="font-mono text-xl font-bold text-gold">{formatCurrency(total)}</p></div><Button className="h-11 shrink-0 px-4 text-sm" disabled={totalItens === 0} onClick={onReview}>Revisar venda <ArrowRight className="size-4" /></Button></div></footer>;
}
