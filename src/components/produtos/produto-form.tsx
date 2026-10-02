"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateProduto, useUpdateProduto } from "@/hooks/use-produtos";
import { toast } from "sonner";
import type { ProdutoAPI as Produto } from "@/types";
import { getCategoriaLabel } from "@/lib/utils";
import { PresentationForm, type ApresentacaoFormValue } from "@/components/estoque/presentation-form";
import { TechnicalSheetForm } from "@/components/estoque/technical-sheet-form";
import { apresentacoesEditaveis } from "@/lib/services/catalog-validation";

const schema = z.object({
  nome: z.string().min(2, "Mínimo 2 caracteres"),
  preco: z.coerce.number().positive("Preço deve ser positivo"),
  codigoBarras: z.string().optional().or(z.literal("")),
  categoria: z.enum(["cerveja", "copao", "combo", "bebida", "outro"]),
  marca: z.string().optional(),
  tipoEstoque: z.enum(["sem_controle", "unidade", "liquido", "preparado"]),
  conteudoEmbalagemMl: z.number().int().positive().nullable(),
  volumeDoseMl: z.number().int().positive().nullable(),
});

type FormValues = z.infer<typeof schema>;

interface ProdutoFormProps {
  open: boolean;
  onClose: () => void;
  produto?: Produto | null;
  defaultBarcode?: string;
  onSuccess?: (produto: Produto) => void;
}

export function ProdutoForm({
  open,
  onClose,
  produto,
  defaultBarcode,
  onSuccess,
}: ProdutoFormProps) {
  const createMutation = useCreateProduto();
  const updateMutation = useUpdateProduto();
  const isEditing = !!produto;
  const [apresentacoes, setApresentacoes] = useState<ApresentacaoFormValue[]>([]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      nome: "",
      preco: 0,
      codigoBarras: "",
      categoria: "outro",
      marca: "",
      tipoEstoque: "sem_controle",
      conteudoEmbalagemMl: null,
      volumeDoseMl: null,
    },
  });

  const categoria = watch("categoria");
  const tipoEstoque = watch("tipoEstoque");
  const alterarTipoEstoque = (valor: FormValues["tipoEstoque"]) => {
    setValue("tipoEstoque", valor);
    setApresentacoes((atuais) => {
      if (valor === "preparado" || valor === "sem_controle") return [];
      const compativeis = valor === "unidade" ? atuais.filter((a) => a.unidade === "unidade" || a.unidade === "caixa") : atuais;
      return compativeis.length ? compativeis : [{ nome: valor === "liquido" ? "Garrafa" : "Unidade", unidade: "unidade", fatorBase: 1, ativo: true }];
    });
  };

  useEffect(() => {
    if (open) {
      if (produto) {
        reset({
          nome: produto.nome,
          preco: produto.preco,
          codigoBarras: produto.codigoBarras || "",
          categoria: produto.categoria,
          marca: produto.marca || "",
          tipoEstoque: produto.tipoEstoque,
          conteudoEmbalagemMl: produto.conteudoEmbalagemMl,
          volumeDoseMl: produto.volumeDoseMl,
        });
        setApresentacoes(apresentacoesEditaveis(produto.apresentacoes ?? []).map((a) => ({ id: a.id, nome: a.nome, unidade: a.unidade, fatorBase: a.fatorBase, precoCentavos: a.precoCentavos, ativo: true })));
      } else {
        reset({
          nome: "",
          preco: 0,
          codigoBarras: defaultBarcode || "",
          categoria: "outro",
          marca: "",
          tipoEstoque: "sem_controle",
          conteudoEmbalagemMl: null,
          volumeDoseMl: null,
        });
        setApresentacoes([]);
      }
    }
  }, [open, produto, defaultBarcode, reset]);

  const onSubmit = async (values: FormValues) => {
    try {
      const data = {
        nome: values.nome,
        preco: values.preco,
        codigoBarras: values.codigoBarras || undefined,
        categoria: values.categoria,
        marca: values.marca?.trim() || null,
        tipoEstoque: values.tipoEstoque,
        conteudoEmbalagemMl: values.tipoEstoque === "liquido" ? values.conteudoEmbalagemMl : null,
        volumeDoseMl: values.tipoEstoque === "liquido" ? values.volumeDoseMl : null,
        apresentacoes: values.tipoEstoque === "unidade" || values.tipoEstoque === "liquido" ? apresentacoes : [],
      };

      if (isEditing) {
        const updated = await updateMutation.mutateAsync({
          id: produto.id,
          data,
        });
        toast.success("Produto atualizado!");
        onSuccess?.(updated);
      } else {
        const created = await createMutation.mutateAsync(data);
        toast.success("Produto cadastrado!");
        onSuccess?.(created);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar produto");
    }
  };

  const isLoading = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="gold-text" style={{ fontFamily: "'Playfair Display', serif" }}>
            {isEditing ? "Editar Produto" : "Novo Produto"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Nome */}
          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome do produto *</Label>
            <Input
              id="nome"
              placeholder="Ex: Cerveja Heineken 600ml"
              {...register("nome")}
              autoFocus
            />
            {errors.nome && (
              <p className="text-danger text-xs">{errors.nome.message}</p>
            )}
          </div>

          {/* Preço + Categoria */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="preco">Preço (R$) *</Label>
              <Input
                id="preco"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                {...register("preco")}
              />
              {errors.preco && (
                <p className="text-danger text-xs">{errors.preco.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Categoria *</Label>
              <Select
                value={categoria}
                onValueChange={(v) => setValue("categoria", v as any)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Categoria" />
                </SelectTrigger>
                <SelectContent>
                  {["cerveja", "copao", "combo", "bebida", "outro"].map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {getCategoriaLabel(cat)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Código de barras */}
          <div className="space-y-1.5">
            <Label htmlFor="codigoBarras">Código de barras</Label>
            <Input
              id="codigoBarras"
              placeholder="Ex: 7896045500073"
              {...register("codigoBarras")}
            />
            <p className="text-text-muted text-xs">
              Opcional. Permite adicionar por leitor.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="marca">Marca</Label><Input id="marca" placeholder="Marca" {...register("marca")} /></div>
            <div className="space-y-1.5"><Label>Controle de estoque</Label><Select value={tipoEstoque} onValueChange={(v) => alterarTipoEstoque(v as FormValues["tipoEstoque"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="sem_controle">Sem controle</SelectItem><SelectItem value="unidade">Unidade</SelectItem><SelectItem value="liquido">Líquido</SelectItem><SelectItem value="preparado">Preparado</SelectItem></SelectContent></Select></div>
          </div>
          {tipoEstoque === "liquido" && <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="conteudoEmbalagemMl">Embalagem (ml) *</Label><Input id="conteudoEmbalagemMl" type="number" min="1" step="1" {...register("conteudoEmbalagemMl", { setValueAs: (v) => v === "" ? null : Number(v) })} />{errors.conteudoEmbalagemMl && <p className="text-danger text-xs">{errors.conteudoEmbalagemMl.message}</p>}</div>
            <div className="space-y-1.5"><Label htmlFor="volumeDoseMl">Dose (ml)</Label><Input id="volumeDoseMl" type="number" min="1" step="1" {...register("volumeDoseMl", { setValueAs: (v) => v === "" ? null : Number(v) })} />{errors.volumeDoseMl && <p className="text-danger text-xs">{errors.volumeDoseMl.message}</p>}</div>
          </div>}
          {tipoEstoque !== "sem_controle" && tipoEstoque !== "preparado" && <PresentationForm value={apresentacoes} onChange={setApresentacoes} liquido={tipoEstoque === "liquido"} precoBase={Number(watch("preco")) || 0} />}
          {tipoEstoque === "preparado" && produto && <TechnicalSheetForm produtoId={produto.id} />}
          {tipoEstoque === "preparado" && !produto && <p className="text-xs text-text-muted">Salve o produto e abra a edição para cadastrar a ficha técnica.</p>}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (
                <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
              ) : null}
              {isEditing ? "Salvar alterações" : "Cadastrar produto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
