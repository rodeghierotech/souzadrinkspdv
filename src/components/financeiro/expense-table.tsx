"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatarCentavos } from "@/hooks/use-caixa";
import { useExcluirDespesa, type DespesaAPI } from "@/hooks/use-financeiro";

export function ExpenseTable({ despesas, editar }: { despesas: DespesaAPI[]; editar: (despesa: DespesaAPI) => void }) {
  const excluir = useExcluirDespesa();
  async function remover(despesa: DespesaAPI) {
    if (!window.confirm(`Excluir a despesa "${despesa.descricao}"?`)) return;
    try { await excluir.mutateAsync(despesa.id); toast.success("Despesa excluída"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao excluir despesa"); }
  }
  return <section className="space-y-2"><h2 className="font-semibold text-sm">Despesas do mês</h2><div className="overflow-x-auto rounded-xl border border-border bg-surface-elevated"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-text-muted"><th className="p-3">Data</th><th className="p-3">Descrição</th><th className="p-3">Categoria</th><th className="p-3 text-right">Valor</th><th className="p-3 text-right">Ações</th></tr></thead><tbody className="divide-y divide-border">{despesas.map((despesa) => <tr key={despesa.id}><td className="p-3">{despesa.data}</td><td className="p-3">{despesa.descricao}</td><td className="p-3">{despesa.categoria}</td><td className="p-3 text-right">{formatarCentavos(despesa.valorCentavos)}</td><td className="p-3 text-right whitespace-nowrap"><Button type="button" size="sm" variant="ghost" onClick={() => editar(despesa)}>Editar</Button><Button type="button" size="sm" variant="ghost" disabled={excluir.isPending} onClick={() => void remover(despesa)}>Excluir</Button></td></tr>)}</tbody></table>{!despesas.length && <p className="p-5 text-center text-sm text-text-muted">Nenhuma despesa registrada neste mês.</p>}</div></section>;
}
