"use client";

import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ConfirmacaoEstoque } from "@/lib/domain/inventory";

function chave(c: ConfirmacaoEstoque) { return c.tipo === "abrir_embalagem" ? `abrir:${c.produtoId}:${c.quantidadeEmbalagens}` : `negativo:${c.produtoId}:${c.tipoSaldo}:${c.deficitBase}`; }

export function StockConfirmationModal({ open, confirmacoes, nomes = {}, onDismiss, onConfirm, pending = false, disabled = false }: {
  open: boolean; confirmacoes: ConfirmacaoEstoque[]; nomes?: Record<number, string>; onDismiss: () => void; onConfirm: (confirmacoes: ConfirmacaoEstoque[]) => void; pending?: boolean; disabled?: boolean;
}) {
  const todas = useMemo(() => new Set(confirmacoes.map(chave)), [confirmacoes]);
  const [aceitas, setAceitas] = useState<Set<string>>(new Set());
  const [nomesResolvidos, setNomesResolvidos] = useState<Record<number, string>>(nomes);
  useEffect(() => { if (open) setAceitas(new Set()); }, [open, confirmacoes]);
  useEffect(() => {
    let ativo = true;
    setNomesResolvidos(nomes);
    if (!open) return () => { ativo = false; };
    const idsSemNome = [...new Set(confirmacoes.map((confirmacao) => confirmacao.produtoId))].filter((id) => !nomes[id]);
    if (!idsSemNome.length) return () => { ativo = false; };
    void Promise.all(idsSemNome.map(async (id) => {
      const resposta = await fetch(`/api/produtos/${id}`);
      if (!resposta.ok) return null;
      const corpo = await resposta.json() as { data?: { nome?: string } };
      return corpo.data?.nome ? [id, corpo.data.nome] as const : null;
    })).then((resultados) => {
      if (!ativo) return;
      setNomesResolvidos((atuais) => ({ ...atuais, ...Object.fromEntries(resultados.filter((resultado): resultado is readonly [number, string] => resultado !== null)) }));
    }).catch(() => undefined);
    return () => { ativo = false; };
  }, [open, confirmacoes, nomes]);
  const completas = aceitas.size === todas.size && [...todas].every((item) => aceitas.has(item));
  return <Dialog open={open} onOpenChange={(v) => !v && onDismiss()}><DialogContent>
    <DialogHeader><DialogTitle>Confirmar movimentação de estoque</DialogTitle><DialogDescription>Nenhuma alteração foi gravada. Confira e aceite cada aviso para reenviar a mesma operação.</DialogDescription></DialogHeader>
    <div className="space-y-2 max-h-[50vh] overflow-y-auto">{confirmacoes.map((c) => { const id = chave(c); const nome = nomesResolvidos[c.produtoId] || "Carregando produto..."; return <label key={id} className="flex gap-3 rounded-xl border border-border bg-surface p-3 text-sm">
      <input type="checkbox" checked={aceitas.has(id)} onChange={(e) => setAceitas((atual) => { const novo = new Set(atual); e.target.checked ? novo.add(id) : novo.delete(id); return novo; })} />
      <span>{c.tipo === "abrir_embalagem" ? <>Abrir <strong>{c.quantidadeEmbalagens} {c.quantidadeEmbalagens === 1 ? "garrafa" : "garrafas"}</strong> de <strong>{nome}</strong>.</> : <>Permitir saldo negativo de <strong>{nome}</strong>: déficit projetado de <strong>{c.deficitBase}{c.tipoSaldo === "volume_aberto_ml" ? " ml" : " unidade(s)"}</strong>.</>}</span>
    </label>; })}</div>
    <DialogFooter><Button variant="outline" onClick={onDismiss}>Agora não</Button><Button disabled={!completas || pending || disabled} onClick={() => onConfirm(confirmacoes)}>Confirmar e reenviar</Button></DialogFooter>
  </DialogContent></Dialog>;
}
