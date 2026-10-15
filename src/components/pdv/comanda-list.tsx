"use client";

import { useMemo, useState } from "react";
import { Phone, Search, ShoppingBag, Wine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { filtrarComandasAbertas } from "@/lib/comandas-list-state";
import { formatCurrency, formatDateShort, formatTime } from "@/lib/utils";
import type { ComandaAPI } from "@/types";

interface ComandaListProps {
  comandas: ComandaAPI[];
  onSelect: (comanda: ComandaAPI) => void;
  isLoading?: boolean;
  onNew: () => void;
}

function quantidadeItens(comanda: ComandaAPI) {
  return comanda.itens.reduce((total, item) => total + item.quantidade, 0);
}

function nomeCliente(comanda: ComandaAPI) {
  return comanda.cliente?.nome || comanda.identificador;
}

export function ComandaList({ comandas, onSelect, isLoading, onNew }: ComandaListProps) {
  const [busca, setBusca] = useState("");
  const filtradas = useMemo(() => filtrarComandasAbertas(comandas, busca), [busca, comandas]);
  const buscando = busca.trim().length > 0;

  return <section className="flex h-full min-h-0 flex-col" aria-label="Comandas abertas">
    <div className="shrink-0 border-b border-border bg-surface px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-text-primary">Comandas abertas <span className="ml-1 rounded-full bg-gold/15 px-2 py-0.5 text-xs font-semibold text-gold">{comandas.length}</span></p>
        <p className="text-xs text-text-muted">Todas as comandas em atendimento</p>
      </div>
      <div className="relative mt-3 max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
        <Input value={busca} onChange={(event) => setBusca(event.target.value)} className="h-10 pl-9" placeholder="Buscar por nome ou telefone..." aria-label="Buscar comandas por nome ou telefone" />
      </div>
    </div>

    <ScrollArea className="min-h-0 flex-1">
      <div className="p-3 sm:p-5">
        {isLoading ? <div className="space-y-2">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-16 animate-pulse rounded-lg border border-border bg-surface-elevated" />)}</div>
          : filtradas.length === 0 ? <div className="flex min-h-72 flex-col items-center justify-center px-4 text-center"><Wine className="mb-3 size-9 text-gold/35" aria-hidden="true" /><p className="text-sm font-medium text-text-secondary">{buscando ? "Nenhuma comanda encontrada" : "Nenhuma comanda aberta"}</p><p className="mt-1 max-w-sm text-xs text-text-muted">{buscando ? "Tente outro nome ou telefone." : "Abra uma nova comanda para iniciar um atendimento."}</p>{!buscando && <Button className="mt-4" size="sm" onClick={onNew}>Nova comanda</Button>}</div>
          : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {filtradas.map((comanda) => <button key={comanda.id} type="button" onClick={() => onSelect(comanda)} className="flex min-h-44 flex-col rounded-xl border border-border bg-surface-elevated p-4 text-left transition-colors hover:border-gold/30 hover:bg-surface-hover/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background" aria-label={`Abrir comanda de ${nomeCliente(comanda)}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-text-primary">{nomeCliente(comanda)}</h2>
                  {nomeCliente(comanda) !== comanda.identificador && <p className="mt-0.5 truncate text-xs text-text-muted">{comanda.identificador}</p>}
                  {comanda.cliente?.telefone && <p className="mt-2 flex items-center gap-1 text-xs text-text-muted"><Phone className="size-3 shrink-0" aria-hidden="true" />{comanda.cliente.telefone}</p>}
                </div>
                <p className="shrink-0 font-mono text-lg font-bold text-gold">{formatCurrency(comanda.total)}</p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-text-muted">
                <span>{formatDateShort(comanda.createdAt)} · {formatTime(comanda.createdAt)}</span>
                <span className="flex shrink-0 items-center gap-1"><ShoppingBag className="size-3" aria-hidden="true" />{quantidadeItens(comanda)} {quantidadeItens(comanda) === 1 ? "item" : "itens"}</span>
              </div>
            </button>)}
          </div>}
      </div>
    </ScrollArea>
  </section>;
}
