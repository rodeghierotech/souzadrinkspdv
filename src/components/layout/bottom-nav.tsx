"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Zap, Package, MoreHorizontal, WalletCards, ChartNoAxesCombined } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { MOBILE_MORE_DESTINATIONS, MOBILE_PDV_DESTINATIONS } from "@/lib/pdv-navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ThemeToggle } from "@/components/theme-provider";

const ICONS = { "/pdv": LayoutGrid, "/pdv/rapido": Zap, "/dashboard": ChartNoAxesCombined, "/produtos": Package, "/caixa": WalletCards, "/financeiro": ChartNoAxesCombined } as const;
const ITEMS = MOBILE_PDV_DESTINATIONS.map((item) => ({ ...item, icon: ICONS[item.href], exact: item.href === "/pdv" }));

const MORE_ITEMS = MOBILE_MORE_DESTINATIONS.map((item) => ({ ...item, icon: ICONS[item.href] }));

/**
 * Navegação inferior para mobile (hidden em md+).
 * Posicionada como fixed para não ocupar espaço no flow.
 * O main padding-bottom no layout garante que o conteúdo não fique embaixo.
 */
export function BottomNav() {
  const pathname = usePathname();
  const [maisAberto, setMaisAberto] = useState(false);

  return (
    <nav
      className={cn(
        "md:hidden",
        "fixed bottom-0 left-0 right-0 z-50",
        "bg-surface border-t border-border",
        // Safe area para iOS (home indicator)
        "pb-safe",
      )}
      aria-label="Navegação principal"
    >
      <div className="flex items-stretch h-16">
        {ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const isActive = exact
            ? pathname === href
            : pathname === href || pathname.startsWith(href + "/");

          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex-1 flex flex-col items-center justify-center gap-1 pt-2",
                "text-[10px] font-medium transition-all duration-150",
                "active:scale-95",
                isActive
                  ? "text-gold"
                  : "text-text-muted hover:text-text-secondary"
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                className={cn(
                  "w-5 h-5 transition-colors",
                  isActive ? "text-gold" : "text-text-muted"
                )}
              />
              <span>{label}</span>
            </Link>
          );
        })}
        <Dialog open={maisAberto} onOpenChange={setMaisAberto}>
          <DialogTrigger asChild><button type="button" className={cn("flex-1 flex flex-col items-center justify-center gap-1 pt-2 text-[10px] font-medium", MORE_ITEMS.some((item) => pathname.startsWith(item.href)) ? "text-gold" : "text-text-muted")}><MoreHorizontal className="w-5 h-5" /><span>Mais</span></button></DialogTrigger>
          <DialogContent className="top-auto bottom-0 translate-y-0 rounded-b-none max-w-none w-full">
            <DialogHeader><DialogTitle>Mais opções</DialogTitle><DialogDescription>Acesse estoque, caixa e relatórios financeiros.</DialogDescription></DialogHeader>
            <div className="grid grid-cols-3 gap-2">{MORE_ITEMS.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMaisAberto(false)} className="rounded-xl border border-border p-3 flex flex-col items-center gap-2 text-xs text-text-secondary focus:ring-2 focus:ring-gold"><Icon className="w-5 h-5 text-gold" />{label}</Link>)}</div>
            <ThemeToggle className="w-full justify-center border border-border" />
          </DialogContent>
        </Dialog>
      </div>
    </nav>
  );
}
