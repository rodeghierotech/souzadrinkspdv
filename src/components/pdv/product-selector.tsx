"use client";

import { useState, useCallback, useRef } from "react";
import { useProdutos } from "@/hooks/use-produtos";
import { useAddItem } from "@/hooks/use-comandas";
import { ErroItemComandaApi } from "@/lib/command-item-request";
import type { ConfirmacaoEstoque } from "@/lib/domain/inventory";
import { StockConfirmationModal } from "./stock-confirmation-modal";
import { IceChoiceDialog } from "./ice-choice-dialog";
import { useBarcodeScanner } from "@/hooks/use-barcode";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProdutoForm } from "@/components/produtos/produto-form";
import { getCategoriaColor, formatCurrency, cn } from "@/lib/utils";
import { Search, Scan, Plus, AlertCircle, Check } from "lucide-react";
import type { ProdutoAPI } from "@/types";
import { rotuloPrecoApresentacao } from "@/lib/pdv-checkout";
import { CategoriaIcon } from "@/components/shared/category-icon";

const CATEGORIAS = [
  { value: "todos", label: "Todos" },
  { value: "cerveja", label: "Cerveja" },
  { value: "copao", label: "Copão" },
  { value: "combo", label: "Combo" },
  { value: "bebida", label: "Bebida" },
  { value: "outro", label: "Outro" },
];

interface ProductSelectorProps {
  comandaId: number | null;
  mutationsEnabled?: boolean;
}

export function ProductSelector({ comandaId, mutationsEnabled = true }: ProductSelectorProps) {
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("todos");
  const [adding, setAdding] = useState<number | null>(null);
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
  const [showCadastroRapido, setShowCadastroRapido] = useState(false);
  const [confirmacoes, setConfirmacoes] = useState<ConfirmacaoEstoque[]>([]);
  const [pendente, setPendente] = useState<ProdutoAPI | null>(null);
  const [apresentacaoPendente, setApresentacaoPendente] = useState<number | undefined>();
  const [geloNovoPendente, setGeloNovoPendente] = useState<boolean | undefined>();
  const [copaoPendente, setCopaoPendente] = useState<{ produto: ProdutoAPI; apresentacaoId?: number } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: produtos = [], isLoading, isError, refetch } = useProdutos({
    search: search || undefined,
    categoria: categoria !== "todos" ? categoria : undefined,
  });

  const addItemMutation = useAddItem();

  const handleAddProduct = useCallback(
    async (produto: ProdutoAPI, apresentacaoId?: number, geloNovo?: boolean) => {
      if (!mutationsEnabled) { toast.error("Abra o caixa antes de adicionar consumos."); return; }
      if (!comandaId) {
        toast.error("Selecione ou crie uma comanda primeiro", { id: "no-comanda" });
        return;
      }
      if (adding !== null) return; // prevent double-tap

      setAdding(produto.id);
      try {
        await addItemMutation.mutateAsync({
          comandaId,
          produtoId: produto.id,
          apresentacaoId,
          geloNovo,
          quantidade: 1,
        });

        // Flash feedback
        setLastAdded(produto.id);
        setTimeout(() => setLastAdded((prev) => (prev === produto.id ? null : prev)), 700);

        toast.success(`+1 ${produto.nome}`, {
          duration: 1200,
          position: "bottom-center",
        });
      } catch (err) {
        if (err instanceof ErroItemComandaApi && err.status === 409 && err.confirmacoes?.length) { setPendente(produto); setApresentacaoPendente(apresentacaoId); setGeloNovoPendente(geloNovo); setConfirmacoes(err.confirmacoes); return; }
        toast.error(err instanceof Error ? err.message : "Erro ao adicionar");
      } finally {
        setAdding(null);
      }
    },
    [comandaId, mutationsEnabled, adding, addItemMutation]
  );

  const iniciarAdicao = useCallback((produto: ProdutoAPI, apresentacaoId?: number) => {
    if (produto.categoria === "copao") { setCopaoPendente({ produto, apresentacaoId }); return; }
    void handleAddProduct(produto, apresentacaoId);
  }, [handleAddProduct]);

  // USB/Bluetooth barcode scanner
  useBarcodeScanner({
    enabled: true,
    onScan: async (barcode) => {
      if (!comandaId) {
        toast.error("Selecione uma comanda primeiro");
        return;
      }
      try {
        const res = await fetch(`/api/produtos?barcode=${encodeURIComponent(barcode)}`);
        const json = await res.json();
        if (json.data) {
          iniciarAdicao(json.data);
        } else {
          setScannedBarcode(barcode);
          setShowCadastroRapido(true);
          toast.info(`Código ${barcode} não cadastrado. Cadastre agora.`);
        }
      } catch {
        toast.error("Erro ao buscar código de barras");
      }
    },
  });

  const noComanda = !comandaId;
  const confirmar = async (aceitas: ConfirmacaoEstoque[]) => {
    if (!mutationsEnabled || !comandaId || !pendente) return;
    try {
      await addItemMutation.mutateAsync({ comandaId, produtoId: pendente.id, apresentacaoId: apresentacaoPendente, geloNovo: geloNovoPendente, quantidade: 1, confirmacoes: aceitas });
      toast.success(`+1 ${pendente.nome}`); setConfirmacoes([]); setPendente(null); setApresentacaoPendente(undefined); setGeloNovoPendente(undefined);
    } catch (err) {
      if (err instanceof ErroItemComandaApi && err.status === 409 && err.confirmacoes?.length) { setConfirmacoes(err.confirmacoes); return; }
      toast.error(err instanceof Error ? err.message : "Erro ao confirmar estoque");
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* No-comanda warning banner */}
      {noComanda && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-gold/5 border-b border-gold/15 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 text-gold/70 shrink-0" />
          <p className="text-gold/80 text-xs">
            Selecione ou crie uma comanda para adicionar produtos
          </p>
        </div>
      )}

      {/* Search bar */}
      <div className="p-3 border-b border-border shrink-0 space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <Input
            ref={searchRef}
            className="pl-9 pr-10 h-10"
            placeholder="Buscar produto ou escanear código..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Scan className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        </div>

        {/* Category chips */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORIAS.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setCategoria(cat.value)}
              className={cn(
                "text-xs px-3 py-1.5 rounded-full border whitespace-nowrap transition-all duration-150 shrink-0 font-medium",
                categoria === cat.value
                  ? "bg-gold/15 border-gold/40 text-gold"
                  : "border-border text-text-muted hover:border-gold/20 hover:text-text-secondary"
              )}
            >
              {cat.value !== "todos" && <CategoriaIcon categoria={cat.value} className="mr-1 inline size-3.5" aria-hidden="true" />}
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Products grid */}
      <div className="flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="h-[88px] rounded-xl bg-surface-elevated border border-border shimmer-bg"
              />
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center h-40 text-center gap-2">
            <AlertCircle className="w-8 h-8 text-danger/40" />
            <p className="text-text-muted text-sm">Erro ao carregar produtos</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button>
          </div>
        ) : produtos.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-center gap-3">
            <p className="text-text-muted text-sm">
              {search ? `Nenhum resultado para "${search}"` : "Nenhum produto cadastrado"}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCadastroRapido(true)}
              className="gap-1.5 text-gold border-gold/20 hover:bg-gold/5"
            >
              <Plus className="w-3.5 h-3.5" />
              Cadastrar produto
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {produtos.map((produto) => {
              const isAdding = adding === produto.id;
              const wasAdded = lastAdded === produto.id;
              const disabled = isAdding || noComanda || !mutationsEnabled;

              return (
                <div
                  key={produto.id}
                  className={cn(
                    "relative p-3 rounded-xl border text-left transition-all duration-150 overflow-hidden",
                    "select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/40",
                    // tap feedback
                    "active:scale-95",
                    // states
                    wasAdded
                      ? "bg-success/10 border-success/40"
                      : disabled
                      ? "bg-surface-elevated border-border opacity-60 cursor-not-allowed"
                      : "bg-surface-elevated border-border hover:border-gold/30 hover:bg-surface-hover cursor-pointer"
                  )}
                >
                  {/* Added flash overlay */}
                  {wasAdded && (
                    <div className="absolute inset-0 flex items-center justify-center bg-success/10 rounded-xl z-10">
                      <Check className="size-7 text-success" aria-label="Produto adicionado" />
                    </div>
                  )}

                  {/* Loading spinner */}
                  {isAdding && (
                    <div className="absolute inset-0 flex items-center justify-center bg-surface-elevated/80 rounded-xl z-10">
                      <span className="w-5 h-5 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
                    </div>
                  )}

                  {/* Content */}
                  <div className={cn("transition-opacity", (wasAdded || isAdding) ? "opacity-0" : "opacity-100")}>
                    {/* Category icon + badge row */}
                    <div className="flex items-start justify-between gap-1 mb-1.5">
                      <CategoriaIcon categoria={produto.categoria} className="size-4 text-text-muted" aria-hidden="true" />
                      <span className={cn("badge-categoria text-[10px] shrink-0", getCategoriaColor(produto.categoria))}>
                        {produto.categoria}
                      </span>
                    </div>

                    {/* Name */}
                    <button disabled={disabled} className="w-full text-left" onClick={() => iniciarAdicao(produto)}><p className="text-text-primary text-xs font-semibold leading-tight line-clamp-2 mb-2 min-h-[2.5em]">
                      {produto.nome}
                    </p>

                    {/* Price - prominent */}
                    <p className="text-gold font-bold font-mono text-base leading-none">
                      {formatCurrency(produto.preco)}
                    </p></button>
                    {(produto.apresentacoes ?? []).filter((a) => a.ativo).length > 0 && <div className="flex flex-wrap gap-1 mt-2">{produto.apresentacoes!.filter((a) => a.ativo).map((a) => <button key={a.id} disabled={disabled} onClick={() => iniciarAdicao(produto, a.id)} className="rounded border border-gold/20 px-1.5 py-1 text-[10px] text-gold transition-colors hover:border-gold hover:bg-gold hover:text-background disabled:opacity-40">{rotuloPrecoApresentacao(a.nome, a.precoCentavos, produto.preco)}</button>)}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick register modal (triggered by unknown barcode or manual) */}
      <ProdutoForm
        open={showCadastroRapido}
        onClose={() => {
          setShowCadastroRapido(false);
          setScannedBarcode(null);
        }}
        defaultBarcode={scannedBarcode || undefined}
        onSuccess={async (produto) => {
          // Type assertion: ProdutoForm returns the API type after creation
          iniciarAdicao(produto as unknown as ProdutoAPI);
        }}
      />
      <IceChoiceDialog open={copaoPendente !== null} produtoNome={copaoPendente?.produto.nome ?? null} onClose={() => setCopaoPendente(null)} onChoose={(geloNovo) => { if (!copaoPendente) return; void handleAddProduct(copaoPendente.produto, copaoPendente.apresentacaoId, geloNovo); setCopaoPendente(null); }} />
      <StockConfirmationModal open={confirmacoes.length > 0} confirmacoes={confirmacoes} nomes={pendente ? { [pendente.id]: pendente.nome } : {}} onDismiss={() => { setConfirmacoes([]); setPendente(null); setApresentacaoPendente(undefined); setGeloNovoPendente(undefined); }} onConfirm={confirmar} pending={addItemMutation.isPending} disabled={!mutationsEnabled} />
    </div>
  );
}
