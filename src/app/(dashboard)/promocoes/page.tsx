"use client";

import { useState } from "react";
import { usePromocoes, useUpdatePromocao, useDeletePromocao } from "@/hooks/use-promocoes";
import type { PromocaoAPI } from "@/hooks/use-promocoes";
import { PromotionForm } from "@/components/pdv/promotion-form";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Tag, Plus, RefreshCw, Pencil, Trash2, Clock,
  Calendar, Package, Percent, DollarSign, Power,
  Flame, CheckCircle, XCircle,
} from "lucide-react";
import { formatCurrency, cn } from "@/lib/utils";
import { isPromocaoValida } from "@/lib/services/promotion-service";
import { toast } from "sonner";

export default function PromocoesPage() {
  const { data: promocoes = [], isLoading, refetch, isFetching } = usePromocoes();
  const updateMutation = useUpdatePromocao();
  const deleteMutation = useDeletePromocao();
  const [showForm, setShowForm] = useState(false);
  const [editando, setEditando] = useState<PromocaoAPI | null>(null);

  const handleToggleAtivo = async (p: PromocaoAPI) => {
    try {
      await updateMutation.mutateAsync({ id: p.id, data: { ativo: !p.ativo } });
      toast.success(p.ativo ? "Promoção desativada" : "Promoção ativada");
    } catch {
      toast.error("Erro ao alterar status");
    }
  };

  const handleDelete = async (id: number, nome: string) => {
    try {
      await deleteMutation.mutateAsync(id);
      toast.success(`"${nome}" removida`);
    } catch {
      toast.error("Erro ao remover promoção");
    }
  };

  const handleEdit = (p: PromocaoAPI) => {
    setEditando(p);
    setShowForm(true);
  };

  const handleClose = () => {
    setShowForm(false);
    setEditando(null);
  };

  const agora = new Date();
  const ativasAgora = promocoes.filter(
    (p) => p.ativo && isPromocaoValida({ ...p, horaInicio: p.horaInicio ?? null, horaFim: p.horaFim ?? null }, agora)
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="px-5 py-3 border-b border-border shrink-0 bg-surface">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Tag className="w-4 h-4 text-gold" />
            <h1 className="text-text-primary font-semibold text-sm">Promoções</h1>
            <span className="text-text-muted text-xs bg-surface-elevated border border-border px-2 py-0.5 rounded-full">
              {promocoes.length} cadastradas
            </span>
            {ativasAgora.length > 0 && (
              <span className="text-[11px] bg-success/10 border border-success/30 text-success px-2 py-0.5 rounded-full flex items-center gap-1">
                <Flame className="w-3 h-3" />
                {ativasAgora.length} ativa{ativasAgora.length > 1 ? "s" : ""} agora
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
            </Button>
            <Button size="sm" onClick={() => setShowForm(true)} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Nova Promoção
            </Button>
          </div>
        </div>
      </header>

      <ScrollArea className="flex-1">
        <div className="p-4">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 rounded-xl bg-surface-elevated border border-border shimmer-bg" />
              ))}
            </div>
          ) : promocoes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-gold/5 border border-gold/10 flex items-center justify-center">
                <Tag className="w-7 h-7 text-gold/30" />
              </div>
              <div>
                <p className="text-text-secondary text-sm font-medium">Nenhuma promoção cadastrada</p>
                <p className="text-text-muted text-xs mt-1">Crie promoções para aplicar automaticamente no PDV</p>
              </div>
              <Button onClick={() => setShowForm(true)} size="sm" className="gap-1.5 mt-1">
                <Plus className="w-3.5 h-3.5" />
                Criar primeira promoção
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {promocoes.map((p, i) => {
                const ativaAgora = p.ativo && isPromocaoValida(
                  { ...p, horaInicio: p.horaInicio ?? null, horaFim: p.horaFim ?? null },
                  agora
                );

                return (
                  <div
                    key={p.id}
                    className={cn(
                      "bg-surface-elevated border rounded-xl p-4 transition-all animate-fade-in",
                      ativaAgora ? "border-success/30 shadow-[0_0_12px_rgba(76,175,125,0.08)]" : "border-border",
                      !p.ativo && "opacity-60"
                    )}
                    style={{ animationDelay: `${i * 30}ms` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      {/* Info principal */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                          <h3 className="font-bold text-text-primary" style={{ fontFamily: "'Playfair Display', serif" }}>
                            {p.nome}
                          </h3>
                          {/* Badge de tipo */}
                          <span className={cn(
                            "text-[10px] px-2 py-0.5 rounded-full border font-medium flex items-center gap-0.5",
                            p.tipo === "percentual"
                              ? "text-purple-400 border-purple-400/30 bg-purple-400/10"
                              : "text-emerald-400 border-emerald-400/30 bg-emerald-400/10"
                          )}>
                            {p.tipo === "percentual"
                              ? <><Percent className="w-2.5 h-2.5" /> {p.valor}% off</>
                              : <><DollarSign className="w-2.5 h-2.5" /> -{formatCurrency(p.valor)}</>
                            }
                          </span>
                          {/* Status */}
                          {ativaAgora ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full border text-success border-success/30 bg-success/8 flex items-center gap-0.5 font-medium">
                              <Flame className="w-2.5 h-2.5" /> Ativa agora
                            </span>
                          ) : p.ativo ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full border text-text-muted border-border bg-surface flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" /> Agendada
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded-full border text-text-muted border-border bg-surface flex items-center gap-0.5">
                              <XCircle className="w-2.5 h-2.5" /> Inativa
                            </span>
                          )}
                        </div>

                        {/* Período */}
                        <div className="flex items-center gap-3 text-xs text-text-muted flex-wrap">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {p.dataInicio} → {p.dataFim}
                          </span>
                          {p.horaInicio && p.horaFim && (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {p.horaInicio} → {p.horaFim}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Package className="w-3 h-3" />
                            {p.produtoIds.length} produto(s)
                          </span>
                        </div>

                        {/* Produtos em chips */}
                        {p.produtos && p.produtos.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {p.produtos.slice(0, 4).map((prod) => (
                              <span
                                key={prod.id}
                                className="text-[11px] px-2 py-0.5 bg-surface border border-border rounded-full text-text-muted truncate max-w-[140px]"
                              >
                                {prod.nome}
                              </span>
                            ))}
                            {p.produtos.length > 4 && (
                              <span className="text-[11px] px-2 py-0.5 bg-surface border border-border rounded-full text-text-muted">
                                +{p.produtos.length - 4} mais
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Ações */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Toggle ativo */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleToggleAtivo(p)}
                          disabled={updateMutation.isPending}
                          title={p.ativo ? "Desativar" : "Ativar"}
                          className={p.ativo ? "text-success hover:text-success hover:bg-success/10" : "text-text-muted hover:text-success hover:bg-success/10"}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => handleEdit(p)} title="Editar">
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon-sm" className="text-danger hover:text-danger hover:bg-danger/10" title="Remover">
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Remover promoção?</AlertDialogTitle>
                              <AlertDialogDescription>
                                A promoção <strong className="text-text-primary">"{p.nome}"</strong> será removida permanentemente.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-danger/10 text-danger border border-danger/20 hover:bg-danger/20"
                                onClick={() => handleDelete(p.id, p.nome)}
                              >
                                Remover
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>

      <PromotionForm open={showForm} onClose={handleClose} promocao={editando} />
    </div>
  );
}
