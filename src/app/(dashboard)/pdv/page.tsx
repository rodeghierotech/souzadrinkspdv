"use client";

import { useState, useCallback } from "react";
import { useComandasAbertas } from "@/hooks/use-comandas";
import { ComandaList } from "@/components/pdv/comanda-list";
import { ComandaDetail } from "@/components/pdv/comanda-detail";
import { ProductSelector } from "@/components/pdv/product-selector";
import { NovaComandaModal } from "@/components/pdv/nova-comanda-modal";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RefreshCw, LayoutGrid, Zap, ClipboardList, ShoppingCart, X } from "lucide-react";
import Link from "next/link";
import type { ComandaAPI } from "@/types";
import { cn, formatCurrency } from "@/lib/utils";
import { useCaixaAtual } from "@/hooks/use-caixa";

// Tabs para mobile: lista | produtos | detalhe
type MobileTab = "lista" | "produtos" | "detalhe";

export default function PDVPage() {
  const { data: comandas = [], isLoading, refetch, isFetching } = useComandasAbertas();
  const { data: caixaAtual, isLoading: caixaLoading } = useCaixaAtual();
  const caixaAberto = caixaAtual?.sessao.status === "aberto";

  const [selectedId, setSelectedId]     = useState<number | null>(null);
  const [showNovaComanda, setShowNovaComanda] = useState(false);
  const [mobileTab, setMobileTab]       = useState<MobileTab>("lista");

  const selectedComanda: ComandaAPI | null =
    comandas.find((c) => c.id === selectedId) ?? null;

  const handleSelect = useCallback((comanda: ComandaAPI) => {
    setSelectedId((prev) => {
      if (prev === comanda.id) {
        setMobileTab("lista");
        return null;
      }
      setMobileTab("produtos"); // ao selecionar comanda, vai direto para produtos no mobile
      return comanda.id;
    });
  }, []);

  const handleNovaComanda = useCallback((comanda: ComandaAPI) => {
    setSelectedId(comanda.id);
    setMobileTab("produtos");
  }, []);

  const handleFechada = useCallback(() => {
    setSelectedId(null);
    setMobileTab("lista");
    refetch();
  }, [refetch]);

  const totalAberto = comandas.reduce((a, c) => a + c.total, 0);

  return (
    <div className="h-full flex flex-col overflow-hidden">

      {/* ── Header ── */}
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-border shrink-0 bg-surface">
        <div className="flex items-center gap-2 min-w-0">
          <LayoutGrid className="w-4 h-4 text-gold shrink-0" />
          <h1 className="text-text-primary font-semibold text-sm truncate">PDV · Balcão</h1>

          {/* Stats — esconder em telas muito pequenas */}
          <div className="hidden sm:flex items-center gap-1.5 ml-1">
            <div className={cn("w-1.5 h-1.5 rounded-full", caixaAberto ? "bg-success animate-pulse" : "bg-danger")} />
            <span className="text-text-muted text-xs">
              {caixaLoading ? "Caixa..." : caixaAberto ? "Caixa aberto" : "Caixa fechado"} · {comandas.length} aberta{comandas.length !== 1 ? "s" : ""}
            </span>
          </div>
          {totalAberto > 0 && (
            <span className="text-text-muted text-xs hidden lg:inline ml-1">
              · <span className="text-gold font-mono font-semibold">{formatCurrency(totalAberto)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/pdv/rapido"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium border-border text-text-muted hover:border-gold/30 hover:text-gold transition-all"
          >
            <Zap className="w-3.5 h-3.5" />
            Rápido
          </Link>
          <Button variant="ghost" size="icon-sm" onClick={() => refetch()} disabled={isFetching} title="Atualizar">
            <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
          </Button>
        </div>
      </header>
      {!caixaLoading && !caixaAberto && <div className="shrink-0 px-4 py-2 bg-danger/8 border-b border-danger/20 text-xs text-danger">Caixa fechado: consultas continuam disponíveis, mas consumos e recebimentos estão bloqueados. <Link href="/caixa" className="font-semibold underline">Abrir caixa</Link></div>}

      {/* ── Mobile: Tab Bar ── */}
      <div className="lg:hidden flex border-b border-border shrink-0">
        {/* Tab: Lista de Comandas */}
        <button
          onClick={() => setMobileTab("lista")}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
            mobileTab === "lista"
              ? "text-gold border-b-2 border-gold bg-gold/5"
              : "text-text-muted"
          )}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Comandas
          {comandas.length > 0 && (
            <span className={cn(
              "text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none",
              mobileTab === "lista" ? "bg-gold text-background" : "bg-surface-hover text-text-muted"
            )}>
              {comandas.length}
            </span>
          )}
        </button>

        {/* Tab: Produtos */}
        <button
          onClick={() => setMobileTab("produtos")}
          disabled={!selectedId}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
            mobileTab === "produtos"
              ? "text-gold border-b-2 border-gold bg-gold/5"
              : "text-text-muted",
            !selectedId && "opacity-40 cursor-not-allowed"
          )}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          Produtos
        </button>

        {/* Tab: Comanda Detalhe */}
        <button
          onClick={() => setMobileTab("detalhe")}
          disabled={!selectedId}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors",
            mobileTab === "detalhe"
              ? "text-gold border-b-2 border-gold bg-gold/5"
              : "text-text-muted",
            !selectedId && "opacity-40 cursor-not-allowed"
          )}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          Comanda
          {selectedComanda && selectedComanda.total > 0 && (
            <span className="text-[10px] text-gold font-mono font-semibold">
              {formatCurrency(selectedComanda.total)}
            </span>
          )}
        </button>
      </div>

      {/* ── Conteúdo ── */}
      <div className="flex-1 flex overflow-hidden">

        {/* COL 1 — Lista de comandas */}
        <div className={cn(
          "flex-col overflow-hidden bg-surface/50 border-r border-border",
          mobileTab === "lista" ? "flex flex-1" : "hidden lg:flex lg:w-[250px] lg:shrink-0"
        )}>
          <div className="px-3 pt-3 pb-2 border-b border-border shrink-0">
            <p className="text-text-muted text-[11px] uppercase tracking-wide font-medium">
              Comandas Abertas
            </p>
          </div>
          <ScrollArea className="flex-1">
            <ComandaList
              comandas={comandas}
              selectedId={selectedId}
              onSelect={handleSelect}
              isLoading={isLoading}
              onNew={() => setShowNovaComanda(true)}
            />
          </ScrollArea>
        </div>

        {/* COL 2 — Produtos */}
        {/* Desktop: sempre visível | Mobile: só quando tab "produtos" */}
        <div className={cn(
          "flex-col overflow-hidden border-r border-border",
          mobileTab === "produtos" ? "flex flex-1" : "hidden lg:flex lg:flex-1"
        )}>
          {/* Banner removido daqui — ProductSelector já exibe internamente */}
          <ProductSelector comandaId={selectedId} mutationsEnabled={caixaAberto} />
        </div>

        {/* COL 3 — Detalhe da comanda */}
        <div className={cn(
          "flex-col overflow-hidden",
          selectedComanda && mobileTab === "detalhe"
            ? "flex flex-1"
            : "hidden lg:flex lg:w-[300px] lg:shrink-0"
        )}>
          {selectedComanda ? (
            <ComandaDetail
              comanda={selectedComanda}
              onClose={() => { setSelectedId(null); setMobileTab("lista"); }}
              onFechada={handleFechada}
              mutationsEnabled={caixaAberto}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-3">
              <div className="w-14 h-14 rounded-2xl bg-gold/5 border border-gold/10 flex items-center justify-center">
                <LayoutGrid className="w-7 h-7 text-gold/25" />
              </div>
              <div>
                <p className="text-text-secondary text-sm font-medium">Nenhuma comanda selecionada</p>
                <p className="text-text-muted text-xs mt-1">Clique em uma comanda na lista</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile CTA: "Ver detalhe da comanda" quando tem comanda selecionada e está em produtos */}
      {selectedComanda && mobileTab === "produtos" && (
        <div className="lg:hidden px-3 pb-3 shrink-0 border-t border-border bg-surface">
          <button
            onClick={() => setMobileTab("detalhe")}
            className="w-full flex items-center justify-between bg-gold/10 border border-gold/30 rounded-xl px-4 h-11 text-sm active:scale-[0.98] transition-all mt-3"
          >
            <span className="text-gold font-medium truncate">{selectedComanda.identificador}</span>
            <span className="text-gold font-bold font-mono">{formatCurrency(selectedComanda.total)}</span>
          </button>
        </div>
      )}

      {/* Nova Comanda modal */}
      <NovaComandaModal
        open={showNovaComanda}
        onClose={() => setShowNovaComanda(false)}
        onSuccess={handleNovaComanda}
      />
    </div>
  );
}
