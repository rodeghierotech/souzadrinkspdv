"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UnidadeApresentacao } from "@/types";

export type ApresentacaoFormValue = { id?: number; nome: string; unidade: UnidadeApresentacao; fatorBase: number; precoCentavos?: number | null; ativo: boolean };

export function PresentationForm({ value, onChange, liquido, precoBase }: { value: ApresentacaoFormValue[]; onChange: (value: ApresentacaoFormValue[]) => void; liquido: boolean; precoBase: number }) {
  const unidades: UnidadeApresentacao[] = liquido ? ["unidade", "caixa", "ml", "litro", "dose"] : ["unidade", "caixa"];
  const atualizar = (index: number, patch: Partial<ApresentacaoFormValue>) => onChange(value.map((item, i) => i === index ? { ...item, ...patch } : item));
  const formatarUnidade = (unidade: UnidadeApresentacao) => ({ unidade: "Unidade", caixa: "Caixa", ml: "Mililitros (ml)", litro: "Litro", dose: "Dose" })[unidade];
  const saldoDaApresentacao = (item: ApresentacaoFormValue) => {
    if (item.unidade === "unidade") return "1 unidade";
    if (item.unidade === "caixa") return `${item.fatorBase} ${item.fatorBase === 1 ? "unidade" : "unidades"}`;
    if (item.unidade === "ml") return "1 ml";
    if (item.unidade === "litro") return "1.000 ml";
    return `${item.fatorBase} ml`;
  };
  const fatorEditavel = (unidade: UnidadeApresentacao) => unidade === "caixa" || unidade === "dose";

  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-3"><div><span className="text-sm font-medium">Como este produto é vendido?</span><p className="text-xs text-text-muted">Cadastre cada jeito de vender o mesmo produto, como garrafa, caixa ou dose.</p></div><Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { nome: "", unidade: liquido ? "dose" : "unidade", fatorBase: liquido ? 50 : 1, ativo: true }])}>Adicionar forma de venda</Button></div>
    {value.map((item, index) => <div key={item.id ?? `novo-${index}`} className="space-y-3 rounded-lg border border-border bg-surface/40 p-3">
      <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">Forma de venda {index + 1}</span><button type="button" className="text-xs text-danger" onClick={() => onChange(value.filter((_, i) => i !== index))}>Remover</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(170px,0.9fr)_minmax(130px,0.7fr)_minmax(150px,0.8fr)]">
        <label className="space-y-1"><span className="text-xs text-text-muted">Nome para venda</span><Input aria-label={`Nome da apresentação ${index + 1}`} placeholder="Ex.: Garrafa 600 ml" value={item.nome} onChange={(e) => atualizar(index, { nome: e.target.value })} /></label>
        <label className="space-y-1"><span className="text-xs text-text-muted">Formato vendido</span><select aria-label={`Formato da apresentação ${index + 1}`} className="h-9 w-full rounded-md border border-border bg-surface px-2 text-sm" value={item.unidade} onChange={(e) => { const unidade = e.target.value as UnidadeApresentacao; atualizar(index, { unidade, fatorBase: unidade === "litro" ? 1000 : ["ml", "unidade"].includes(unidade) ? 1 : unidade === "dose" && item.fatorBase === 1 ? 50 : item.fatorBase }); }}>{unidades.map((u) => <option key={u} value={u}>{formatarUnidade(u)}</option>)}</select></label>
        <label className="space-y-1"><span className="text-xs text-text-muted">Quantidade baixada</span><Input aria-label={`Quantidade baixada da apresentação ${index + 1}`} type="number" min="1" step="1" value={item.fatorBase} disabled={!fatorEditavel(item.unidade)} onChange={(e) => atualizar(index, { fatorBase: Number(e.target.value) })} /></label>
        <label className="space-y-1"><span className="text-xs text-text-muted">Preço específico (R$)</span><Input aria-label={`Preço em reais da apresentação ${index + 1}`} type="number" min="0.01" step="0.01" placeholder={precoBase.toFixed(2)} value={item.precoCentavos == null ? "" : item.precoCentavos / 100} onChange={(e) => atualizar(index, { precoCentavos: e.target.value === "" ? null : Math.round(Number(e.target.value) * 100) })} /></label>
      </div>
      <p className="text-xs text-text-muted">Ao vender esta apresentação, baixa <strong className="font-medium text-foreground">{saldoDaApresentacao(item)}</strong> do estoque. {item.precoCentavos == null ? `Usa o preço padrão de R$ ${precoBase.toFixed(2)}.` : "Usa este preço específico."}</p>
    </div>)}
    <p className="text-xs text-text-muted">Caixas baixam unidades fechadas. Doses, litros e ml baixam o volume aberto da bebida.</p>
  </div>;
}
