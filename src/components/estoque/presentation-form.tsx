"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UnidadeApresentacao } from "@/types";

export type ApresentacaoFormValue = { id?: number; nome: string; unidade: UnidadeApresentacao; fatorBase: number; ativo: boolean };

export function PresentationForm({ value, onChange, liquido }: { value: ApresentacaoFormValue[]; onChange: (value: ApresentacaoFormValue[]) => void; liquido: boolean }) {
  const unidades: UnidadeApresentacao[] = liquido ? ["unidade", "caixa", "ml", "litro", "dose"] : ["unidade", "caixa"];
  const atualizar = (index: number, patch: Partial<ApresentacaoFormValue>) => onChange(value.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <div className="space-y-2">
    <div className="flex items-center justify-between"><span className="text-sm font-medium">Apresentações</span><Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { nome: "", unidade: "unidade", fatorBase: 1, ativo: true }])}>Adicionar</Button></div>
    {value.map((item, index) => <div key={item.id ?? `novo-${index}`} className="grid grid-cols-[1fr_92px_80px_auto] gap-2 items-center">
      <Input aria-label={`Nome da apresentação ${index + 1}`} placeholder="Nome" value={item.nome} onChange={(e) => atualizar(index, { nome: e.target.value })} />
      <select aria-label={`Unidade da apresentação ${index + 1}`} className="h-9 rounded-md border border-border bg-surface px-2 text-sm" value={item.unidade} onChange={(e) => atualizar(index, { unidade: e.target.value as UnidadeApresentacao, fatorBase: e.target.value === "litro" ? 1000 : ["ml", "unidade"].includes(e.target.value) ? 1 : item.fatorBase })}>{unidades.map((u) => <option key={u} value={u}>{u}</option>)}</select>
      <Input aria-label={`Fator da apresentação ${index + 1}`} type="number" min="1" step="1" value={item.fatorBase} disabled={["ml", "litro", "unidade"].includes(item.unidade)} onChange={(e) => atualizar(index, { fatorBase: Number(e.target.value) })} />
      <button type="button" className="text-xs text-danger" onClick={() => onChange(value.filter((_, i) => i !== index))}>Remover</button>
    </div>)}
    <p className="text-xs text-text-muted">Caixa = unidades fechadas; ml, litro e dose = volume aberto.</p>
  </div>;
}
