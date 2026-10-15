import { Button } from "@/components/ui/button";
import { aplicarPromocao } from "@/hooks/use-promocoes";
import type { PromocaoAtiva } from "@/lib/services/promotion-service";
import { cn, formatCurrency } from "@/lib/utils";
import { Check, Flame } from "lucide-react";
import type { ProdutoAPI } from "@/types";
import { rotuloPrecoApresentacao } from "@/lib/pdv-checkout";

type QuickSaleProductCardProps = {
  produto: ProdutoAPI;
  promocao: PromocaoAtiva | null;
  quantidadeNoCarrinho: number;
  recentlyAdded: boolean;
  onAdd: (apresentacaoId?: number) => void;
};

export function QuickSaleProductCard({ produto, promocao, quantidadeNoCarrinho, recentlyAdded, onAdd }: QuickSaleProductCardProps) {
  const precoFinal = promocao ? aplicarPromocao(produto.preco, promocao).precoFinal : null;
  const apresentacoes = (produto.apresentacoes ?? []).filter((apresentacao) => apresentacao.ativo);

  return (
    <article className={cn("relative min-h-[104px] overflow-hidden rounded-lg border bg-surface-elevated p-3 transition-colors duration-150", recentlyAdded ? "border-success/50 bg-success/5" : quantidadeNoCarrinho > 0 ? "border-gold/35" : "border-border hover:border-gold/30 hover:bg-surface-hover")}>
      <Button
        type="button"
        variant="ghost"
        className="absolute inset-0 z-0 h-full w-full rounded-none p-0 hover:bg-transparent focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-inset"
        onClick={() => onAdd()}
        aria-label={`Adicionar ${produto.nome}`}
      />
      {recentlyAdded && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-success/10" aria-live="polite"><Check className="size-7 text-success" aria-label={`${produto.nome} adicionado`} /></div>}
      <div className={cn("pointer-events-none relative z-[1] flex h-full flex-col", recentlyAdded && "opacity-0")}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1">
            {promocao && <span className="inline-flex items-center gap-0.5 rounded border border-orange-500/30 bg-orange-500/10 px-1.5 py-0.5 text-[11px] font-medium text-orange-400"><Flame className="size-3" aria-hidden="true" />Promo</span>}
            {quantidadeNoCarrinho > 0 && <span className="min-w-5 rounded-full bg-gold px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-background" aria-label={`${quantidadeNoCarrinho} no carrinho`}>{quantidadeNoCarrinho}</span>}
          </div>
        </div>

        <span className="line-clamp-2 text-sm font-semibold leading-tight text-text-primary">{produto.nome}</span>
        <div className="pt-1.5">
          {precoFinal ? <><p className="text-xs text-text-muted line-through">{formatCurrency(produto.preco)}</p><p className="font-mono text-lg font-bold leading-tight text-gold">{formatCurrency(precoFinal)}</p></> : <p className="font-mono text-lg font-bold leading-tight text-gold">{formatCurrency(produto.preco)}</p>}
        </div>

        {apresentacoes.length > 0 && <div className="pointer-events-auto mt-2 flex flex-wrap gap-1.5" aria-label={`Apresentações de ${produto.nome}`}>{apresentacoes.map((apresentacao) => <Button key={apresentacao.id} variant="outline" size="sm" onClick={() => onAdd(apresentacao.id)} className="h-8 max-w-full px-2 text-xs text-text-secondary hover:border-gold hover:bg-gold hover:text-background"><span className="truncate">{rotuloPrecoApresentacao(apresentacao.nome, apresentacao.precoCentavos, produto.preco)}</span></Button>)}</div>}
      </div>
    </article>
  );
}
