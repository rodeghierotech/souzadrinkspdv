"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";
import { useCaixaAtual } from "@/hooks/use-caixa";
import { CashOpenForm } from "@/components/caixa/cash-open-form";
import { CashCloseForm } from "@/components/caixa/cash-close-form";
import { CashWithdrawalForm } from "@/components/caixa/cash-withdrawal-form";
import { CashSummary } from "@/components/caixa/cash-summary";
import { dataOperacional } from "@/lib/domain/business-date";
import { CashHistoryPanel } from "@/components/caixa/cash-history-panel";
import { ReceiptPreviewDialog } from "@/components/shared/receipt-preview-dialog";
import type { ReceiptDocument } from "@/lib/receipts";

export default function CaixaPage() {
  const [receipt, setReceipt] = useState<ReceiptDocument | null>(null);
  const { data, isLoading, error } = useCaixaAtual();
  const hoje = data?.dataOperacionalHoje ?? dataOperacional(new Date());
  return <div className="h-full overflow-y-auto p-5 space-y-5"><header className="flex items-center gap-2"><Wallet className="w-5 h-5 text-gold" /><h1 className="text-lg font-semibold">Caixa</h1></header>
    {isLoading && <p className="text-sm text-text-muted">Carregando caixa...</p>}
    {error && <p role="alert" className="text-sm text-danger">{error instanceof Error ? error.message : "Erro ao carregar caixa"}</p>}
    {!isLoading && !error && data && <><CashSummary caixa={data} />{data.caixaAnteriorAberto && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">Feche o caixa de {data.sessao.dataOperacional} antes de abrir o caixa de hoje.</p>}{data.sessao.status === "aberto" && <><CashWithdrawalForm caixa={data} onReceipt={setReceipt} /><CashCloseForm caixa={data} onReceipt={setReceipt} /></>}{data.sessao.status === "fechado" && <CashOpenForm dataOperacional={hoje} onReceipt={setReceipt} />}<CashHistoryPanel /></>}
    {!isLoading && !error && !data && <><CashOpenForm dataOperacional={hoje} onReceipt={setReceipt} /><CashHistoryPanel /></>}
    <ReceiptPreviewDialog open={Boolean(receipt)} onOpenChange={(open) => !open && setReceipt(null)} receipt={receipt}/>
  </div>;
}
