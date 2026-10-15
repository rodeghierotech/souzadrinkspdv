"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProdutos } from "@/hooks/use-produtos";
import { formatarCentavos } from "@/hooks/use-caixa";
import { estadoFicha, podeEditarFicha } from "./technical-sheet-state";

type Item = { ingredienteId: number; quantidadeMl: number | null; quantidadeUnidades: number | null };
type CustoReceita = { custoEstimadoCentavos: number; ingredientesSemCusto: { id: number; nome: string }[] };

export function TechnicalSheetForm({ produtoId }: { produtoId: number }) {
  const [itens, setItens] = useState<Item[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [estado, setEstado] = useState(estadoFicha("loading"));
  const [erro, setErro] = useState("");
  const [custo, setCusto] = useState<CustoReceita | null>(null);
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const { data: produtos = [] } = useProdutos();
  const ingredientesDisponiveis = produtos.filter((p) => (p.tipoEstoque === "liquido" || p.tipoEstoque === "unidade") && p.id !== produtoId);
  const precoVendaCentavos = Math.round((produtos.find((produto) => produto.id === produtoId)?.preco ?? 0) * 100);
  useEffect(() => {
    let ativo = true;
    setEstado(estadoFicha("loading")); setErro(""); setCusto(null); setLoadedId(null); setItens([]);
    fetch(`/api/produtos/${produtoId}/ficha`)
      .then(async (res) => { const json = await res.json(); if (!res.ok || !Array.isArray(json.data)) throw new Error(json.error || "Não foi possível carregar a ficha técnica."); return json.data as Item[]; })
      .then((data) => { if (ativo) { setItens(data.map((i) => ({ ingredienteId: i.ingredienteId, quantidadeMl: i.quantidadeMl ?? null, quantidadeUnidades: i.quantidadeUnidades ?? null }))); setLoadedId(produtoId); setEstado(estadoFicha("ready")); } })
      .catch((error) => { if (ativo) { setErro(error instanceof Error ? error.message : "Erro ao carregar ficha técnica."); setEstado(estadoFicha("error")); } });
    fetch(`/api/produtos/${produtoId}/custo`).then(async (res) => { const json = await res.json(); if (!res.ok) throw new Error(json.error); return json.data as CustoReceita; }).then((data) => { if (ativo) setCusto(data); }).catch(() => { if (ativo) setCusto(null); });
    return () => { ativo = false; };
  }, [produtoId, tentativa]);
  const editavel = podeEditarFicha(estado) && loadedId === produtoId;
  const atualizar = (index: number, patch: Partial<Item>) => setItens(itens.map((item, i) => i === index ? { ...item, ...patch } : item));
  const produtoIngrediente = (id: number) => ingredientesDisponiveis.find((produto) => produto.id === id);
  const salvar = async () => {
    if (!editavel) return;
    setSalvando(true);
    try {
      const res = await fetch(`/api/produtos/${produtoId}/ficha`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast.success("Ficha técnica salva");
      const custoResposta = await fetch(`/api/produtos/${produtoId}/custo`);
      const custoJson = await custoResposta.json();
      if (custoResposta.ok) setCusto(custoJson.data as CustoReceita);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar ficha"); }
    finally { setSalvando(false); }
  };
  return <div className="space-y-2 border-t border-border pt-3">
    <div className="flex items-center justify-between"><div><span className="text-sm font-medium">Receita do preparo</span><p className="text-xs text-text-muted">Bebidas usam ml; gelo e demais itens fechados usam unidades.</p>{custo && <p className="mt-1 text-xs text-gold">Custo estimado: <strong>{formatarCentavos(custo.custoEstimadoCentavos)}</strong> · Venda: <strong>{formatarCentavos(precoVendaCentavos)}</strong> · Margem: <strong>{formatarCentavos(precoVendaCentavos - custo.custoEstimadoCentavos)}</strong>{custo.ingredientesSemCusto.length ? ` · sem custo informado: ${custo.ingredientesSemCusto.map((ingrediente) => ingrediente.nome).join(", ")}` : ""}</p>}</div><Button type="button" variant="outline" size="sm" disabled={!editavel || !ingredientesDisponiveis.length} onClick={() => { const ingrediente = ingredientesDisponiveis[0]; setItens([...itens, { ingredienteId: ingrediente.id, quantidadeMl: ingrediente.tipoEstoque === "liquido" ? 50 : null, quantidadeUnidades: ingrediente.tipoEstoque === "unidade" ? 1 : null }]); }}>Adicionar ingrediente</Button></div>
    {estado.status === "loading" && <p className="text-xs text-text-muted">Carregando ficha técnica...</p>}
    {estado.status === "error" && <div role="alert" className="text-xs text-danger">{erro} <button type="button" className="underline" onClick={() => setTentativa((n) => n + 1)}>Tentar novamente</button></div>}
    {itens.map((item, index) => { const ingrediente = produtoIngrediente(item.ingredienteId); const usaMl = ingrediente?.tipoEstoque === "liquido"; return <div key={index} className="grid grid-cols-[1fr_110px_auto] gap-2">
      <select aria-label={`Ingrediente ${index + 1}`} disabled={!editavel} className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={item.ingredienteId} onChange={(e) => { const ingredienteNovo = produtoIngrediente(Number(e.target.value)); atualizar(index, { ingredienteId: Number(e.target.value), quantidadeMl: ingredienteNovo?.tipoEstoque === "liquido" ? (item.quantidadeMl || 50) : null, quantidadeUnidades: ingredienteNovo?.tipoEstoque === "unidade" ? (item.quantidadeUnidades || 1) : null }); }}>{ingredientesDisponiveis.map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.tipoEstoque === "liquido" ? "ml" : "unidade"})</option>)}</select>
      <Input aria-label={`Quantidade do ingrediente ${index + 1}`} disabled={!editavel} type="number" min="1" step="1" value={usaMl ? item.quantidadeMl ?? "" : item.quantidadeUnidades ?? ""} onChange={(e) => atualizar(index, usaMl ? { quantidadeMl: Number(e.target.value), quantidadeUnidades: null } : { quantidadeMl: null, quantidadeUnidades: Number(e.target.value) })} />
      <button type="button" disabled={!editavel} className="text-xs text-danger" onClick={() => setItens(itens.filter((_, i) => i !== index))}>Remover</button>
    </div>; })}
    <Button type="button" variant="outline" size="sm" disabled={!editavel || salvando} onClick={salvar}>Salvar ficha técnica</Button>
  </div>;
}
