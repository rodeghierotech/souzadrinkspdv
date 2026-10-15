"use client";

import { Button } from "@/components/ui/button";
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
import { useDeleteProduto } from "@/hooks/use-produtos";
import { toast } from "sonner";
import { Pencil, Trash2, Barcode, ClipboardList, History } from "lucide-react";
import { formatCurrency, getCategoriaLabel } from "@/lib/utils";
import type { ProdutoAPI as Produto } from "@/types";
import type { SaldoProduto } from "@/hooks/use-estoque";
import { obterStatusEstoque } from "@/lib/domain/stock-status";

interface ProdutoTableProps {
  produtos: Produto[];
  onEdit: (produto: Produto) => void;
  saldos?: SaldoProduto[];
  onAjuste?: (produtoId: number) => void;
  onMovimentos?: (produtoId: number) => void;
}

export function ProdutoTable({ produtos, onEdit, saldos = [], onAjuste, onMovimentos }: ProdutoTableProps) {
  const deleteMutation = useDeleteProduto();
  const saldoPorId = new Map(saldos.map((saldo) => [saldo.id, saldo]));

  const handleDelete = async (id: number, nome: string) => {
    try {
      await deleteMutation.mutateAsync(id);
      toast.success(`"${nome}" removido`);
    } catch {
      toast.error("Erro ao remover produto");
    }
  };

  if (produtos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-12 h-12 rounded-full bg-surface-hover flex items-center justify-center mb-3">
          <Barcode className="w-6 h-6 text-text-muted" />
        </div>
        <p className="text-text-secondary">Nenhum produto encontrado</p>
        <p className="text-text-muted text-sm mt-1">Cadastre o primeiro produto</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left py-3 px-4 text-text-muted font-medium text-xs uppercase tracking-wide">
              Produto
            </th>
            <th className="text-left py-3 px-4 text-text-muted font-medium text-xs uppercase tracking-wide">Como baixa</th>
            <th className="text-right py-3 px-4 text-text-muted font-medium text-xs uppercase tracking-wide">
              Preço
            </th>
            <th className="text-right py-3 px-4 text-text-muted font-medium text-xs uppercase tracking-wide">
              Saldo / mínimo
            </th>
            <th className="text-left py-3 px-4 text-text-muted font-medium text-xs uppercase tracking-wide">
              Situação
            </th>
            <th className="text-right py-3 px-4 text-text-muted font-medium text-xs uppercase tracking-wide">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {produtos.map((produto, i) => {
            const saldo = saldoPorId.get(produto.id);
            const status = saldo ? obterStatusEstoque(produto, saldo) : null;
            const controlado = produto.tipoEstoque === "unidade" || produto.tipoEstoque === "liquido";
            return (
            <tr
              key={produto.id}
              className="hover:bg-surface-hover/50 transition-colors animate-fade-in group"
              style={{ animationDelay: `${i * 20}ms` }}
            >
              <td className="py-3 px-4">
                <span className="block text-text-primary font-medium">{produto.nome}</span>
                <span className="block text-xs text-text-muted">{produto.marca || getCategoriaLabel(produto.categoria)}</span>
              </td>
              <td className="py-3 px-4 text-xs text-text-secondary">{{ sem_controle: "Sem controle", unidade: "Produto fechado", liquido: "Servido em ml", preparado: "Receita pronta" }[produto.tipoEstoque]}</td>
              <td className="py-3 px-4 text-right">
                <span className="text-gold font-semibold font-mono">
                  {formatCurrency(produto.preco)}
                </span>
              </td>
              <td className="py-3 px-4 text-right">
                {saldo ? <><span className="block whitespace-nowrap font-mono text-text-primary">{produto.tipoEstoque === "liquido" ? `${saldo.unidadesFechadas} garrafa${saldo.unidadesFechadas === 1 ? "" : "s"} + ${saldo.volumeAbertoMl} ml` : `${saldo.unidadesFechadas} un.`}</span><span className="block whitespace-nowrap text-xs text-text-muted">Mínimo: {produto.estoqueMinimo ?? 0} {produto.tipoEstoque === "liquido" ? "ml" : "un."}</span></> : <span className="text-xs text-text-muted">{produto.tipoEstoque === "preparado" ? "Baixa pela receita" : controlado ? "Saldo indisponível" : "Sem controle"}</span>}
              </td>
              <td className="py-3 px-4 whitespace-nowrap">
                {status ? <span className={`rounded-full border px-2 py-1 text-xs ${status === "normal" ? "border-success/20 bg-success/10 text-success" : status === "baixo" ? "border-gold/20 bg-gold/10 text-gold" : "border-danger/20 bg-danger/10 text-danger"}`}>{{ normal: "Normal", baixo: "Estoque baixo", sem_estoque: "Sem estoque" }[status]}</span> : <span className="text-xs text-text-muted">—</span>}
              </td>
              <td className="py-3 px-4 text-right">
                <div className="flex items-center justify-end gap-1">
                  {controlado && onMovimentos && <Button variant="ghost" size="icon-sm" aria-label={`Ver movimentos de ${produto.nome}`} title="Ver movimentos" onClick={() => onMovimentos(produto.id)}><History className="w-3.5 h-3.5" /></Button>}
                  {saldo && onAjuste && <Button variant="ghost" size="icon-sm" aria-label={`Ajustar estoque de ${produto.nome}`} title="Ajustar / contar estoque" onClick={() => onAjuste(produto.id)}><ClipboardList className="w-3.5 h-3.5" /></Button>}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onEdit(produto)}
                    title="Editar produto"
                    aria-label={`Editar ${produto.nome}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-danger hover:text-danger hover:bg-danger/10"
                        title="Remover produto"
                        aria-label={`Remover ${produto.nome}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remover produto?</AlertDialogTitle>
                        <AlertDialogDescription>
                          O produto <strong className="text-text-primary">"{produto.nome}"</strong> será
                          desativado. Histórico de comandas é preservado.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-danger/10 text-danger border border-danger/20 hover:bg-danger/20"
                          onClick={() => handleDelete(produto.id, produto.nome)}
                        >
                          Remover
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </td>
            </tr>
          ); })}
        </tbody>
      </table>
    </div>
  );
}
