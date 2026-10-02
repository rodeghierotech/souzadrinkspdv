"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import { useProdutos } from "@/hooks/use-produtos";
import { useMovimentosEstoque, useSaldosEstoque } from "@/hooks/use-estoque";
import { StockSummary } from "@/components/estoque/stock-summary";
import { StockEntryForm } from "@/components/estoque/stock-entry-form";
import { StockAdjustmentForm } from "@/components/estoque/stock-adjustment-form";
import { StockMovementTable } from "@/components/estoque/stock-movement-table";
import { Input } from "@/components/ui/input";

export default function EstoquePage() {
  const [produtoId, setProdutoId] = useState(0);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const { data: saldos = [], isLoading, error } = useSaldosEstoque();
  const { data: catalogo = [] } = useProdutos();
  const { data: movimentos = [], isLoading: carregandoMovimentos } = useMovimentosEstoque({ produtoId: produtoId || undefined, inicio: inicio || undefined, fim: fim || undefined });
  const produtosEntrada = catalogo.filter((p) => p.tipoEstoque === "unidade" || p.tipoEstoque === "liquido");
  return <div className="h-full overflow-y-auto p-5 space-y-5">
    <header className="flex items-center gap-2"><Package className="w-5 h-5 text-gold" /><h1 className="text-lg font-semibold">Estoque</h1></header>
    {error && <p role="alert" className="text-danger text-sm">{error instanceof Error ? error.message : "Erro ao carregar estoque"}</p>}
    {isLoading ? <p className="text-text-muted text-sm">Carregando saldos...</p> : <><StockSummary produtos={saldos} /><div className="overflow-x-auto rounded-xl border border-border bg-surface-elevated"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-text-muted"><th className="p-3">Produto</th><th className="p-3">Marca</th><th className="p-3">Modo</th><th className="p-3 text-right">Fechadas</th><th className="p-3 text-right">Aberto (ml)</th></tr></thead><tbody className="divide-y divide-border">{saldos.map((p) => <tr key={p.id}><td className="p-3">{p.nome}</td><td className="p-3">{p.marca || "—"}</td><td className="p-3">{p.tipoEstoque === "liquido" ? "Líquido" : "Unidade"}</td><td className="p-3 text-right font-mono">{p.unidadesFechadas}</td><td className="p-3 text-right font-mono">{p.tipoEstoque === "liquido" ? p.volumeAbertoMl : "—"}</td></tr>)}</tbody></table>{!saldos.length && <p className="p-6 text-center text-text-muted">Cadastre um produto com controle de estoque.</p>}</div></>}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4"><StockEntryForm produtos={produtosEntrada} /><StockAdjustmentForm produtos={saldos} /></div>
    <section className="space-y-3"><h2 className="font-semibold text-sm">Histórico de movimentos</h2><div className="flex flex-wrap gap-2"><select aria-label="Filtrar produto" className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={produtoId} onChange={(e) => setProdutoId(Number(e.target.value))}><option value={0}>Todos os produtos</option>{saldos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select><Input aria-label="Data inicial" type="date" className="w-40" value={inicio} onChange={(e) => setInicio(e.target.value)} /><Input aria-label="Data final" type="date" className="w-40" value={fim} onChange={(e) => setFim(e.target.value)} /></div>{carregandoMovimentos ? <p className="text-text-muted text-sm">Carregando movimentos...</p> : <StockMovementTable movimentos={movimentos} produtos={saldos} />}</section>
  </div>;
}
