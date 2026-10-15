"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

type Tema = "claro" | "escuro";
type ContextoTema = { tema: Tema; alternarTema: () => void };
const ThemeContext = createContext<ContextoTema | null>(null);

function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle("dark", tema === "escuro");
  document.documentElement.classList.toggle("light", tema === "claro");
  document.documentElement.style.colorScheme = tema === "escuro" ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [tema, setTema] = useState<Tema>("escuro");
  useEffect(() => {
    const salvo = window.localStorage.getItem("souza-drinks-tema");
    const proximo: Tema = salvo === "claro" ? "claro" : "escuro";
    setTema(proximo); aplicarTema(proximo);
  }, []);
  const alternarTema = () => setTema((atual) => {
    const proximo: Tema = atual === "escuro" ? "claro" : "escuro";
    window.localStorage.setItem("souza-drinks-tema", proximo); aplicarTema(proximo);
    return proximo;
  });
  return <ThemeContext.Provider value={{ tema, alternarTema }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const contexto = useContext(ThemeContext);
  if (!contexto) throw new Error("useTheme deve ser usado dentro de ThemeProvider");
  return contexto;
}

export function ThemeToggle({ className }: { className?: string }) {
  const { tema, alternarTema } = useTheme();
  const claro = tema === "claro";
  return <button type="button" onClick={alternarTema} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-text-muted transition-all hover:bg-surface-hover hover:text-text-primary", className)} aria-label={claro ? "Ativar modo escuro" : "Ativar modo claro"}>{claro ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}{claro ? "Modo escuro" : "Modo claro"}</button>;
}
