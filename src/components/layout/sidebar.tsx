"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { signOut } from "@/lib/auth-client";
import { toast } from "sonner";
import { useState } from "react";
import {
  LayoutGrid,
  ClipboardList,
  Package,
  LogOut,
  Wine,
  ChevronRight,
  Zap,
  Tag,
  History,
  Boxes,
  WalletCards,
  ChartNoAxesCombined,
} from "lucide-react";

interface SidebarProps {
  user: { name: string; email: string };
}

const navItems = [
  { href: "/pdv",        label: "PDV",          icon: LayoutGrid,   description: "Caixa",           exact: true  },
  { href: "/pdv/rapido", label: "Venda Rápida",  icon: Zap,          description: "Sem comanda",      exact: false },
  { href: "/historico",  label: "Histórico",     icon: History,      description: "Comandas + filtro",exact: false },
  { href: "/promocoes",  label: "Promoções",     icon: Tag,          description: "Descontos auto",   exact: false },
  { href: "/produtos",   label: "Produtos",      icon: Package,      description: "Cadastro",         exact: false },
  { href: "/estoque",    label: "Estoque",       icon: Boxes,        description: "Saldos e entradas", exact: false },
  { href: "/caixa",      label: "Caixa",         icon: WalletCards,  description: "Abertura e fechamento", exact: false },
  { href: "/financeiro", label: "Financeiro",    icon: ChartNoAxesCombined, description: "Despesas e resultado", exact: false },
];

export function Sidebar({ user }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return; // previne double-click
    setLoggingOut(true);
    try {
      await signOut();
      toast.success("Sessão encerrada");
      // replace para não deixar rota protegida no histórico
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Erro ao sair. Tente novamente.");
      setLoggingOut(false);
    }
  };

  return (
    <aside className="hidden md:flex w-[220px] bg-surface border-r border-border flex-col shrink-0">
      {/* Logo */}
      <div className="p-5 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gold/10 border border-gold/20 flex items-center justify-center shrink-0">
            <Wine className="w-5 h-5 text-gold" />
          </div>
          <div className="min-w-0">
            <h1
              className="text-sm font-bold gold-text leading-tight truncate"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Santa Adega
            </h1>
            <p className="text-[10px] text-text-muted">PDV Sistema</p>
          </div>
        </div>
      </div>

      {/* Navegação */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu principal">
        {navItems.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 group",
                isActive
                  ? "bg-gold/10 text-gold border border-gold/20"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-hover border border-transparent"
              )}
            >
              <Icon
                className={cn(
                  "w-4 h-4 shrink-0 transition-colors",
                  isActive
                    ? "text-gold"
                    : "text-text-muted group-hover:text-text-secondary"
                )}
              />
              <div className="flex-1 min-w-0">
                <span className="text-sm font-medium block truncate">
                  {item.label}
                </span>
                <span
                  className={cn(
                    "text-[10px] block truncate",
                    isActive ? "text-gold/60" : "text-text-muted"
                  )}
                >
                  {item.description}
                </span>
              </div>
              {isActive && (
                <ChevronRight className="w-3.5 h-3.5 text-gold/60 shrink-0" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Usuário + Logout */}
      <div className="p-3 border-t border-border">
        {/* Info do usuário */}
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg mb-1">
          <div className="w-7 h-7 rounded-full bg-gold/20 border border-gold/30 flex items-center justify-center shrink-0">
            <span className="text-gold text-xs font-bold uppercase select-none">
              {user.name?.charAt(0) || "A"}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-text-primary text-xs font-medium truncate">
              {user.name}
            </p>
            <p className="text-text-muted text-[10px] truncate">{user.email}</p>
          </div>
        </div>

        {/* Botão de logout */}
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className={cn(
            "flex items-center gap-2.5 w-full px-3 py-2 rounded-lg",
            "text-sm transition-all duration-150",
            loggingOut
              ? "text-text-muted cursor-not-allowed opacity-60"
              : "text-text-muted hover:text-danger hover:bg-danger/5 cursor-pointer"
          )}
          aria-label="Sair do sistema"
        >
          {loggingOut ? (
            <span className="w-4 h-4 border-2 border-text-muted/30 border-t-text-muted rounded-full animate-spin" />
          ) : (
            <LogOut className="w-4 h-4" />
          )}
          {loggingOut ? "Saindo..." : "Sair"}
        </button>
      </div>
    </aside>
  );
}
