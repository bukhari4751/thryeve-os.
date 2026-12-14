import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { PublicShell } from "@/components/public-shell";

export function MarketingSectionPage({
  eyebrow,
  title,
  subtitle,
  ctaHref = "/signup",
  ctaLabel = "Create Free Workspace",
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaHref?: string;
  ctaLabel?: string;
  children: ReactNode;
}) {
  return (
    <PublicShell>
      <section className="relative overflow-hidden border-b border-line">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-5xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet">{eyebrow}</p>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>
          <div className="mt-7 flex justify-center gap-3">
            <Link
              href={ctaHref}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet to-blue px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet/25 hover:brightness-110"
            >
              {ctaLabel} <ArrowRight className="size-4" />
            </Link>
            <Link href="/contact" className="rounded-xl border border-line-strong px-5 py-2.5 text-sm font-medium hover:bg-surface-2">
              Contact Team
            </Link>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">{children}</section>
    </PublicShell>
  );
}
