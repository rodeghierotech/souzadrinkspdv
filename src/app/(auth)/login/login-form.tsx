"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, signUp, useSession } from "@/lib/auth-client";
import { Eye, EyeOff, Lock, Mail, AlertCircle } from "lucide-react";

type Mode = "login" | "register";
interface FormState { name: string; email: string; password: string; }
const EMPTY: FormState = { name: "", email: "", password: "" };
const SIGN_UP_DISABLED = process.env.NEXT_PUBLIC_DEMO_DISABLE_SIGNUP === "true";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, isPending: sessionLoading } = useSession();

  const [mode, setMode] = useState<Mode>("login");
  const [form, setForm] = useState<FormState>(EMPTY);
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Destino após login — respeita callbackUrl enviado pelo middleware
  const rawCallback = searchParams.get("callbackUrl");
  const destination =
    rawCallback && !rawCallback.includes("/login")
      ? decodeURIComponent(rawCallback)
      : "/pdv";

  // Sessão ativa detectada → redirecionar direto
  useEffect(() => {
    if (!sessionLoading && session) {
      router.replace(destination);
    }
  }, [session, sessionLoading, router, destination]);

  const field = (f: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((p) => ({ ...p, [f]: e.target.value }));
    if (errorMsg) setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      if (mode === "login") {
        const { error } = await signIn.email({
          email: form.email.trim(),
          password: form.password,
        });
        if (error) {
          setErrorMsg("Email ou senha incorretos.");
          return;
        }
        router.replace(destination);
        router.refresh();

      } else {
        if (SIGN_UP_DISABLED) { setErrorMsg("Cadastro desativado nesta demo."); return; }
        if (!form.name.trim()) { setErrorMsg("Informe seu nome."); return; }
        if (form.password.length < 8) { setErrorMsg("Senha mínima: 8 caracteres."); return; }

        const { error } = await signUp.email({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        });
        if (error) {
          const m = error.message?.toLowerCase() ?? "";
          setErrorMsg(
            m.includes("already") || m.includes("email")
              ? "Email já cadastrado."
              : "Erro ao criar conta. Tente novamente."
          );
          return;
        }
        router.replace(destination);
        router.refresh();
      }
    } catch {
      setErrorMsg("Erro inesperado. Verifique sua conexão.");
    } finally {
      setLoading(false);
    }
  };

  // Loading enquanto verifica sessão
  if (sessionLoading) {
    return (
      <div className="bg-surface-elevated border border-border rounded-2xl p-6 shadow-gold flex items-center justify-center h-[280px]">
        <div className="w-6 h-6 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
      </div>
    );
  }

  // Sessão ativa — em processo de redirect, não renderizar o form
  if (session) return null;

  return (
    <div className="bg-surface-elevated border border-border rounded-2xl p-6 shadow-gold">
      <h2 className="text-text-primary font-semibold text-lg mb-5">
        {mode === "login" ? "Entrar no sistema" : "Criar conta admin"}
      </h2>

      {/* Erro */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 bg-danger/8 border border-danger/20 rounded-lg px-3 py-2.5 mb-4 animate-fade-in">
          <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
          <p className="text-danger text-sm leading-tight">{errorMsg}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Nome */}
        {mode === "register" && (
          <div>
            <label htmlFor="name" className="block text-text-secondary text-sm mb-1.5">
              Nome completo
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              className="input-dark w-full"
              placeholder="Seu nome"
              value={form.name}
              onChange={field("name")}
              disabled={loading}
              required
            />
          </div>
        )}

        {/* Email */}
        <div>
          <label htmlFor="email" className="block text-text-secondary text-sm mb-1.5">
            Email
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              className="input-dark w-full pl-9"
              placeholder="seu-email@exemplo.com"
              value={form.email}
              onChange={field("email")}
              disabled={loading}
              required
            />
          </div>
        </div>

        {/* Senha */}
        <div>
          <label htmlFor="password" className="block text-text-secondary text-sm mb-1.5">
            Senha
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              id="password"
              type={showPwd ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="input-dark w-full pl-9 pr-10"
              placeholder="••••••••"
              value={form.password}
              onChange={field("password")}
              minLength={8}
              disabled={loading}
              required
            />
            <button
              type="button"
              tabIndex={-1}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-secondary transition-colors"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? "Esconder senha" : "Mostrar senha"}
            >
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          className="btn-gold w-full py-3 mt-2 flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
          disabled={loading}
        >
          {loading && (
            <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
          )}
          {loading
            ? (mode === "login" ? "Entrando..." : "Criando conta...")
            : (mode === "login" ? "Entrar" : "Criar conta")
          }
        </button>
      </form>

      {/* Trocar modo */}
      {!SIGN_UP_DISABLED && (
      <div className="mt-5 pt-4 border-t border-border text-center">
        <button
          type="button"
          onClick={() => { setMode((m) => m === "login" ? "register" : "login"); setForm(EMPTY); setErrorMsg(null); }}
          disabled={loading}
          className="text-text-muted text-sm hover:text-gold transition-colors disabled:opacity-50"
        >
          {mode === "login"
            ? "Primeira vez? Criar conta admin"
            : "Já tem conta? Entrar"}
        </button>
      </div>
      )}
    </div>
  );
}
