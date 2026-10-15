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
import { cn, getCategoriaLabel } from "@/lib/utils";
import { PresentationForm, type ApresentacaoFormValue } from "@/components/estoque/presentation-form";
import { TechnicalSheetForm } from "@/components/estoque/technical-sheet-form";
import { apresentacoesEditaveis } from "@/lib/services/catalog-validation";
import { estoqueMinimoSchema } from "@/lib/domain/stock-status";

const schema = z.object({
  nome: z.string().min(2, "Mínimo 2 caracteres"),
  preco: z.coerce.number().positive("Preço deve ser positivo"),
  custo: z.number().nonnegative("Preço de custo não pode ser negativo").nullable(),
  codigoBarras: z.string().optional().or(z.literal("")),
  categoria: z.enum(["cerveja", "copao", "combo", "bebida", "outro"]),
  marca: z.string().optional(),
  tipoEstoque: z.enum(["sem_controle", "unidade", "liquido", "preparado"]),
  conteudoEmbalagemMl: z.number().int().positive().nullable(),
  volumeDoseMl: z.number().int().positive().nullable(),
  estoqueMinimo: estoqueMinimoSchema,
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
  const [produtoCriado, setProdutoCriado] = useState<Produto | null>(null);
  const produtoAtual = produto ?? produtoCriado;
  const isEditing = !!produtoAtual;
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
      custo: null,
      codigoBarras: "",
      categoria: "outro",
      marca: "",
      tipoEstoque: "sem_controle",
      conteudoEmbalagemMl: null,
      volumeDoseMl: null,
      estoqueMinimo: 0,
    },
  });

  const categoria = watch("categoria");
  const tipoEstoque = watch("tipoEstoque");
  const fecharModal = () => { setProdutoCriado(null); onClose(); };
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
        setProdutoCriado(null);
        reset({
          nome: produto.nome,
          preco: produto.preco,
          custo: produto.custoCentavos === null ? null : produto.custoCentavos / 100,
          codigoBarras: produto.codigoBarras || "",
          categoria: produto.categoria,
          marca: produto.marca || "",
          tipoEstoque: produto.categoria === "copao" ? "preparado" : produto.tipoEstoque,
          conteudoEmbalagemMl: produto.categoria === "copao" ? null : produto.conteudoEmbalagemMl,
          volumeDoseMl: produto.categoria === "copao" ? null : produto.volumeDoseMl,
          estoqueMinimo: produto.categoria === "copao" ? 0 : produto.estoqueMinimo ?? 0,
        });
        setApresentacoes(produto.categoria === "copao" ? [] : apresentacoesEditaveis(produto.apresentacoes ?? []).map((a) => ({ id: a.id, nome: a.nome, unidade: a.unidade, fatorBase: a.fatorBase, precoCentavos: a.precoCentavos, ativo: true })));
      } else if (!produtoCriado) {
        reset({
          nome: "",
          preco: 0,
          custo: null,
          codigoBarras: defaultBarcode || "",
          categoria: "outro",
          marca: "",
          tipoEstoque: "sem_controle",
          conteudoEmbalagemMl: null,
          volumeDoseMl: null,
          estoqueMinimo: 0,
        });
        setApresentacoes([]);
      }
    }
  }, [open, produto, produtoCriado, defaultBarcode, reset]);

  const onSubmit = async (values: FormValues) => {
    try {
      const data = {
        nome: values.nome,
        preco: values.preco,
        custoCentavos: values.custo === null ? null : Math.round(values.custo * 100),
        codigoBarras: values.codigoBarras || undefined,
        categoria: values.categoria,
        marca: values.marca?.trim() || null,
        tipoEstoque: values.categoria === "copao" ? "preparado" : values.tipoEstoque,
        conteudoEmbalagemMl: values.categoria !== "copao" && values.tipoEstoque === "liquido" ? values.conteudoEmbalagemMl : null,
        volumeDoseMl: values.categoria !== "copao" && values.tipoEstoque === "liquido" ? values.volumeDoseMl : null,
        estoqueMinimo: values.categoria !== "copao" && (values.tipoEstoque === "unidade" || values.tipoEstoque === "liquido") ? values.estoqueMinimo : 0,
        apresentacoes: values.categoria !== "copao" && (values.tipoEstoque === "unidade" || values.tipoEstoque === "liquido") ? apresentacoes : [],
      };

      if (isEditing) {
        const updated = await updateMutation.mutateAsync({
          id: produtoAtual!.id,
          data,
        });
        toast.success("Produto atualizado!");
        onSuccess?.(updated);
      } else {
        const created = await createMutation.mutateAsync(data);
        toast.success("Produto cadastrado!");
        onSuccess?.(created);
        if (values.categoria === "copao" || values.tipoEstoque === "preparado") { setProdutoCriado(created); return; }
      }
      fecharModal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar produto");
    }
  };

  const isLoading = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && fecharModal()}>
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
          <div className={cn("grid gap-3", categoria === "copao" || tipoEstoque === "preparado" ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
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

            {categoria !== "copao" && tipoEstoque !== "preparado" && <div className="space-y-1.5">
              <Label htmlFor="custo">Preço de custo (R$)</Label>
              <Input
                id="custo"
                type="number"
                step="0.01"
                min="0"
                placeholder="Opcional"
                {...register("custo", { setValueAs: (value) => value === "" ? null : Number(value) })}
              />
              <p className="text-text-muted text-xs">Referência por unidade ou embalagem. Compras registradas têm prioridade.</p>
              {errors.custo && <p className="text-danger text-xs">{errors.custo.message}</p>}
            </div>}

            <div className="space-y-1.5">
              <Label>Categoria *</Label>
              <Select
                value={categoria}
                onValueChange={(v) => { setValue("categoria", v as FormValues["categoria"]); if (v === "copao") alterarTipoEstoque("preparado"); }}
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

          <div className="space-y-1.5"><Label htmlFor="marca">Marca</Label><Input id="marca" placeholder="Marca" {...register("marca")} /></div>
          {categoria === "copao" ? <div className="rounded-lg border border-gold/40 bg-gold/10 p-3"><p className="text-sm font-medium text-text-primary">Copão é uma receita pronta</p><p className="mt-1 text-xs text-text-muted">O preço acima é o preço de venda do copão. Na próxima etapa, monte a receita com os ml das bebidas e as unidades de gelo; não há doses ou formas de venda para o copão.</p></div> : <fieldset className="space-y-2"><legend className="text-sm font-medium text-text-primary">Como este produto baixa do estoque?</legend><div className="grid gap-2 sm:grid-cols-2">{[
            ["sem_controle", "Não controlar estoque", "Venda sem alterar saldo."],
            ["unidade", "Produto fechado", "Baixa garrafas, latas, caixas ou unidades."],
            ["liquido", "Bebida servida em ml", "Baixa doses de garrafas abertas."],
            ["preparado", "Receita pronta", "Copão, drink ou combo baixa os ingredientes."],
          ].map(([valor, titulo, descricao]) => <button key={valor} type="button" onClick={() => alterarTipoEstoque(valor as FormValues["tipoEstoque"])} className={cn("rounded-lg border p-3 text-left transition-colors", tipoEstoque === valor ? "border-gold bg-gold/10" : "border-border hover:border-gold/40")}><span className="block text-sm font-medium text-text-primary">{titulo}</span><span className="mt-1 block text-xs text-text-muted">{descricao}</span></button>)}</div></fieldset>}
          {tipoEstoque === "liquido" && <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="conteudoEmbalagemMl">Embalagem (ml) *</Label><Input id="conteudoEmbalagemMl" type="number" min="1" step="1" {...register("conteudoEmbalagemMl", { setValueAs: (v) => v === "" ? null : Number(v) })} />{errors.conteudoEmbalagemMl && <p className="text-danger text-xs">{errors.conteudoEmbalagemMl.message}</p>}</div>
            <div className="space-y-1.5"><Label htmlFor="volumeDoseMl">Dose (ml)</Label><Input id="volumeDoseMl" type="number" min="1" step="1" {...register("volumeDoseMl", { setValueAs: (v) => v === "" ? null : Number(v) })} />{errors.volumeDoseMl && <p className="text-danger text-xs">{errors.volumeDoseMl.message}</p>}</div>
          </div>}
          {tipoEstoque !== "sem_controle" && tipoEstoque !== "preparado" && <PresentationForm value={apresentacoes} onChange={setApresentacoes} liquido={tipoEstoque === "liquido"} precoBase={Number(watch("preco")) || 0} />}
          {(tipoEstoque === "unidade" || tipoEstoque === "liquido") && <div className="space-y-1.5">
            <Label htmlFor="estoqueMinimo">Estoque mínimo ({tipoEstoque === "liquido" ? "ml" : "unidades"})</Label>
            <Input id="estoqueMinimo" type="number" min="0" step="1" {...register("estoqueMinimo", { valueAsNumber: true })} />
            <p className="text-text-muted text-xs">O alerta aparece quando o saldo chega ao mínimo. {tipoEstoque === "liquido" ? "Considera o volume de embalagens fechadas e aberto." : "Considera as unidades fechadas."} Zero desativa o alerta de estoque baixo.</p>
            {errors.estoqueMinimo && <p className="text-danger text-xs">{errors.estoqueMinimo.message}</p>}
          </div>}
          {tipoEstoque === "preparado" && produtoAtual && <TechnicalSheetForm produtoId={produtoAtual.id} />}
          {tipoEstoque === "preparado" && !produtoAtual && <p className="text-xs text-text-muted">Após cadastrar, esta janela abrirá a etapa para montar a receita.</p>}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={fecharModal}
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
