"use client";

import { useMemo, useState } from "react";
import { Package, Plus, RefreshCw, Search, ArrowDownToLine, AlertTriangle, CircleAlert } from "lucide-react";
import { useProdutos } from "@/hooks/use-produtos";
import { useMovimentosEstoque, useSaldosEstoque } from "@/hooks/use-estoque";
import { ProdutoTable } from "@/components/produtos/produto-table";
import { ProdutoForm } from "@/components/produtos/produto-form";
import { StockEntryForm } from "@/components/estoque/stock-entry-form";
import { StockAdjustmentForm } from "@/components/estoque/stock-adjustment-form";
import { StockMovementTable } from "@/components/estoque/stock-movement-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ProdutoAPI } from "@/types";
import { ordenarLinhasCatalogoEstoque, projetarCatalogoEstoque } from "@/lib/domain/product-stock-overview";
import { cn } from "@/lib/utils";

const CATEGORIAS = [
  { value: "todos", label: "Todas as categorias" },
  { value: "cerveja", label: "Cerveja" },
  { value: "copao", label: "Copão" },
  { value: "combo", label: "Combo" },
  { value: "bebida", label: "Bebida" },
  { value: "outro", label: "Outro" },
];

export default function ProdutosPage() {
  const [search, setSearch] = useState("");
  const [categoria, setCategoria] = useState("todos");
  const [produtoEdicao, setProdutoEdicao] = useState<ProdutoAPI | null>(null);
  const [formProdutoAberto, setFormProdutoAberto] = useState(false);
  const [entradaAberta, setEntradaAberta] = useState(false);
  const [produtoAjusteId, setProdutoAjusteId] = useState<number | null>(null);
  const [produtoMovimentosId, setProdutoMovimentosId] = useState<number | null>(null);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");

  const { data: catalogo = [], isLoading, refetch, isFetching } = useProdutos();
  const { data: saldos = [], isLoading: carregandoSaldos, error: erroSaldos, refetch: refazerSaldos } = useSaldosEstoque();
  const { data: movimentos = [], isLoading: carregandoMovimentos } = useMovimentosEstoque({
    produtoId: produtoMovimentosId ?? undefined,
    inicio: inicio || undefined,
    fim: fim || undefined,
  });
  const resumo = useMemo(() => projetarCatalogoEstoque(catalogo, saldos), [catalogo, saldos]);
  const produtos = useMemo(() => ordenarLinhasCatalogoEstoque(resumo.linhas.filter(({ nome, codigoBarras, categoria: categoriaProduto }) => {
    const termo = search.trim().toLocaleLowerCase("pt-BR");
    const correspondeTexto = !termo || nome.toLocaleLowerCase("pt-BR").includes(termo) || (codigoBarras ?? "").includes(termo);
    return correspondeTexto && (categoria === "todos" || categoriaProduto === categoria);
  })), [resumo, search, categoria]);
  const produtosEntrada = catalogo.filter((produto) => produto.tipoEstoque === "unidade" || produto.tipoEstoque === "liquido");
  const produtosAjuste = saldos.filter((produto) => produto.tipoEstoque === "unidade" || produto.tipoEstoque === "liquido");
  const fecharProduto = () => { setFormProdutoAberto(false); setProdutoEdicao(null); };

  return (
    <div className="h-full overflow-y-auto p-3 pb-20 sm:p-5 md:pb-5 space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Package className="h-5 w-5 shrink-0 text-gold" />
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-text-primary">Produtos e estoque</h1>
            <p className="text-xs text-text-muted">Catálogo, saldos e movimentações em um só lugar</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setEntradaAberta(true)} className="gap-1.5">
            <ArrowDownToLine className="h-4 w-4" /> Entrada de estoque
          </Button>
          <Button size="sm" onClick={() => { setProdutoEdicao(null); setFormProdutoAberto(true); }} className="gap-1.5">
            <Plus className="h-4 w-4" /> Novo produto
          </Button>
        </div>
      </header>

      <section aria-label="Resumo do catálogo" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm">
        <span className="text-text-secondary"><strong className="text-text-primary">{resumo.indicadores.produtos}</strong> produtos cadastrados</span>
        <span className="flex items-center gap-1.5 text-gold"><AlertTriangle className="h-4 w-4" /><strong>{resumo.indicadores.baixos}</strong> com estoque baixo</span>
        <span className="flex items-center gap-1.5 text-danger"><CircleAlert className="h-4 w-4" /><strong>{resumo.indicadores.semEstoque}</strong> sem estoque</span>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <Input aria-label="Buscar produto" placeholder="Buscar nome ou código de barras" value={search} onChange={(event) => setSearch(event.target.value)} className="h-9 pl-9" />
          </div>
          <div className="flex gap-2">
            <Select value={categoria} onValueChange={setCategoria}>
              <SelectTrigger className="h-9 w-full sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIAS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="ghost" size="icon-sm" aria-label="Atualizar catálogo e estoque" onClick={() => { void Promise.all([refetch(), refazerSaldos()]); }} disabled={isFetching || carregandoSaldos}>
              <RefreshCw className={cn("h-4 w-4", (isFetching || carregandoSaldos) && "animate-spin")} />
            </Button>
          </div>
        </div>

        {erroSaldos && <p role="alert" className="text-sm text-danger">{erroSaldos instanceof Error ? erroSaldos.message : "Não foi possível carregar os saldos."}</p>}
        {isLoading || carregandoSaldos ? (
          <div className="space-y-2" aria-label="Carregando produtos e saldos">
            {Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-12 animate-pulse rounded-lg bg-surface-elevated" />)}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-surface-elevated">
            <ProdutoTable
              produtos={produtos}
              saldos={saldos}
              onEdit={(produto) => { setProdutoEdicao(produto); setFormProdutoAberto(true); }}
              onAjuste={setProdutoAjusteId}
              onMovimentos={(produtoId) => setProdutoMovimentosId(produtoId)}
            />
          </div>
        )}
      </section>

      <Dialog open={entradaAberta} onOpenChange={setEntradaAberta}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto p-4 sm:max-w-xl sm:p-6">
          <DialogHeader><DialogTitle>Entrada de estoque</DialogTitle><DialogDescription>Registre saldo inicial ou compra usando as apresentações e conversões cadastradas.</DialogDescription></DialogHeader>
          <StockEntryForm produtos={produtosEntrada} onSuccess={() => setEntradaAberta(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={produtoAjusteId !== null} onOpenChange={(aberto) => { if (!aberto) setProdutoAjusteId(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto p-4 sm:max-w-xl sm:p-6">
          <DialogHeader><DialogTitle>Ajustar ou contar estoque</DialogTitle><DialogDescription>Informe uma variação ou faça a contagem física do saldo selecionado.</DialogDescription></DialogHeader>
          <StockAdjustmentForm produtos={produtosAjuste} initialProdutoId={produtoAjusteId ?? 0} onSuccess={() => setProdutoAjusteId(null)} />
        </DialogContent>
      </Dialog>

      <Dialog open={produtoMovimentosId !== null} onOpenChange={(aberto) => { if (!aberto) { setProdutoMovimentosId(null); setInicio(""); setFim(""); } }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto p-4 sm:max-w-3xl sm:p-6">
          <DialogHeader><DialogTitle>Movimentos de estoque</DialogTitle><DialogDescription>Entradas, vendas e ajustes do produto selecionado.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-2 sm:flex"><Input aria-label="Data inicial dos movimentos" type="date" className="h-9 min-w-0 sm:w-40" value={inicio} onChange={(event) => setInicio(event.target.value)} /><Input aria-label="Data final dos movimentos" type="date" className="h-9 min-w-0 sm:w-40" value={fim} onChange={(event) => setFim(event.target.value)} /></div>
          {carregandoMovimentos ? <p className="rounded-xl border border-border bg-surface-elevated p-5 text-sm text-text-muted">Carregando movimentos...</p> : <StockMovementTable movimentos={movimentos} produtos={saldos} />}
        </DialogContent>
      </Dialog>

      <ProdutoForm open={formProdutoAberto} onClose={fecharProduto} produto={produtoEdicao} />
    </div>
  );
}
