"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Database,
  Landmark,
  Lightbulb,
  MapPin,
  Megaphone,
  Palette,
  PiggyBank,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import type { HomepageContent, HomepageJourneyStep } from "@/lib/homepage";
import { cn } from "@/lib/utils";

function resolveIcon(key: string) {
  switch (key) {
    case "building":
      return Building2;
    case "landmark":
      return Landmark;
    case "megaphone":
      return Megaphone;
    case "trending":
      return TrendingUp;
    case "wallet":
      return Wallet;
    case "search":
      return Search;
    case "palette":
      return Palette;
    case "users":
      return Users;
    case "cart":
      return ShoppingCart;
    case "sparkles":
      return Sparkles;
    case "lightbulb":
      return Lightbulb;
    case "clipboard":
      return ClipboardCheck;
    case "settings":
      return Settings;
    case "store":
      return Store;
    case "chart":
      return BarChart3;
    case "shield":
      return ShieldCheck;
    case "piggy":
      return PiggyBank;
    default:
      return Compass;
  }
}

const STEP_THEMES: Record<
  HomepageJourneyStep["theme_color"],
  {
    card: string;
    circle: string;
    check: string;
    pill: string;
    imgBg: string;
    arrow: string;
  }
> = {
  blue: {
    card: "border-[#bfdbfe] bg-gradient-to-b from-[#eff6ff] via-[#f7fbff] to-[#e7f1ff] dark:border-blue-500/30 dark:from-blue-950/40 dark:to-blue-950/20",
    circle: "bg-[#2563eb] text-white",
    check: "text-[#2563eb]",
    pill: "bg-[#dbeafe] text-[#1e3a8a] dark:bg-blue-500/20 dark:text-blue-200",
    imgBg: "bg-[#eff6ff] dark:bg-blue-950/50",
    arrow: "text-[#2563eb]",
  },
  teal: {
    card: "border-[#99f6e4] bg-gradient-to-b from-[#ecfdf5] via-[#f5fefb] to-[#dffaf1] dark:border-teal-500/30 dark:from-teal-950/40 dark:to-teal-950/20",
    circle: "bg-[#0d9488] text-white",
    check: "text-[#0d9488]",
    pill: "bg-[#ccfbf1] text-[#115e59] dark:bg-teal-500/20 dark:text-teal-200",
    imgBg: "bg-[#ecfdf5] dark:bg-teal-950/50",
    arrow: "text-[#0d9488]",
  },
  amber: {
    card: "border-[#fde68a] bg-gradient-to-b from-[#fffbeb] via-[#fffdf4] to-[#fef3c7] dark:border-amber-500/30 dark:from-amber-950/40 dark:to-amber-950/20",
    circle: "bg-[#f59e0b] text-white",
    check: "text-[#d97706]",
    pill: "bg-[#fde68a]/75 text-[#92400e] dark:bg-amber-500/20 dark:text-amber-200",
    imgBg: "bg-[#fffbeb] dark:bg-amber-950/50",
    arrow: "text-[#d97706]",
  },
  pink: {
    card: "border-[#fbcfe8] bg-gradient-to-b from-[#fdf2f8] via-[#fff7fb] to-[#fce7f3] dark:border-pink-500/30 dark:from-pink-950/40 dark:to-pink-950/20",
    circle: "bg-[#ec4899] text-white",
    check: "text-[#db2777]",
    pill: "bg-[#fbcfe8]/75 text-[#9d174d] dark:bg-pink-500/20 dark:text-pink-200",
    imgBg: "bg-[#fdf2f8] dark:bg-pink-950/50",
    arrow: "text-[#db2777]",
  },
  purple: {
    card: "border-[#ddd6fe] bg-gradient-to-b from-[#f5f3ff] via-[#faf8ff] to-[#ede9fe] dark:border-violet-500/30 dark:from-violet-950/40 dark:to-violet-950/20",
    circle: "bg-[#7c3aed] text-white",
    check: "text-[#7c3aed]",
    pill: "bg-[#ddd6fe]/80 text-[#5b21b6] dark:bg-violet-500/20 dark:text-violet-200",
    imgBg: "bg-[#f5f3ff] dark:bg-violet-950/50",
    arrow: "text-[#7c3aed]",
  },
  green: {
    card: "border-[#bbf7d0] bg-gradient-to-b from-[#f0fdf4] via-[#f7fef9] to-[#dcfce7] dark:border-green-500/30 dark:from-green-950/40 dark:to-green-950/20",
    circle: "bg-[#16a34a] text-white",
    check: "text-[#16a34a]",
    pill: "bg-[#bbf7d0]/80 text-[#166534] dark:bg-green-500/20 dark:text-green-200",
    imgBg: "bg-[#f0fdf4] dark:bg-green-950/50",
    arrow: "text-[#16a34a]",
  },
  azure: {
    card: "border-[#bae6fd] bg-gradient-to-b from-[#f0f9ff] via-[#f7fcff] to-[#e0f2fe] dark:border-sky-500/30 dark:from-sky-950/40 dark:to-sky-950/20",
    circle: "bg-[#0284c7] text-white",
    check: "text-[#0284c7]",
    pill: "bg-[#bae6fd]/80 text-[#075985] dark:bg-sky-500/20 dark:text-sky-200",
    imgBg: "bg-[#f0f9ff] dark:bg-sky-950/50",
    arrow: "text-[#0284c7]",
  },
};

const TOOL_ACCENTS: Record<string, string> = {
  blue: "bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8] text-white shadow-blue-500/25",
  amber: "bg-gradient-to-br from-[#fbbf24] to-[#ea580c] text-white shadow-amber-500/25",
  pink: "bg-gradient-to-br from-[#f43f5e] to-[#db2777] text-white shadow-pink-500/25",
  sky: "bg-gradient-to-br from-[#38bdf8] to-[#2563eb] text-white shadow-sky-500/25",
  purple: "bg-gradient-to-br from-[#a855f7] to-[#6d28d9] text-white shadow-purple-500/25",
  teal: "bg-gradient-to-br from-[#14b8a6] to-[#0f766e] text-white shadow-teal-500/25",
  indigo: "bg-gradient-to-br from-[#6366f1] to-[#1e40af] text-white shadow-indigo-500/25",
  green: "bg-gradient-to-br from-[#22c55e] to-[#15803d] text-white shadow-green-500/25",
};

const MILESTONE_ACCENTS: Record<string, string> = {
  blue: "bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300",
  sky: "bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300",
  amber: "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300",
  purple: "bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300",
  pink: "bg-pink-100 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300",
  green: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300",
  teal: "bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300",
};

export function HomepageClient({ content, isSignedIn }: { content: HomepageContent; isSignedIn: boolean }) {
  const router = useRouter();
  const [interest, setInterest] = useState("");
  const [activeCaseIdx, setActiveCaseIdx] = useState(0);

  const settings = content.settings;
  const activeCase = content.case_studies[activeCaseIdx] ?? content.case_studies[0] ?? null;

  const handleJourneyStart = (e: FormEvent) => {
    e.preventDefault();
    const q = interest.trim();
    if (isSignedIn) {
      router.push(q ? `/app/discover?interest=${encodeURIComponent(q)}` : "/app/discover");
    } else {
      router.push(q ? `/signup?interest=${encodeURIComponent(q)}` : "/signup");
    }
  };

  if (!settings) {
    return (
      <PublicShell isSignedIn={isSignedIn}>
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <div className="card p-8">
            <Database className="mx-auto size-10 text-blue" />
            <h1 className="mt-4 font-display text-2xl font-bold text-fg">Homepage CMS content is not configured</h1>
            <p className="mt-2 text-sm text-muted">
              {content.error || "Homepage content is temporarily unavailable. Please try again in a moment."}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href="/login" className="rounded-full bg-blue px-5 py-2.5 text-sm font-semibold text-white">
                Sign In to Admin
              </Link>
            </div>
          </div>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell
      brandName={settings.brand_name}
      brandTagline={settings.brand_tagline}
      footerTagline={settings.footer_tagline}
      footerScriptNote={settings.footer_script_note}
      isSignedIn={isSignedIn}
    >
      {/* =====================================================================
          BAND 1: HERO BANNER (Matches uploaded reference image composition)
         ===================================================================== */}
      <section className="relative overflow-hidden border-b border-[#dbe7f6] bg-gradient-to-r from-[#e5f0fb] via-[#f7fbff] to-[#e9f4fc] dark:border-line dark:from-[#0b1533] dark:via-[#0e193b] dark:to-[#0a1d2e]">
        {/* Soft background blobs */}
        <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-sky-300/20 blur-3xl dark:bg-blue-500/10" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-teal-300/20 blur-3xl dark:bg-teal-500/10" />

        <div className="relative mx-auto max-w-[1440px] px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <div className="grid items-end gap-6 lg:grid-cols-12 lg:gap-4">
            {/* LEFT: Founder Portrait + Handwritten Callout */}
            <div className="relative hidden lg:col-span-3 lg:flex lg:flex-col lg:justify-end">
              {/* Handwritten callout positioned cleanly to the upper right of the founder */}
              <div className="pointer-events-none absolute -right-4 top-2 z-20 max-w-[155px] -rotate-2 text-center">
                <p className="font-script text-[22px] font-bold leading-[1.08] text-[#172554] dark:text-sky-200">
                  {settings.hero_callout}
                </p>
                <svg viewBox="0 0 60 28" fill="none" className="mx-auto mt-0.5 h-6 w-12 text-[#1e3a8a] dark:text-sky-300">
                  <path
                    d="M12 4C18 16 32 22 48 16M48 16L41 12M48 16L43 22"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="relative mx-auto w-full max-w-[295px] overflow-hidden rounded-t-3xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={settings.hero_left_image_url}
                  alt="Entrepreneur planning a business"
                  className="h-[275px] w-full object-cover object-top [mask-image:linear-gradient(to_right,transparent_0%,black_12%,black_85%,transparent_100%)]"
                />
              </div>
            </div>

            {/* CENTER: Main Headline, Subtitle & 5 Feature Icons */}
            <div className="pb-7 pt-2 lg:col-span-4 lg:pb-8">
              {/* Mobile/Tablet handwritten badge */}
              <p className="font-script text-xl font-bold text-[#1e3a8a] dark:text-sky-300 lg:hidden">
                {settings.hero_callout}
              </p>

              <h1 className="mt-1 font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-[#0f1d45] dark:text-white sm:text-4xl xl:text-[40px]">
                {settings.hero_headline}
              </h1>

              <p className="mt-3 text-[13.5px] leading-relaxed text-[#334155] dark:text-slate-300 sm:text-sm">
                {settings.hero_subtitle}
              </p>

              {/* 5 Mini Highlights Strip */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-2">
                {(settings.hero_highlights ?? []).map((item) => {
                  const Icon = resolveIcon(item.icon);
                  return (
                    <div key={item.label} className="flex items-center gap-1.5">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#e0ecff] text-[#2563eb] dark:bg-blue-500/20 dark:text-blue-300">
                        <Icon className="size-3.5" />
                      </span>
                      <span className="text-[11px] font-bold leading-tight text-[#1e293b] dark:text-slate-200">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT-CENTER + FAR RIGHT: Floating Journey Card & Storefront Visual */}
            <div className="relative pb-7 lg:col-span-5 lg:pb-8">
              <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
                {/* Floating White Card: "Your Business Journey Starts Here" */}
                <div className="relative z-20 w-full rounded-2xl border border-[#d6e4f7] bg-white/95 p-5 shadow-[0_14px_38px_-14px_rgba(15,29,69,0.18)] backdrop-blur-sm dark:border-line dark:bg-surface sm:max-w-[385px]">
                  <h2 className="font-display text-lg font-extrabold text-[#0f1d45] dark:text-white sm:text-[19px]">
                    {settings.hero_card_title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-muted">
                    {settings.hero_card_subtitle}
                  </p>

                  <form onSubmit={handleJourneyStart} className="mt-4">
                    <div className="flex items-center rounded-full border-2 border-[#1d3b8b] bg-white p-1 pl-3.5 shadow-xs transition focus-within:ring-4 focus-within:ring-blue-500/15 dark:border-blue-400 dark:bg-bg-soft">
                      <Search className="size-4 shrink-0 text-[#475569] dark:text-muted" />
                      <input
                        value={interest}
                        onChange={(e) => setInterest(e.target.value)}
                        placeholder={settings.hero_input_placeholder}
                        className="w-full min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-[#0f172a] placeholder:text-[#64748b] outline-none dark:text-fg sm:text-[13px]"
                      />
                      <button
                        type="submit"
                        aria-label="Start your business journey"
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-[#1d3b8b] text-white transition hover:bg-[#1e40af]"
                      >
                        <ArrowRight className="size-4" />
                      </button>
                    </div>
                  </form>

                  <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-[#64748b] dark:text-muted">
                    <span className="font-bold text-[#334155] dark:text-fg">Popular:</span>
                    {(settings.hero_popular_categories ?? []).map((cat, idx) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setInterest(cat);
                          router.push(
                            isSignedIn
                              ? `/app/discover?interest=${encodeURIComponent(cat)}`
                              : `/signup?interest=${encodeURIComponent(cat)}`,
                          );
                        }}
                        className="font-medium text-[#475569] transition hover:text-[#1d4ed8] hover:underline dark:text-slate-300 dark:hover:text-blue-300"
                      >
                        {cat}
                        {idx < settings.hero_popular_categories.length - 1 ? "," : "..."}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Far-Right Storefront Visual + Floating Map-Pin Badge */}
                <div className="relative hidden flex-1 xl:block">
                  <div className="relative -ml-8 h-[235px] overflow-hidden rounded-2xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={settings.hero_right_image_url}
                      alt="Local boutique storefront"
                      className="h-full w-full object-cover object-right [mask-image:linear-gradient(to_left,black_70%,transparent_100%)]"
                    />
                    {/* Floating blue badge matching mockup */}
                    <div className="absolute left-5 top-2.5 flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563eb] to-[#3b82f6] px-3 py-1.5 text-[10px] font-bold leading-tight text-white shadow-lg shadow-blue-600/30">
                      <MapPin className="size-3.5 shrink-0" />
                      <span className="max-w-[92px]">{settings.hero_right_badge}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          MAIN PAGE CANVAS (Crisp light background holding Sections 2, 3 & 4)
         ===================================================================== */}
      <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* ===================================================================
            BAND 2: YOUR 7-STEP JOURNEY TO SUCCESS (100% from Supabase DB)
           =================================================================== */}
        <section className="rounded-3xl border border-[#e2eaf6] bg-white p-4 shadow-[0_8px_30px_-18px_rgba(15,29,69,0.12)] dark:border-line dark:bg-surface sm:p-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0f1d45] dark:text-white sm:text-[26px]">
                {settings.journey_heading}
              </h2>
              <div className="mt-1.5 h-[3px] w-16 rounded-full bg-gradient-to-r from-[#2563eb] to-[#14b8a6]" />
            </div>
            <p className="font-script text-xl font-bold text-[#1e3a8a] dark:text-sky-300 sm:text-2xl">
              {settings.journey_script_note}
            </p>
          </div>

          {/* 7-Stage Connected Row (7 cols on xl, clean grid on md/lg, responsive stack/cards on mobile) */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {content.journey_steps.map((step, index) => {
              const theme = STEP_THEMES[step.theme_color] ?? STEP_THEMES.blue;
              const href = isSignedIn ? step.target_route : `/signup?next=${encodeURIComponent(step.target_route)}`;
              const isLast = index === content.journey_steps.length - 1;
              return (
                <div key={step.id} className="relative flex">
                  <Link
                    href={href}
                    className={cn(
                      "group flex w-full flex-col justify-between rounded-2xl border p-3.5 transition duration-200 hover:-translate-y-1 hover:shadow-md",
                      theme.card,
                    )}
                  >
                    <div>
                      {/* Number Circle + Title */}
                      <div className="flex items-start gap-2">
                        <span
                          className={cn(
                            "grid size-7 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold shadow-xs",
                            theme.circle,
                          )}
                        >
                          {step.step_number}
                        </span>
                        <h3 className="font-display text-[14px] font-extrabold leading-tight text-[#0f1d45] dark:text-white">
                          {step.title}
                        </h3>
                      </div>

                      <p className="mt-1.5 text-[11px] leading-snug text-[#475569] dark:text-slate-300">
                        {step.subtitle}
                      </p>

                      {/* Bespoke Illustration */}
                      {step.image_url && (
                        <div className={cn("mt-2.5 overflow-hidden rounded-xl border border-white/80 dark:border-white/10", theme.imgBg)}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={step.image_url}
                            alt={step.title}
                            className="h-[104px] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                      )}

                      {/* Bullets */}
                      <ul className="mt-3 space-y-1.5">
                        {(step.bullets ?? []).map((bullet) => (
                          <li key={bullet} className="flex items-start gap-1.5 text-[11px] leading-snug text-[#1e293b] dark:text-slate-200">
                            {step.theme_color === "amber" ? (
                              <ChevronRight className={cn("mt-0.5 size-3.5 shrink-0 stroke-[2.5]", theme.check)} />
                            ) : (
                              <Check className={cn("mt-0.5 size-3.5 shrink-0 stroke-[2.6]", theme.check)} />
                            )}
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Footer Time Pill */}
                    <div className={cn("mt-3.5 rounded-lg px-2.5 py-1.5 text-center text-[11px] font-bold", theme.pill)}>
                      {step.duration_label}
                    </div>
                  </Link>

                  {/* Connector arrow between cards on xl desktop */}
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute -right-2.5 top-[42%] z-10 hidden size-5 place-items-center rounded-full bg-white shadow-xs ring-1 ring-slate-200/80 dark:bg-surface dark:ring-line xl:grid",
                        theme.arrow,
                      )}
                    >
                      <ArrowRight className="size-3" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ===================================================================
            BAND 3: POWERFUL TOOLS INSIDE THRYEVE OS (8 DB-Driven Tool Cards)
           =================================================================== */}
        <section className="rounded-2xl border border-[#dfe8f6] bg-gradient-to-r from-[#f3f7fe] via-[#f8fbff] to-[#f2f8fd] p-4 shadow-xs dark:border-line dark:bg-surface sm:p-5">
          <div className="grid items-center gap-4 xl:grid-cols-12">
            {/* Left Intro Header */}
            <div className="xl:col-span-2">
              <h2 className="font-display text-lg font-extrabold leading-tight text-[#0f1d45] dark:text-white sm:text-[19px]">
                {settings.tools_heading}
              </h2>
              <p className="mt-1.5 text-xs text-[#475569] dark:text-muted">
                {settings.tools_subtitle}
              </p>
            </div>

            {/* 8 White Tool Tiles */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:col-span-10 xl:grid-cols-8">
              {content.tools.map((tool) => {
                const Icon = resolveIcon(tool.icon_key);
                const href = isSignedIn ? tool.target_route : `/signup?next=${encodeURIComponent(tool.target_route)}`;
                return (
                  <Link
                    key={tool.id}
                    href={href}
                    className="group flex flex-col items-center rounded-2xl border border-[#e5edf8] bg-white px-2.5 py-3.5 text-center shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-line dark:bg-bg-soft"
                  >
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-full shadow-sm transition group-hover:scale-105",
                        TOOL_ACCENTS[tool.accent_color] ?? TOOL_ACCENTS.blue,
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <h3 className="mt-2.5 font-display text-[12px] font-extrabold leading-tight text-[#0f1d45] dark:text-white">
                      {tool.title}
                    </h3>
                    <p className="mt-1 text-[10.5px] leading-snug text-[#64748b] dark:text-muted">
                      {tool.description}
                    </p>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* ===================================================================
            BAND 4: REAL EXAMPLE SHOWCASE (Left) + THE THRYEVE IMPACT (Right)
           =================================================================== */}
        <section className="grid gap-4 lg:grid-cols-12">
          {/* LEFT ~68%: Real Example Card (from DB homepage_case_studies) */}
          <div className="rounded-2xl border border-[#e2eaf6] bg-white p-4 shadow-xs dark:border-line dark:bg-surface sm:p-5 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-blue-100 text-[#1d4ed8] dark:bg-blue-500/20 dark:text-blue-300">
                  <Store className="size-3.5" />
                </span>
                <h2 className="font-display text-base font-extrabold text-[#0f1d45] dark:text-white sm:text-lg">
                  {activeCase?.title ?? "Real Example"}
                </h2>
              </div>

              {content.case_studies.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {content.case_studies.map((cs, idx) => (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => setActiveCaseIdx(idx)}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                        idx === activeCaseIdx
                          ? "border-blue bg-blue text-white"
                          : "border-line bg-bg-soft text-muted hover:text-fg",
                      )}
                    >
                      {cs.title.replace(/^Real Example:\s*/i, "")}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeCase && (
              <div className="mt-3.5 grid items-stretch gap-3 md:grid-cols-12">
                {/* Boutique Interior Photo */}
                {activeCase.image_url && (
                  <div className="overflow-hidden rounded-xl border border-[#e5edf8] dark:border-line md:col-span-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeCase.image_url}
                      alt={activeCase.title}
                      className="h-44 w-full object-cover md:h-full md:min-h-[148px]"
                    />
                  </div>
                )}

                {/* 7 Mini Journey Milestone Tiles */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:col-span-9 xl:grid-cols-7">
                  {(activeCase.milestones ?? []).map((m, idx) => {
                    const Icon = resolveIcon(m.icon_key);
                    const isLast = idx === activeCase.milestones.length - 1;
                    return (
                      <div key={`${m.label}-${idx}`} className="relative flex">
                        <div className="flex w-full flex-col justify-start rounded-xl border border-[#e7eef9] bg-[#f8fbff] p-2.5 dark:border-line dark:bg-bg-soft">
                          <span
                            className={cn(
                              "grid size-7 place-items-center rounded-lg",
                              MILESTONE_ACCENTS[m.accent_color] ?? MILESTONE_ACCENTS.blue,
                            )}
                          >
                            <Icon className="size-3.5" />
                          </span>
                          <p className="mt-2 font-display text-[12px] font-extrabold text-[#0f1d45] dark:text-white">
                            {m.label}
                          </p>
                          <p className="mt-1 text-[10.5px] leading-snug text-[#475569] dark:text-muted">
                            {m.detail}
                          </p>
                        </div>

                        {!isLast && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 text-slate-400 xl:block"
                          >
                            <ArrowRight className="size-3" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT ~32%: The Thryeve Impact Card (from DB homepage_impact_metrics) */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#b9ecd0] bg-gradient-to-br from-[#edfcf4] via-[#f4fef8] to-[#e6f9ef] p-4 shadow-xs dark:border-emerald-500/30 dark:from-emerald-950/40 dark:to-teal-950/30 sm:p-5 lg:col-span-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                  <BarChart3 className="size-4" />
                </span>
                <div>
                  <h2 className="font-display text-base font-extrabold leading-tight text-[#0f1d45] dark:text-white sm:text-lg">
                    {settings.impact_heading}
                  </h2>
                  <p className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                    {settings.impact_subtitle}
                  </p>
                </div>
              </div>

              {/* 4 White Mini Impact Tiles */}
              <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                {content.impact_metrics.map((metric) => {
                  const Icon = resolveIcon(metric.icon_key);
                  return (
                    <div
                      key={metric.id}
                      className="flex flex-col items-start rounded-xl border border-emerald-200/70 bg-white/95 p-2.5 shadow-2xs dark:border-emerald-500/20 dark:bg-surface"
                    >
                      <span className="grid size-6 place-items-center rounded-md bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <Icon className="size-3.5" />
                      </span>
                      <p className="mt-1.5 font-display text-[13px] font-extrabold leading-tight text-[#0f1d45] dark:text-white">
                        {metric.metric_value}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug text-[#475569] dark:text-muted">
                        {metric.metric_label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Prominent Emerald CTA Pill */}
            <div className="mt-4 text-center">
              <Link
                href={isSignedIn ? "/app/discover" : settings.impact_cta_href}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0e9f6e] via-[#059669] to-[#0d9488] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:brightness-110"
              >
                {settings.impact_cta_label} <ArrowRight className="size-4" />
              </Link>
              <p className="mt-1.5 text-[11px] font-medium text-[#475569] dark:text-slate-300">
                {settings.impact_cta_note}
              </p>
            </div>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
