"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Zap, History, Package, Boxes } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/pdv",        label: "PDV",      icon: LayoutGrid, exact: true  },
  { href: "/pdv/rapido", label: "Rápido",   icon: Zap,        exact: false },
  { href: "/historico",  label: "Histórico",icon: History,    exact: false },
  { href: "/produtos",   label: "Produtos", icon: Package,    exact: false },
  { href: "/estoque",    label: "Estoque",  icon: Boxes,      exact: false },
];

/**
 * Navegação inferior para mobile (hidden em md+).
 * Posicionada como fixed para não ocupar espaço no flow.
 * O main padding-bottom no layout garante que o conteúdo não fique embaixo.
 */
export function BottomNav() {
  const pathname = usePathname();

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
      </div>
    </nav>
  );
}
