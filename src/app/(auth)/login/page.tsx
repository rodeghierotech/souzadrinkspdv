import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { BrandMark } from "@/components/shared/brand-mark";
import { BRAND_FULL_NAME, BRAND_SYSTEM_LABEL } from "@/lib/brand";

/**
 * Wrapper com Suspense obrigatório no Next.js 15 App Router.
 * useSearchParams() dentro de LoginForm requer esse boundary.
 */
export default function LoginPage() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decoração de fundo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-gold/5 blur-[120px]" />
        <div className="absolute bottom-0 right-0 w-[400px] h-[400px] rounded-full bg-gold/3 blur-[100px]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(rgba(201,168,76,1) 1px, transparent 1px),
                              linear-gradient(90deg, rgba(201,168,76,1) 1px, transparent 1px)`,
            backgroundSize: "60px 60px",
          }}
        />
      </div>

      <div className="w-full max-w-[400px] relative z-10 animate-fade-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center overflow-hidden w-16 h-16 rounded-2xl bg-black border border-gold/20 mb-4 shadow-gold-sm">
            <BrandMark size={64} priority />
          </div>
          <h1
            className="text-3xl font-bold gold-text mb-1"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            {BRAND_FULL_NAME}
          </h1>
          <p className="text-text-muted text-sm">{BRAND_SYSTEM_LABEL}</p>
        </div>

        {/* Suspense necessário por causa do useSearchParams no LoginForm */}
        <Suspense
          fallback={
            <div className="bg-surface-elevated border border-border rounded-2xl p-6 shadow-gold flex items-center justify-center h-[280px]">
              <div className="w-6 h-6 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
            </div>
          }
        >
          <LoginForm />
        </Suspense>

        <p className="text-center text-text-muted text-xs mt-6">
          © {new Date().getFullYear()} {BRAND_FULL_NAME} · PDV v1.0
        </p>
      </div>
    </div>
  );
}
