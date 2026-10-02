"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProdutos } from "@/hooks/use-produtos";
import { estadoFicha, podeEditarFicha } from "./technical-sheet-state";

type Item = { ingredienteId: number; quantidadeMl: number };

export function TechnicalSheetForm({ produtoId }: { produtoId: number }) {
  const [itens, setItens] = useState<Item[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [estado, setEstado] = useState(estadoFicha("loading"));
  const [erro, setErro] = useState("");
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const { data: produtos = [] } = useProdutos();
  const liquidos = produtos.filter((p) => p.tipoEstoque === "liquido" && p.id !== produtoId);
  useEffect(() => {
    let ativo = true;
    setEstado(estadoFicha("loading")); setErro(""); setLoadedId(null); setItens([]);
    fetch(`/api/produtos/${produtoId}/ficha`)
      .then(async (res) => { const json = await res.json(); if (!res.ok || !Array.isArray(json.data)) throw new Error(json.error || "Não foi possível carregar a ficha técnica."); return json.data as Item[]; })
      .then((data) => { if (ativo) { setItens(data.map((i) => ({ ingredienteId: i.ingredienteId, quantidadeMl: i.quantidadeMl }))); setLoadedId(produtoId); setEstado(estadoFicha("ready")); } })
      .catch((error) => { if (ativo) { setErro(error instanceof Error ? error.message : "Erro ao carregar ficha técnica."); setEstado(estadoFicha("error")); } });
    return () => { ativo = false; };
  }, [produtoId, tentativa]);
  const editavel = podeEditarFicha(estado) && loadedId === produtoId;
  const atualizar = (index: number, patch: Partial<Item>) => setItens(itens.map((item, i) => i === index ? { ...item, ...patch } : item));
  const salvar = async () => {
    if (!editavel) return;
    setSalvando(true);
    try {
      const res = await fetch(`/api/produtos/${produtoId}/ficha`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast.success("Ficha técnica salva");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar ficha"); }
    finally { setSalvando(false); }
  };
  return <div className="space-y-2 border-t border-border pt-3">
    <div className="flex items-center justify-between"><span className="text-sm font-medium">Ficha técnica</span><Button type="button" variant="outline" size="sm" disabled={!editavel || !liquidos.length} onClick={() => setItens([...itens, { ingredienteId: liquidos[0].id, quantidadeMl: 50 }])}>Ingrediente</Button></div>
    {estado.status === "loading" && <p className="text-xs text-text-muted">Carregando ficha técnica...</p>}
    {estado.status === "error" && <div role="alert" className="text-xs text-danger">{erro} <button type="button" className="underline" onClick={() => setTentativa((n) => n + 1)}>Tentar novamente</button></div>}
    {itens.map((item, index) => <div key={index} className="grid grid-cols-[1fr_90px_auto] gap-2">
      <select aria-label={`Ingrediente ${index + 1}`} disabled={!editavel} className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={item.ingredienteId} onChange={(e) => atualizar(index, { ingredienteId: Number(e.target.value) })}>{liquidos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <Input aria-label={`Quantidade em ml ${index + 1}`} disabled={!editavel} type="number" min="1" step="1" value={item.quantidadeMl} onChange={(e) => atualizar(index, { quantidadeMl: Number(e.target.value) })} />
      <button type="button" disabled={!editavel} className="text-xs text-danger" onClick={() => setItens(itens.filter((_, i) => i !== index))}>Remover</button>
    </div>)}
    <Button type="button" variant="outline" size="sm" disabled={!editavel || salvando} onClick={salvar}>Salvar ficha técnica</Button>
  </div>;
}
