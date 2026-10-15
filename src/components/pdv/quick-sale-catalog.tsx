"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, Scan, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ProdutoAPI } from "@/types";
import type { PromocaoAtiva } from "@/lib/services/promotion-service";
import { cn } from "@/lib/utils";
import { QuickSaleProductCard } from "./quick-sale-product-card";
import { CategoriaIcon } from "@/components/shared/category-icon";

export type QuickSaleCategory = { value: string; label: string };

type QuickSaleCatalogProps = {
  busca: string;
  categoria: string;
  categorias: readonly QuickSaleCategory[];
  produtos: ProdutoAPI[];
  loading: boolean;
  error: boolean;
  recentlyAddedId: number | null;
  quantidadesNoCarrinho: Record<number, number>;
  onBuscaChange: (value: string) => void;
  onCategoriaChange: (categoria: string) => void;
  onConfirmarBusca: () => void;
  onAdd: (produto: ProdutoAPI, apresentacaoId?: number) => void;
  onRetry: () => void;
  getPromocao: (produto: ProdutoAPI) => PromocaoAtiva | null;
};

export function QuickSaleCatalog({ busca, categoria, categorias, produtos, loading, error, recentlyAddedId, quantidadesNoCarrinho, onBuscaChange, onCategoriaChange, onConfirmarBusca, onAdd, onRetry, getPromocao }: QuickSaleCatalogProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { searchRef.current?.focus(); }, []);

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Catálogo de produtos">
      <div className="shrink-0 border-b border-border bg-background px-3 py-3 sm:px-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <Input ref={searchRef} className="h-11 pl-9 pr-16 text-sm" placeholder="Buscar produto ou escanear código..." value={busca} onChange={(event) => onBuscaChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onBuscaChange(""); } if (event.key === "Enter") { event.preventDefault(); onConfirmarBusca(); } }} aria-label="Buscar produto ou escanear código" />
          {busca ? <Button type="button" variant="ghost" size="icon-sm" className="absolute right-7 top-1/2 -translate-y-1/2" onClick={() => { onBuscaChange(""); searchRef.current?.focus(); }} aria-label="Limpar busca"><X className="size-4" /></Button> : null}
          <Scan className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-label="Leitura de código de barras compatível" />
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar" aria-label="Filtros de categoria">
          {categorias.map((item) => <Button key={item.value} type="button" variant={categoria === item.value ? "default" : "outline"} size="sm" onClick={() => onCategoriaChange(item.value)} className={cn("h-8 shrink-0 rounded-full px-3", categoria === item.value ? "shadow-none" : "text-text-muted")} aria-pressed={categoria === item.value}>{item.value !== "todos" && <CategoriaIcon categoria={item.value} className="size-3.5" aria-hidden="true" />}{item.label}</Button>)}
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="p-3 sm:p-4">
          {loading ? <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2.5">{Array.from({ length: 12 }).map((_, index) => <div key={index} className="h-28 animate-pulse rounded-lg border border-border bg-surface-elevated" />)}</div> : error ? <div className="flex min-h-52 flex-col items-center justify-center gap-3 text-center"><AlertCircle className="size-8 text-danger/60" /><p className="text-sm text-text-muted">Não foi possível carregar os produtos.</p><Button variant="outline" size="sm" onClick={onRetry}>Tentar novamente</Button></div> : produtos.length === 0 ? <div className="flex min-h-52 flex-col items-center justify-center gap-2 text-center"><Search className="size-7 text-text-muted/50" /><p className="text-sm text-text-secondary">{busca ? `Nenhum resultado para “${busca}”.` : "Nenhum produto cadastrado."}</p><p className="text-xs text-text-muted">Ajuste a busca ou escolha outra categoria.</p></div> : <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2.5">{produtos.map((produto) => <QuickSaleProductCard key={produto.id} produto={produto} promocao={getPromocao(produto)} quantidadeNoCarrinho={quantidadesNoCarrinho[produto.id] ?? 0} recentlyAdded={recentlyAddedId === produto.id} onAdd={(apresentacaoId) => onAdd(produto, apresentacaoId)} />)}</div>}
        </div>
      </ScrollArea>
    </section>
  );
}
