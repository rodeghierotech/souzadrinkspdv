"use client";

import { cn } from "@/lib/utils";

interface ActionsPanelProps {
  /** Ações principais renderizadas como botões grandes */
  children: React.ReactNode;
  className?: string;
}

/**
 * Painel de ações rápidas para o PDV.
 * Exibe botões primários em layout vertical otimizado para toque/clique rápido.
 */
export function ActionsPanel({ children, className }: ActionsPanelProps) {
  return (
    <div className={cn("flex flex-col gap-2 w-full", className)}>
      {children}
    </div>
  );
}

interface ActionButtonProps {
  icon: React.ReactNode;
  label: string;
  description?: string;
  onClick: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  loading?: boolean;
}

export function ActionButton({
  icon,
  label,
  description,
  onClick,
  variant = "secondary",
  disabled,
  loading,
}: ActionButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "flex items-center gap-3 w-full px-4 py-3.5 rounded-xl border",
        "text-left transition-all duration-150",
        "active:scale-[0.98] focus:outline-none focus-visible:ring-2",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        variant === "primary" && [
          "bg-gold text-background border-gold/80",
          "hover:bg-gold-light hover:border-gold-light",
          "shadow-gold-sm",
          "focus-visible:ring-gold/40",
        ],
        variant === "secondary" && [
          "bg-surface-elevated border-border text-text-primary",
          "hover:bg-surface-hover hover:border-gold/20",
          "focus-visible:ring-gold/30",
        ],
        variant === "danger" && [
          "bg-danger/8 border-danger/20 text-danger",
          "hover:bg-danger/15",
          "focus-visible:ring-danger/30",
        ]
      )}
    >
      {/* Ícone */}
      <div
        className={cn(
          "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
          variant === "primary" && "bg-background/20",
          variant === "secondary" && "bg-gold/10",
          variant === "danger" && "bg-danger/10"
        )}
      >
        {loading ? (
          <span
            className={cn(
              "w-4 h-4 border-2 rounded-full animate-spin border-t-transparent",
              variant === "primary" ? "border-background/40" : "border-gold/40"
            )}
          />
        ) : (
          <span className={cn(
            "w-5 h-5 flex items-center justify-center",
            variant === "primary" ? "text-background" : "text-gold"
          )}>
            {icon}
          </span>
        )}
      </div>

      {/* Texto */}
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "font-semibold text-sm leading-tight",
            variant === "primary" ? "text-background" : "text-text-primary"
          )}
        >
          {label}
        </p>
        {description && (
          <p
            className={cn(
              "text-xs mt-0.5 truncate",
              variant === "primary" ? "text-background/70" : "text-text-muted"
            )}
          >
            {description}
          </p>
        )}
      </div>
    </button>
  );
}
