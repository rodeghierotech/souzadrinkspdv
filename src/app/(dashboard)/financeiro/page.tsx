"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ExpenseCreateDialog, ExpenseEditDialog } from "@/components/financeiro/expense-form";
import { ExpenseTable } from "@/components/financeiro/expense-table";
import { MonthlySummary } from "@/components/financeiro/monthly-summary";
import { PendingCommands } from "@/components/financeiro/pending-commands";
import { useDespesas, useResumoMensal, type DespesaAPI } from "@/hooks/use-financeiro";
import { dataOperacional } from "@/lib/domain/business-date";

function mesAtual() { return dataOperacional(new Date()).slice(0, 7); }
function diaAtual() { return dataOperacional(new Date()); }

export default function FinanceiroPage() {
  const [mes, setMes] = useState(mesAtual);
  const [editar, setEditar] = useState<DespesaAPI | null>(null);
  const resumo = useResumoMensal(mes);
  const despesas = useDespesas(mes);
  return <div className="h-full overflow-y-auto p-5 space-y-5"><header className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><BarChart3 className="w-5 h-5 text-gold" /><h1 className="text-lg font-semibold">Financeiro</h1></div><Input aria-label="Mês do resultado" type="month" className="w-44" value={mes} onChange={(e) => { setMes(e.target.value); setEditar(null); }} /></header>
    {(resumo.error || despesas.error) && <p role="alert" className="text-sm text-danger">{(resumo.error || despesas.error) instanceof Error ? (resumo.error || despesas.error)?.message : "Erro ao carregar financeiro"}</p>}
    {resumo.isLoading && <p className="text-sm text-text-muted">Carregando resultado...</p>}
    {resumo.data && <><MonthlySummary resumo={resumo.data} /><PendingCommands totalCentavos={resumo.data.pendenteComandasCentavos} /></>}
    <ExpenseCreateDialog dataPadrao={mes === mesAtual() ? diaAtual() : `${mes}-01`} />
    {despesas.isLoading ? <p className="text-sm text-text-muted">Carregando despesas...</p> : <ExpenseTable despesas={despesas.data ?? []} editar={setEditar} />}
    <ExpenseEditDialog editar={editar} dataPadrao={mes === mesAtual() ? diaAtual() : `${mes}-01`} aoTerminar={() => setEditar(null)} />
  </div>;
}
