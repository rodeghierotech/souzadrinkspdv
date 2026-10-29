"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ChartNoAxesCombined, ChevronRight, LayoutGrid, LogOut, Package, Tag, WalletCards, Zap } from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-provider";
import type { SidebarProps } from "./sidebar-legacy";
import { BrandMark } from "@/components/shared/brand-mark";
import { BRAND_FULL_NAME, BRAND_SYSTEM_LABEL } from "@/lib/brand";
import { DeveloperCredit } from "./developer-credit";

const grupos = [
  { titulo: "Gestão", itens: [
    { href: "/dashboard", label: "Dashboard", icon: ChartNoAxesCombined },
    { href: "/produtos", label: "Produtos e estoque", icon: Package },
    { href: "/caixa", label: "Caixa e histórico", icon: WalletCards },
    { href: "/financeiro", label: "Financeiro", icon: ChartNoAxesCombined },
  ] },
  { titulo: "Configuração", itens: [{ href: "/promocoes", label: "Promoções", icon: Tag }] },
] as const;

export function SidebarGrouped({ user }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const isActive = (href: string) => pathname === href || (href !== "/pdv" && pathname.startsWith(href + "/"));
  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try { await signOut(); toast.success("Sessão encerrada"); router.replace("/login"); router.refresh(); }
    catch { toast.error("Erro ao sair. Tente novamente."); setLoggingOut(false); }
  };

  return <aside className="hidden md:flex w-[232px] shrink-0 flex-col border-r border-border bg-surface">
    <div className="border-b border-border px-4 py-4"><div className="flex items-center gap-2.5"><div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-gold/20 bg-black"><BrandMark size={32} /></div><div><h1 className="font-display text-sm font-bold gold-text leading-tight">{BRAND_FULL_NAME}</h1><p className="text-[10px] text-text-muted">{BRAND_SYSTEM_LABEL}</p></div></div></div>
    <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Menu principal">
      <section aria-labelledby="navegacao-operacao"><p id="navegacao-operacao" className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">Operação</p><div className="mt-2 space-y-1"><Link href="/pdv" aria-current={isActive("/pdv") ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors", isActive("/pdv") ? "bg-gold/10 text-gold" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}><LayoutGrid className="h-4 w-4" />PDV{isActive("/pdv") && <ChevronRight className="ml-auto h-3.5 w-3.5" />}</Link><Link href="/pdv/rapido" aria-current={isActive("/pdv/rapido") ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors", isActive("/pdv/rapido") ? "border-gold bg-gold text-background" : "border-gold/35 bg-gold/10 text-gold hover:bg-gold/20")}><Zap className="h-4 w-4" />Venda Rápida<ChevronRight className="ml-auto h-3.5 w-3.5" /></Link></div></section>
      {grupos.map((grupo) => <section key={grupo.titulo} aria-labelledby={`navegacao-${grupo.titulo.toLowerCase()}`}><p id={`navegacao-${grupo.titulo.toLowerCase()}`} className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">{grupo.titulo}</p><div className="mt-2 space-y-1">{grupo.itens.map((item) => { const Icon = item.icon; const ativo = isActive(item.href); return <Link key={item.href} href={item.href} aria-current={ativo ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors", ativo ? "bg-gold/10 text-gold" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary")}><Icon className="h-4 w-4" />{item.label}{ativo && <ChevronRight className="ml-auto h-3.5 w-3.5" />}</Link>; })}</div></section>)}
    </nav>
    <div className="border-t border-border p-3"><DeveloperCredit /><div className="mb-1 flex items-center gap-2.5 rounded-lg px-2 py-1.5"><div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-gold/20"><span className="text-xs font-bold uppercase text-gold">{user.name?.charAt(0) || "A"}</span></div><div className="min-w-0"><p className="truncate text-xs font-medium text-text-primary">{user.name}</p><p className="truncate text-[10px] text-text-muted">{user.email}</p></div></div><ThemeToggle className="w-full" /><button type="button" onClick={handleLogout} disabled={loggingOut} className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors", loggingOut ? "cursor-not-allowed text-text-muted opacity-60" : "text-text-muted hover:bg-danger/5 hover:text-danger")} aria-label="Sair do sistema">{loggingOut ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-text-muted/30 border-t-text-muted" /> : <LogOut className="h-4 w-4" />}{loggingOut ? "Saindo..." : "Sair"}</button></div>
  </aside>;
}
