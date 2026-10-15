import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QuickSaleReview({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  return <section className="flex min-h-0 flex-1 flex-col overflow-hidden"><header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-4 py-3"><Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="size-4" />Produtos</Button><div><h2 className="text-lg font-semibold text-text-primary">Revisar venda</h2><p className="text-xs text-text-muted">Confira os itens e escolha a forma de pagamento</p></div></header><div className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">{children}</div></section>;
}
