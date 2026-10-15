"use client";

import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProdutos } from "@/hooks/use-produtos";
import { useCreatePromocao, useUpdatePromocao } from "@/hooks/use-promocoes";
import type { PromocaoAPI } from "@/hooks/use-promocoes";
import { toast } from "sonner";
import { formatCurrency, cn } from "@/lib/utils";
import { Tag, Percent, DollarSign, Clock, Calendar, Package, AlertCircle, Check } from "lucide-react";
import { formatDateLocal } from "@/lib/services/promotion-service";

const schema = z.object({
  nome: z.string().min(2, "Nome mínimo: 2 caracteres"),
  tipo: z.enum(["valor", "percentual"]),
  valor: z.coerce.number().positive("Valor deve ser positivo"),
  dataInicio: z.string().min(1, "Data início obrigatória"),
  dataFim: z.string().min(1, "Data fim obrigatória"),
  horaInicio: z.string().optional().or(z.literal("")),
  horaFim: z.string().optional().or(z.literal("")),
  ativo: z.boolean(),
  produtoIds: z.array(z.number()).min(1, "Selecione ao menos 1 produto"),
});

type FormValues = z.infer<typeof schema>;

interface PromotionFormProps {
  open: boolean;
  onClose: () => void;
  promocao?: PromocaoAPI | null;
}

export function PromotionForm({ open, onClose, promocao }: PromotionFormProps) {
  const isEditing = !!promocao;
  const createMutation = useCreatePromocao();
  const updateMutation = useUpdatePromocao();
  const { data: produtos = [] } = useProdutos({});

  const today = formatDateLocal(new Date());

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      nome: "",
      tipo: "percentual",
      valor: 0,
      dataInicio: today,
      dataFim: today,
      horaInicio: "",
      horaFim: "",
      ativo: true,
      produtoIds: [],
    },
  });

  const tipo = watch("tipo");
  const produtoIds = watch("produtoIds");

  useEffect(() => {
    if (open) {
      if (promocao) {
        reset({
          nome: promocao.nome,
          tipo: promocao.tipo,
          valor: promocao.valor,
          dataInicio: promocao.dataInicio,
          dataFim: promocao.dataFim,
          horaInicio: promocao.horaInicio ?? "",
          horaFim: promocao.horaFim ?? "",
          ativo: promocao.ativo,
          produtoIds: promocao.produtoIds,
        });
      } else {
        reset({
          nome: "",
          tipo: "percentual",
          valor: 0,
          dataInicio: today,
          dataFim: today,
          horaInicio: "",
          horaFim: "",
          ativo: true,
          produtoIds: [],
        });
      }
    }
  }, [open, promocao, reset, today]);

  const toggleProduto = (id: number) => {
    const atual = watch("produtoIds");
    if (atual.includes(id)) {
      setValue("produtoIds", atual.filter((p) => p !== id), { shouldValidate: true });
    } else {
      setValue("produtoIds", [...atual, id], { shouldValidate: true });
    }
  };

  const onSubmit = async (values: FormValues) => {
    try {
      const payload = {
        ...values,
        horaInicio: values.horaInicio || null,
        horaFim: values.horaFim || null,
      };

      if (isEditing) {
        await updateMutation.mutateAsync({ id: promocao.id, data: payload });
        toast.success("Promoção atualizada!");
      } else {
        await createMutation.mutateAsync(payload);
        toast.success("Promoção criada!");
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar promoção");
    }
  };

  const isLoading = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-gold" />
            <span className="gold-text" style={{ fontFamily: "'Playfair Display', serif" }}>
              {isEditing ? "Editar Promoção" : "Nova Promoção"}
            </span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Nome */}
          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome da promoção *</Label>
            <Input
              id="nome"
              placeholder="Ex: Happy Hour, Promoção de Fim de Semana..."
              {...register("nome")}
              autoFocus
            />
            {errors.nome && <p className="text-danger text-xs">{errors.nome.message}</p>}
          </div>

          {/* Tipo + valor */}
          <div className="space-y-1.5">
            <Label>Tipo e valor do desconto *</Label>
            <div className="grid grid-cols-2 gap-2 mb-2">
              {(["percentual", "valor"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setValue("tipo", t)}
                  className={cn(
                    "flex items-center justify-center gap-2 py-2.5 rounded-lg border text-sm font-medium transition-all",
                    tipo === t
                      ? "bg-gold/10 border-gold/40 text-gold"
                      : "border-border text-text-muted hover:border-gold/20"
                  )}
                >
                  {t === "percentual" ? <Percent className="w-4 h-4" /> : <DollarSign className="w-4 h-4" />}
                  {t === "percentual" ? "Percentual (%)" : "Valor fixo (R$)"}
                </button>
              ))}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm pointer-events-none">
                {tipo === "percentual" ? "%" : "R$"}
              </span>
              <Input
                type="number"
                step={tipo === "percentual" ? "0.5" : "0.01"}
                min={0}
                max={tipo === "percentual" ? 100 : undefined}
                className="pl-9"
                placeholder={tipo === "percentual" ? "Ex: 10" : "Ex: 5,00"}
                {...register("valor")}
              />
            </div>
            {errors.valor && <p className="text-danger text-xs">{errors.valor.message}</p>}
          </div>

          {/* Datas */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Período de validade *
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-text-muted text-xs mb-1">Início</p>
                <Input type="date" {...register("dataInicio")} className="[color-scheme:dark]" />
                {errors.dataInicio && <p className="text-danger text-xs mt-1">{errors.dataInicio.message}</p>}
              </div>
              <div>
                <p className="text-text-muted text-xs mb-1">Fim</p>
                <Input type="date" {...register("dataFim")} className="[color-scheme:dark]" />
                {errors.dataFim && <p className="text-danger text-xs mt-1">{errors.dataFim.message}</p>}
              </div>
            </div>
          </div>

          {/* Horários (opcionais) */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Horário restrito
              <span className="text-text-muted text-[11px] font-normal">(opcional — se vazio, vale o dia todo)</span>
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-text-muted text-xs mb-1">Das</p>
                <Input type="time" {...register("horaInicio")} className="[color-scheme:dark]" />
              </div>
              <div>
                <p className="text-text-muted text-xs mb-1">Até</p>
                <Input type="time" {...register("horaFim")} className="[color-scheme:dark]" />
              </div>
            </div>
          </div>

          {/* Produtos */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5" />
              Produtos participantes *
            </Label>
            {errors.produtoIds && (
              <div className="flex items-center gap-1.5 text-danger text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.produtoIds.message}
              </div>
            )}
            <div className="max-h-[200px] overflow-y-auto border border-border rounded-xl p-2 space-y-1">
              {produtos.length === 0 ? (
                <p className="text-text-muted text-sm text-center py-4">Nenhum produto cadastrado</p>
              ) : (
                produtos.map((prod) => {
                  const selecionado = produtoIds.includes(prod.id);
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => toggleProduto(prod.id)}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-all",
                        selecionado
                          ? "bg-gold/10 border border-gold/30 text-gold"
                          : "hover:bg-surface-hover border border-transparent text-text-secondary"
                      )}
                    >
                      <span className="text-left truncate">{prod.nome}</span>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <span className={cn("font-mono text-xs", selecionado ? "text-gold" : "text-text-muted")}>
                          {formatCurrency(prod.preco)}
                        </span>
                        <div className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center transition-all",
                          selecionado ? "bg-gold border-gold" : "border-border"
                        )}>
                          {selecionado && <Check className="size-3 text-background" aria-label="Produto selecionado" />}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
            {produtoIds.length > 0 && (
              <p className="text-text-muted text-xs">{produtoIds.length} produto(s) selecionado(s)</p>
            )}
          </div>

          {/* Status ativo */}
          <div className="flex items-center justify-between px-3 py-2.5 bg-surface-elevated border border-border rounded-lg">
            <div>
              <p className="text-text-primary text-sm font-medium">Promoção ativa</p>
              <p className="text-text-muted text-xs">Se desativada, não será aplicada mesmo dentro do período</p>
            </div>
            <Controller
              name="ativo"
              control={control}
              render={({ field }) => (
                <button
                  type="button"
                  onClick={() => field.onChange(!field.value)}
                  className={cn(
                    "w-11 h-6 rounded-full transition-all relative",
                    field.value ? "bg-success" : "bg-border"
                  )}
                >
                  <span className={cn(
                    "absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all",
                    field.value ? "left-5" : "left-0.5"
                  )} />
                </button>
              )}
            />
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading} className="gap-1.5">
              {isLoading && <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />}
              {isEditing ? "Salvar alterações" : "Criar promoção"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
