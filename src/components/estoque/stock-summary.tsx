import type { SaldoProduto } from "@/hooks/use-estoque";

export function StockSummary({ produtos }: { produtos: SaldoProduto[] }) {
  const unidades = produtos.reduce((total, p) => total + p.unidadesFechadas, 0);
  const volume = produtos.reduce((total, p) => total + p.volumeAbertoMl, 0);
  return <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
    {[{ label: "Produtos controlados", valor: produtos.length }, { label: "Unidades fechadas", valor: unidades }, { label: "Volume aberto", valor: `${volume.toLocaleString("pt-BR")} ml` }].map((card) => <div key={card.label} className="rounded-xl border border-border bg-surface-elevated p-4"><p className="text-xs text-text-muted">{card.label}</p><p className="mt-1 text-xl font-semibold text-gold">{card.valor}</p></div>)}
  </div>;
}
