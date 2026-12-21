"use client";

import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertTriangle, Inbox, Loader2, Lock, WifiOff, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ Button */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  const base = "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap";
  const sizes = { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-base" };
  const variants = {
    primary: "bg-gradient-to-r from-violet to-blue text-white shadow-lg shadow-violet/20 hover:brightness-110 active:brightness-95",
    secondary: "bg-surface-2 text-fg border border-line hover:border-line-strong",
    outline: "border border-line-strong text-fg hover:bg-surface-2",
    ghost: "text-muted hover:text-fg hover:bg-surface-2",
    danger: "bg-rose/90 text-white hover:bg-rose",
  };
  return (
    <button ref={ref} className={cn(base, sizes[size], variants[variant], className)} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

/* ------------------------------------------------------------------ Card */
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card p-5", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        {icon && <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet/15 text-violet">{icon}</div>}
        <div>
          <h3 className="font-display text-[15px] font-semibold text-fg">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ Form controls */
const fieldCls = "w-full rounded-xl border border-line bg-bg-soft px-3 py-2.5 text-sm text-fg placeholder:text-muted/70 outline-none transition focus:border-violet/60 focus:ring-2 focus:ring-violet/20";

export function Field({ label, hint, error, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      {label && <span className="text-xs font-medium text-muted">{label}</span>}
      {children}
      {error ? <span className="text-xs text-rose">{error}</span> : hint ? <span className="text-[11px] text-muted/80">{hint}</span> : null}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(fieldCls, className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(fieldCls, "min-h-[88px] resize-y", className)} {...p} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return (
    <select ref={ref} className={cn(fieldCls, "appearance-none pr-8", className)} {...p}>
      {children}
    </select>
  );
});

/* ------------------------------------------------------------------ Badge */
const tones = {
  neutral: "bg-surface-2 text-muted border-line",
  violet: "bg-violet/12 text-violet border-violet/25",
  blue: "bg-blue/12 text-blue border-blue/25",
  teal: "bg-teal/12 text-teal border-teal/25",
  green: "bg-green/12 text-green border-green/25",
  amber: "bg-amber/12 text-amber border-amber/25",
  rose: "bg-rose/12 text-rose border-rose/25",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize", tones[tone], className)}>{children}</span>;
}

export const EVIDENCE_TONE: Record<string, Tone> = {
  official: "green",
  observed: "teal",
  modelled: "blue",
  platform_estimate: "violet",
  assumption: "amber",
};

export function EvidenceBadge({ value }: { value: string }) {
  return <Badge tone={EVIDENCE_TONE[value] ?? "neutral"}>{value.replace("_", " ")}</Badge>;
}

/* ------------------------------------------------------------------ Stat */
export function Stat({ label, value, hint, icon, tone = "violet" }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "violet" | "blue" | "teal" | "amber" | "rose" | "green" }) {
  const ring = { violet: "text-violet bg-violet/12", blue: "text-blue bg-blue/12", teal: "text-teal bg-teal/12", amber: "text-amber bg-amber/12", rose: "text-rose bg-rose/12", green: "text-green bg-green/12" }[tone];
  return (
    <div className="card relative overflow-hidden p-4">
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-muted">{label}</p>
        {icon && <div className={cn("grid size-8 place-items-center rounded-lg", ring)}>{icon}</div>}
      </div>
      <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-fg">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ States */
export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-violet/12 text-violet">{icon ?? <Inbox className="size-5" />}</div>
      <p className="font-display text-base font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const denied = /permission|denied|forbidden|row-level|not allowed/i.test(message);
  const Icon = offline ? WifiOff : denied ? Lock : AlertTriangle;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-rose/25 bg-rose/8 p-4 text-sm">
      <Icon className="mt-0.5 size-4 shrink-0 text-rose" />
      <div className="flex-1">
        <p className="font-medium text-fg">{offline ? "You are offline" : denied ? "Permission denied" : "Could not load data"}</p>
        <p className="mt-0.5 text-muted">{offline ? "Reconnect to sync your workspace." : message}</p>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} />;
}

export function LoadingBlock({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={cn("h-12", i % 2 ? "w-11/12" : "w-full")} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Page header */
export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-violet">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ Modal / Drawer */
export function Modal({ open, onClose, title, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal className={cn("card animate-fade-up flex max-h-[92dvh] w-full flex-col rounded-b-none p-0 pb-[env(safe-area-inset-bottom)] sm:rounded-2xl sm:pb-0", w)} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5 sm:py-4">
          <h2 className="font-display text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="scrollbar-thin overscroll-contain overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3 sm:px-5">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Tabs */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="scrollbar-thin flex gap-1 overflow-x-auto rounded-xl border border-line bg-bg-soft p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition",
            value === t.value ? "bg-surface-2 text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-md bg-bg px-1.5 text-[10px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Progress */
export function Progress({ value, tone = "violet" }: { value: number; tone?: "violet" | "teal" | "blue" | "amber" }) {
  const c = { violet: "from-violet to-blue", teal: "from-teal to-blue", blue: "from-blue to-violet", amber: "from-amber to-rose" }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
      <div className={cn("h-full rounded-full bg-gradient-to-r transition-all", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* ------------------------------------------------------------------ Table helpers */
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="scrollbar-thin overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn("border-b border-line bg-bg-soft px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted", className)}>{children}</th>;
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("border-b border-line px-3 py-3 align-middle", className)}>{children}</td>;
}

/* ------------------------------------------------------------------ Notice */
export function Notice({ tone = "blue", title, children, icon }: { tone?: "blue" | "amber" | "teal" | "violet"; title?: ReactNode; children: ReactNode; icon?: ReactNode }) {
  const c = { blue: "border-blue/25 bg-blue/8", amber: "border-amber/25 bg-amber/8", teal: "border-teal/25 bg-teal/8", violet: "border-violet/25 bg-violet/8" }[tone];
  return (
    <div className={cn("flex gap-3 rounded-xl border p-3 text-xs leading-relaxed text-muted", c)}>
      {icon}
      <div>
        {title && <p className="mb-0.5 font-semibold text-fg">{title}</p>}
        {children}
      </div>
    </div>
  );
}
