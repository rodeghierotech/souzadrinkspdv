import { QuickSale } from "@/components/pdv/quick-sale";
import { Zap } from "lucide-react";

export default function VendaRapidaPage() {
  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex items-center gap-3 px-5 py-2.5 border-b border-border shrink-0 bg-surface">
        <Zap className="w-4 h-4 text-gold" />
        <h1 className="text-text-primary font-semibold text-sm">Venda Rápida</h1>
        <span className="text-text-muted text-xs">
          · sem comanda, pagamento imediato
        </span>
      </header>

      {/* Main content */}
      <div className="flex-1 overflow-hidden">
        <QuickSale />
      </div>
    </div>
  );
}
