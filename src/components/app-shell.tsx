"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Award, BadgeCheck, Bell, Briefcase, Building2, Calculator, ChevronDown, Compass, FileText, FlaskConical, Gauge, Globe, Landmark,
  LogOut, Menu, Moon, Megaphone, PiggyBank, Rocket, Settings, ShieldCheck, Sparkles, Sun, Target, Users, X, Check, Plus,
} from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { FloatingWhatsAppWidget } from "@/components/whatsapp-button";
import { cn, timeAgo } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/types";
import type { TKey } from "@/lib/i18n";

type NavItem = { href: string; key: TKey; icon: typeof Gauge; stage?: number; badgeColor?: string };
const NAV: { group: TKey; items: NavItem[] }[] = [
  {
    group: "group.journey",
    items: [
      { href: "/app", key: "nav.overview", icon: Gauge },
      { href: "/app/discover", key: "nav.discover", icon: Compass, stage: 1, badgeColor: "bg-blue-500/20 text-blue-300 border-blue-400/30" },
      { href: "/app/market", key: "nav.market", icon: Globe },
      { href: "/app/validate", key: "nav.validate", icon: FlaskConical, stage: 2, badgeColor: "bg-violet-500/20 text-violet-300 border-violet-400/30" },
      { href: "/app/funding", key: "nav.funding", icon: Landmark, stage: 3, badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30" },
      { href: "/app/schemes", key: "nav.schemes", icon: Award },
      { href: "/app/services", key: "nav.services", icon: BadgeCheck },
      { href: "/app/launch", key: "nav.launch", icon: Rocket, stage: 4, badgeColor: "bg-amber-500/20 text-amber-300 border-amber-400/30" },
      { href: "/app/repay", key: "nav.repay", icon: PiggyBank, stage: 6, badgeColor: "bg-pink-500/20 text-pink-300 border-pink-400/30" },
    ],
  },
  {
    group: "group.growth",
    items: [
      { href: "/app/leads", key: "nav.leads", icon: Target, stage: 5, badgeColor: "bg-sky-500/20 text-sky-300 border-sky-400/30" },
      { href: "/app/clients", key: "nav.clients", icon: Briefcase },
      { href: "/app/toolkit", key: "nav.toolkit", icon: Calculator },
      { href: "/app/content", key: "nav.content", icon: Megaphone },
    ],
  },
  {
    group: "group.workspace",
    items: [
      { href: "/app/ai", key: "nav.ai", icon: Sparkles },
      { href: "/app/documents", key: "nav.documents", icon: FileText },
      { href: "/app/settings", key: "nav.settings", icon: Settings },
    ],
  },
];

function Logo() {
  return (
    <Link href="/app" className="flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/thryeve-mark.png"
        alt="Thryeve OS logo"
        className="size-9 rounded-xl bg-[#f7f7f7] object-cover shadow-lg shadow-blue-500/20 ring-1 ring-white/20"
      />
      <div className="leading-tight">
        <p className="font-display text-[15px] font-bold tracking-tight text-white">Thryeve OS</p>
        <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">Plan · Launch · Grow</p>
      </div>
    </Link>
  );
}

function useClickOutside(onOut: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOut();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onOut]);
  return ref;
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t, tenant, role, memberships, switchTenant, isPlatformAdmin } = useWorkspace();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0d1536] via-[#111b44] to-[#0b122e] text-slate-100">
      <div className="px-4 pb-4 pt-5">
        <Logo />
      </div>
      <div ref={ref} className="relative mx-3 mb-3">
        <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/6 px-3 py-2.5 text-left transition hover:border-white/20 hover:bg-white/10">
          <div className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-violet-500/40 to-blue-500/40 font-display text-sm font-bold text-white">{tenant.name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{tenant.name}</p>
            <p className="truncate text-[11px] text-slate-400">{ROLE_LABEL[role]}</p>
          </div>
          <ChevronDown className="size-4 text-slate-400" />
        </button>
        {open && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-2xl border border-white/15 bg-[#131e4a] p-1.5 shadow-2xl">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Workspaces</p>
            {memberships.map((m) => (
              <button key={m.tenant_id} onClick={() => switchTenant(m.tenant_id)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-sm text-slate-100 hover:bg-white/10">
                <span className="truncate">{m.tenants.name}</span>
                {m.tenant_id === tenant.id && <Check className="size-4 text-teal-400" />}
              </button>
            ))}
            <Link href="/onboarding?new=1" className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-white/10 hover:text-white">
              <Plus className="size-4" /> New workspace
            </Link>
          </div>
        )}
      </div>

      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 pb-6">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400/90">{t(g.group)}</p>
            <div className="space-y-0.5">
              {g.items.map((it) => {
                const active = it.href === "/app" ? pathname === "/app" : pathname.startsWith(it.href);
                const Icon = it.icon;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                      active ? "bg-gradient-to-r from-blue-600/85 to-violet-600/75 text-white shadow-md shadow-blue-950/40" : "text-slate-300 hover:bg-white/8 hover:text-white",
                    )}
                  >
                    <Icon className={cn("size-[18px]", active ? "text-white" : "text-slate-400 group-hover:text-white")} />
                    <span className="flex-1 truncate font-medium">{t(it.key)}</span>
                    {it.stage && (
                      <span className={cn("rounded-md border px-1.5 text-[10px] font-semibold", active ? "border-white/30 bg-white/15 text-white" : it.badgeColor ?? "border-white/15 text-slate-300")}>
                        {it.stage}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        {isPlatformAdmin && (
          <div className="border-t border-white/10 pt-4">
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-300/90">Super Admin</p>
            <Link
              href="/app/admin"
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                pathname.startsWith("/app/admin")
                  ? "bg-gradient-to-r from-teal-500 to-blue-600 text-white shadow-lg"
                  : "border border-teal-400/25 bg-teal-500/10 text-teal-200 hover:bg-teal-500/20 hover:text-white",
              )}
            >
              <ShieldCheck className="size-[18px]" />
              <span className="flex-1 truncate">{t("nav.admin")}</span>
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-bold uppercase">HQ</span>
            </Link>
          </div>
        )}
      </nav>
    </div>
  );
}

type Notif = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

function NotificationsBell() {
  const { supabase, user, tenant, t } = useWorkspace();
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const router = useRouter();

  useEffect(() => {
    let active = true;
    supabase
      .from("notifications")
      .select("id,title,body,link,read_at,created_at")
      .eq("tenant_id", tenant.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }: { data: Notif[] | null }) => active && data && setItems(data));
    const ch = supabase
      .channel(`notif-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, (p: { new: Notif }) => {
        setItems((prev) => [p.new, ...prev].slice(0, 20));
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(ch);
    };
  }, [supabase, user.id, tenant.id]);

  const unread = items.filter((i) => !i.read_at).length;
  const markAll = async () => {
    const now = new Date().toISOString();
    setItems((p) => p.map((i) => ({ ...i, read_at: i.read_at ?? now })));
    await supabase.from("notifications").update({ read_at: now }).eq("user_id", user.id).is("read_at", null);
  };

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative grid size-10 place-items-center rounded-xl border border-line bg-surface text-muted hover:border-line-strong hover:text-fg" aria-label={t("common.notifications")}>
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="card absolute right-0 top-full z-40 mt-2 w-[min(92vw,360px)] p-0 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">{t("common.notifications")}</p>
            {unread > 0 && (
              <button onClick={markAll} className="text-xs text-violet hover:underline">
                {t("common.markAllRead")}
              </button>
            )}
          </div>
          <div className="scrollbar-thin max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">{t("common.noNotifications")}</p>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={async () => {
                    setOpen(false);
                    if (!n.read_at) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
                    setItems((p) => p.map((i) => (i.id === n.id ? { ...i, read_at: i.read_at ?? new Date().toISOString() } : i)));
                    if (n.link) router.push(n.link);
                  }}
                  className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface-2"
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-violet")} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{n.title}</span>
                    {n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}
                    <span className="mt-0.5 block text-[10px] text-muted">{timeAgo(n.created_at)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function subscribeTheme(cb: () => void) {
  window.addEventListener("thryeve-theme-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("thryeve-theme-change", cb);
    window.removeEventListener("storage", cb);
  };
}
function getDarkSnapshot() {
  return document.documentElement.dataset.theme === "dark";
}

function ThemeToggle() {
  const dark = useSyncExternalStore(subscribeTheme, getDarkSnapshot, () => false);
  return (
    <button
      onClick={() => {
        const nextDark = !dark;
        if (nextDark) document.documentElement.dataset.theme = "dark";
        else delete document.documentElement.dataset.theme;
        localStorage.setItem("thryeve-theme", nextDark ? "dark" : "light");
        window.dispatchEvent(new Event("thryeve-theme-change"));
      }}
      className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-muted hover:border-line-strong hover:text-fg"
      aria-label="Toggle theme"
      title={dark ? "Switch to white light mode" : "Switch to dark mode"}
    >
      {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}

function BusinessSwitcher() {
  const { businesses, businessId, setBusinessId, t } = useWorkspace();
  return (
    <div className="relative hidden items-center md:flex">
      <Building2 className="pointer-events-none absolute left-3 size-4 text-muted" />
      <select
        value={businessId ?? ""}
        onChange={(e) => setBusinessId(e.target.value || null)}
        className="h-10 appearance-none rounded-xl border border-line bg-surface pl-9 pr-9 text-sm font-medium text-fg outline-none hover:border-line-strong"
      >
        <option value="">{t("common.allBusinesses")}</option>
        {businesses.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted" />
    </div>
  );
}

function UserMenu() {
  const { user, profile, supabase, setLocale, isPlatformAdmin, t } = useWorkspace();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const router = useRouter();
  const name = profile.full_name || user.email || "You";
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-xl border border-line bg-surface py-1 pl-1 pr-2.5 hover:border-line-strong">
        <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-violet to-teal text-xs font-bold text-white">{name.slice(0, 2).toUpperCase()}</span>
        <ChevronDown className="size-4 text-muted" />
      </button>
      {open && (
        <div className="card absolute right-0 top-full z-40 mt-2 w-64 p-1.5 shadow-2xl">
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5 text-sm">
            <span className="text-muted">Language</span>
            <div className="flex rounded-lg border border-line p-0.5 text-xs">
              {(["en", "hi"] as const).map((l) => (
                <button key={l} onClick={() => setLocale(l)} className={cn("rounded-md px-2 py-1", profile.locale === l ? "bg-violet text-white" : "text-muted")}>
                  {l === "en" ? "EN" : "हिं"}
                </button>
              ))}
            </div>
          </div>
          {isPlatformAdmin && (
            <Link href="/app/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-teal hover:bg-surface-2">
              <ShieldCheck className="size-4" /> {t("nav.admin")}
            </Link>
          )}
          <Link href="/app/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
            <Settings className="size-4" /> {t("nav.settings")}
          </Link>
          <Link href="/app/settings?tab=team" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
            <Users className="size-4" /> Team
          </Link>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/login");
              router.refresh();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose hover:bg-rose/10"
          >
            <LogOut className="size-4" /> {t("common.signout")}
          </button>
        </div>
      )}
    </div>
  );
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function OfflineBanner() {
  const offline = useSyncExternalStore(subscribeOnline, () => !navigator.onLine, () => false);
  if (!offline) return null;
  return <div className="bg-amber/15 px-4 py-2 text-center text-xs text-amber">You are offline. Changes will fail until your connection returns.</div>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { tenant, businessId, business, user } = useWorkspace();
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const mobileOpen = openedPath === pathname;

  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 lg:block">
        <Sidebar />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpenedPath(null)} />
          <aside className="animate-fade-up absolute inset-y-0 left-0 h-dvh w-[84%] max-w-[300px]">
            <button className="absolute right-3 top-5 z-10 rounded-lg p-1.5 text-slate-300" onClick={() => setOpenedPath(null)} aria-label="Close menu">
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setOpenedPath(null)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner />
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          <button className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-muted lg:hidden" onClick={() => setOpenedPath(pathname)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <BusinessSwitcher />
          <div className="flex-1" />
          <Link
            href="/app/ai"
            className="hidden items-center gap-1.5 rounded-xl border border-violet/25 bg-violet/8 px-3 py-2 text-xs font-semibold text-violet hover:bg-violet/15 sm:inline-flex"
          >
            <Sparkles className="size-3.5" /> AI Co-Pilot
          </Link>
          <ThemeToggle />
          <NotificationsBell />
          <UserMenu />
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">{children}</main>
      </div>
      <FloatingWhatsAppWidget
        stage="workspace"
        tenantId={tenant.id}
        businessId={businessId}
        userId={user.id}
        contextLabel={business?.name ?? tenant.name}
      />
    </div>
  );
}
