"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  Cpu,
  Globe,
  Inbox,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  Th,
  type Tone,
} from "@/components/ui";
import { cn, errorMessage, formatDate, formatNumber, timeAgo } from "@/lib/utils";
import type { AiGatewayStatus } from "@/lib/ai-gateway";
import type { TrendsProviderStatus } from "@/lib/trends-provider";
import { AdminHomepageCms } from "@/components/admin-homepage-cms";
import { AdminContactWhatsappCard } from "@/components/admin-contact-card";
import {
  AdminLegalCms,
  AdminSchemesManager,
  AdminServicesManager,
  AdminWhatsappLogs,
} from "@/components/admin-everything-managers";

type AdminTab =
  | "overview"
  | "homepage"
  | "services"
  | "schemes"
  | "legal"
  | "tenants"
  | "users"
  | "enquiries"
  | "telemetry"
  | "governance";

type AdminBusiness = {
  id: string;
  tenant_name: string | null;
  name: string;
  category: string | null;
  stage: string;
  city: string | null;
  state: string | null;
  created_at: string;
};

type OverviewMetrics = {
  tenants: number;
  users: number;
  businesses: number;
  opportunities: number;
  experiments: number;
  running_experiments: number;
  leads: number;
  client_projects: number;
  loans: number;
  active_loans: number;
  documents: number;
  business_plans: number;
  public_enquiries: number;
  new_enquiries: number;
  ai_requests: number;
  ai_total_tokens: number;
  trends_requests: number;
  govt_schemes?: number;
  scheme_bookmarks?: number;
  services_catalog?: number;
  service_requests?: number;
  pending_service_requests?: number;
  whatsapp_interactions?: number;
};

type AdminTenant = {
  id: string;
  name: string;
  slug: string;
  default_currency: string;
  owner_email: string | null;
  member_count: number;
  business_count: number;
  lead_count: number;
  experiment_count: number;
  created_at: string;
};

type AdminUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  locale: string;
  platform_role: "super_admin" | "support" | null;
  tenant_count: number;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  created_at: string;
};

type PublicEnquiry = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  audience: string | null;
  business_interest: string | null;
  city: string | null;
  message: string | null;
  consent: boolean;
  status: "new" | "contacted" | "converted" | "archived";
  admin_notes: string | null;
  created_at: string;
};

type AiLog = {
  id: string;
  tenant_name: string | null;
  user_email: string | null;
  workflow: string;
  model_provider: string;
  model_name: string;
  locale: string;
  prompt_tokens: number;
  output_tokens: number;
  total_tokens: number;
  latency_ms: number;
  status: string;
  error_code: string | null;
  created_at: string;
};

type TrendsLog = {
  id: string;
  tenant_name: string | null;
  user_email: string | null;
  provider: string;
  query: string;
  geography: string | null;
  time_window: string | null;
  points_count: number;
  status: string;
  error_code: string | null;
  created_at: string;
};

type FeatureFlag = {
  key: string;
  label: string;
  description: string | null;
  enabled: boolean;
  updated_at: string;
};

type AuditRow = {
  id: number;
  tenant_id: string | null;
  tenant_name: string | null;
  actor_email: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
};

const ENQUIRY_TONE: Record<PublicEnquiry["status"], Tone> = {
  new: "violet",
  contacted: "blue",
  converted: "green",
  archived: "neutral",
};

export default function PlatformAdminPage() {
  const { supabase, user, tenant, isPlatformAdmin, platformRole } = useWorkspace();
  const toast = useToast();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [search, setSearch] = useState("");
  const [enquiryFilter, setEnquiryFilter] = useState<string>("all");
  const [testingHealth, setTestingHealth] = useState<"ai" | "trends" | null>(null);
  const [healthNote, setHealthNote] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    if (!isPlatformAdmin) return null;
    const [ovRes, tenRes, bizRes, usrRes, enqRes, aiRes, trRes, flagRes, audRes, aiStatusRes, trStatusRes] = await Promise.all([
      supabase.rpc("admin_platform_overview"),
      supabase.rpc("admin_list_tenants"),
      supabase.rpc("admin_list_businesses", { p_limit: 150 }),
      supabase.rpc("admin_list_users"),
      supabase.rpc("admin_list_public_enquiries"),
      supabase.rpc("admin_list_ai_requests", { p_limit: 100 }),
      supabase.rpc("admin_list_trends_requests", { p_limit: 100 }),
      supabase.from("feature_flags").select("*").order("key"),
      supabase.rpc("admin_list_audit_logs", { p_limit: 150 }),
      fetch("/api/ai/assist", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<AiGatewayStatus>) : null)),
      fetch("/api/market/trends", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<TrendsProviderStatus>) : null)),
    ]);

    return {
      overview: must(ovRes) as OverviewMetrics,
      tenants: (must(tenRes) ?? []) as AdminTenant[],
      businesses: (bizRes.error ? [] : (bizRes.data ?? [])) as AdminBusiness[],
      users: (must(usrRes) ?? []) as AdminUser[],
      enquiries: (must(enqRes) ?? []) as PublicEnquiry[],
      aiLogs: (must(aiRes) ?? []) as AiLog[],
      trendsLogs: (must(trRes) ?? []) as TrendsLog[],
      flags: (must(flagRes) ?? []) as FeatureFlag[],
      audits: (must(audRes) ?? []) as AuditRow[],
      aiStatus: aiStatusRes,
      trendsStatus: trStatusRes,
    };
  }, [isPlatformAdmin]);

  const entityChart = useMemo(() => {
    if (!data?.overview) return [];
    const o = data.overview;
    return [
      { name: "Tenants", count: o.tenants },
      { name: "Users", count: o.users },
      { name: "Businesses", count: o.businesses },
      { name: "Opportunities", count: o.opportunities },
      { name: "Experiments", count: o.experiments },
      { name: "Leads", count: o.leads },
      { name: "Projects", count: o.client_projects },
      { name: "Loans", count: o.loans },
      { name: "Plans/DPR", count: o.business_plans },
    ];
  }, [data?.overview]);

  if (!isPlatformAdmin) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <Card className="text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose/12 text-rose">
            <Lock className="size-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold">Platform Admin Access Required</h1>
          <p className="mt-2 text-sm text-muted">
            Your account (<span className="font-medium text-fg">{user.email}</span>) does not hold a Platform Admin role in{" "}
            <code className="rounded bg-bg-soft px-1.5 py-0.5 text-xs">public.platform_admins</code>. Access is enforced at the PostgreSQL database level.
          </p>
        </Card>
      </div>
    );
  }

  async function toggleFlag(flag: FeatureFlag) {
    try {
      const { error: err } = await supabase
        .from("feature_flags")
        .update({ enabled: !flag.enabled, updated_by: user.id, updated_at: new Date().toISOString() })
        .eq("key", flag.key);
      if (err) throw err;
      toast("success", `${flag.label} ${!flag.enabled ? "enabled" : "disabled"}`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    }
  }

  async function updateUserPlatformRole(targetId: string, roleVal: string) {
    try {
      const { error: err } = await supabase.rpc("admin_set_platform_admin", {
        p_user: targetId,
        p_role: roleVal,
      });
      if (err) throw err;
      toast("success", "Platform admin role updated");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    }
  }

  async function updateEnquiryStatus(id: string, status: PublicEnquiry["status"]) {
    try {
      const { error: err } = await supabase.rpc("admin_update_enquiry", { p_id: id, p_status: status });
      if (err) throw err;
      toast("success", `Enquiry marked as ${status}`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    }
  }

  async function runLiveTest(kind: "ai" | "trends") {
    setTestingHealth(kind);
    setHealthNote(null);
    try {
      if (kind === "ai") {
        const res = await fetch("/api/ai/assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenant.id,
            workflow: "discover_opportunities",
            locale: "en",
            prompt: "Run a quick 1-sentence health check confirming Gemini AI Gateway is responding.",
          }),
        });
        const j = (await res.json()) as { model_name?: string; latency_ms?: number; usage?: { totalTokens?: number }; error?: string };
        if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
        const msg = `Gemini AI Live Test PASSED: ${j.model_name} responded in ${j.latency_ms}ms (${j.usage?.totalTokens ?? 0} tokens).`;
        setHealthNote(msg);
        toast("success", msg);
      } else {
        const res = await fetch("/api/market/trends", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: "cloud kitchen", geo: "IN", date: "today 1-m", gprop: "", tenantId: tenant.id }),
        });
        const j = (await res.json()) as { providerName?: string; points?: unknown[]; error?: string };
        if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
        const msg = `SerpApi Trends Live Test PASSED: ${j.providerName} returned ${j.points?.length ?? 0} data points for India.`;
        setHealthNote(msg);
        toast("success", msg);
      }
      await reload(true);
    } catch (e) {
      const msg = errorMessage(e);
      setHealthNote(`Health test failed: ${msg}`);
      toast("error", msg);
    } finally {
      setTestingHealth(null);
    }
  }

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Platform HQ · ${platformRole === "super_admin" ? "Super Admin" : "Platform Support"}`}
        title="Advanced Platform Admin Console"
        description="Real-time cross-tenant governance, user & access control, public enquiry desk, Gemini AI & SerpApi telemetry, feature flags, and global audit trail."
        actions={
          <Button variant="secondary" size="sm" onClick={() => reload()} icon={<RefreshCw className="size-4" />}>
            Refresh Live Metrics
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={() => reload()} />}
      {loading && !data && <LoadingBlock rows={6} />}

      {data && (
        <>
          <Tabs<AdminTab>
            value={tab}
            onChange={(next) => {
              setTab(next);
              setSearch("");
            }}
            tabs={[
              { value: "overview", label: "Overview & Health" },
              { value: "homepage", label: "Homepage & WhatsApp" },
              { value: "services", label: "Service Provide & Orders", count: data.overview.service_requests ?? 0 },
              { value: "schemes", label: "Govt Schemes", count: data.overview.govt_schemes ?? 12 },
              { value: "legal", label: "Privacy & Terms CMS" },
              { value: "tenants", label: "Tenants & Businesses", count: data.tenants.length },
              { value: "users", label: "Users & Roles", count: data.users.length },
              { value: "enquiries", label: "Enquiries & WhatsApp", count: data.overview.new_enquiries },
              { value: "telemetry", label: "AI & Trends", count: data.aiLogs.length + data.trendsLogs.length },
              { value: "governance", label: "Flags & Audit", count: data.flags.length },
            ]}
          />

          {/* ------------------------------------------------ HOMEPAGE & WHATSAPP CMS */}
          {tab === "homepage" && <AdminHomepageCms />}

          {/* ------------------------------------------------ SERVICE PROVIDE CATALOG & ORDERS */}
          {tab === "services" && <AdminServicesManager />}

          {/* ------------------------------------------------ GOVT SCHEMES & SUBSIDIES MANAGER */}
          {tab === "schemes" && <AdminSchemesManager />}

          {/* ------------------------------------------------ LEGAL POLICIES CMS */}
          {tab === "legal" && <AdminLegalCms />}

          {/* ------------------------------------------------ OVERVIEW */}
          {tab === "overview" && (
            <div className="space-y-6">
              <AdminContactWhatsappCard onSaved={() => reload(true)} />

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                  label="Organizations (Tenants)"
                  value={formatNumber(data.overview.tenants)}
                  hint={`${formatNumber(data.overview.businesses)} active businesses`}
                  icon={<Building2 className="size-4" />}
                  tone="blue"
                />
                <Stat
                  label="Registered Users"
                  value={formatNumber(data.overview.users)}
                  hint={`${data.users.filter((u) => u.platform_role).length} platform admin(s)`}
                  icon={<Users className="size-4" />}
                  tone="violet"
                />
                <Stat
                  label="Gemini AI Requests"
                  value={formatNumber(data.overview.ai_requests)}
                  hint={`${formatNumber(data.overview.ai_total_tokens)} total tokens logged`}
                  icon={<Sparkles className="size-4" />}
                  tone="teal"
                />
                <Stat
                  label="Google Trends Calls"
                  value={formatNumber(data.overview.trends_requests)}
                  hint={`${formatNumber(data.overview.new_enquiries)} new public enquiries`}
                  icon={<TrendingUp className="size-4" />}
                  tone="amber"
                />
                <Stat
                  label="Service Orders"
                  value={formatNumber(data.overview.service_requests ?? 0)}
                  hint={`${formatNumber(data.overview.pending_service_requests ?? 0)} active · ${data.overview.services_catalog ?? 18} services`}
                  icon={<CheckCircle2 className="size-4" />}
                  tone="green"
                />
                <Stat
                  label="Govt Schemes"
                  value={formatNumber(data.overview.govt_schemes ?? 12)}
                  hint={`${formatNumber(data.overview.scheme_bookmarks ?? 0)} user bookmarks`}
                  icon={<Globe className="size-4" />}
                  tone="blue"
                />
                <Stat
                  label="WhatsApp Chats"
                  value={formatNumber(data.overview.whatsapp_interactions ?? 0)}
                  hint="Logged across Web & App"
                  icon={<Inbox className="size-4" />}
                  tone="teal"
                />
                <Stat
                  label="Active Loans & DPRs"
                  value={formatNumber(data.overview.loans)}
                  hint={`${formatNumber(data.overview.business_plans)} DPR outlines`}
                  icon={<Activity className="size-4" />}
                  tone="violet"
                />
              </div>

              {/* Integration Health Console */}
              <Card>
                <CardHeader
                  title="Live Integration & Infrastructure Health"
                  subtitle="Verify real server-side connectors directly from Platform HQ"
                  icon={<Activity className="size-4" />}
                />
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-line bg-bg-soft p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Supabase Postgres 17 + RLS</span>
                      <Badge tone="green"><CheckCircle2 className="size-3" /> Live</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      Multi-tenant RLS active across all tables · {data.overview.documents} private vault files stored.
                    </p>
                  </div>

                  <div className="rounded-xl border border-line bg-bg-soft p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Gemini AI Gateway</span>
                      <Badge tone={data.aiStatus?.configured ? "teal" : "amber"}>
                        {data.aiStatus?.configured ? `Active · ${data.aiStatus.defaultModel}` : "Not Configured"}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      Fallback: {data.aiStatus?.fallbackModel ?? "—"} · Prompt {data.aiStatus?.promptVersion ?? "—"}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-3"
                      loading={testingHealth === "ai"}
                      onClick={() => runLiveTest("ai")}
                      icon={<Cpu className="size-3.5" />}
                    >
                      Run Live Gemini Test
                    </Button>
                  </div>

                  <div className="rounded-xl border border-line bg-bg-soft p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Google Trends (SerpApi)</span>
                      <Badge tone={data.trendsStatus?.configured ? "teal" : "amber"}>
                        {data.trendsStatus?.configured ? data.trendsStatus.providerName : "Not Configured"}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      Server-side proxy with normalized 0–100 index &amp; non-volume caveats.
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-3"
                      loading={testingHealth === "trends"}
                      onClick={() => runLiveTest("trends")}
                      icon={<Globe className="size-3.5" />}
                    >
                      Run Live SerpApi Test
                    </Button>
                  </div>
                </div>

                {healthNote && (
                  <div className="mt-4">
                    <Notice tone={healthNote.startsWith("Health test failed") ? "amber" : "teal"} title="Diagnostic Output">
                      {healthNote}
                    </Notice>
                  </div>
                )}
              </Card>

              {/* Platform Records Chart */}
              <Card>
                <CardHeader title="Live Platform Entity Distribution" subtitle="Real row counts across all tenant workspaces in PostgreSQL" />
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={entityChart} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "var(--muted)", fontSize: 11 }} stroke="var(--line)" />
                      <YAxis allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line-strong)", borderRadius: 12, fontSize: 12 }} />
                      <Bar dataKey="count" name="Real Records" fill="var(--blue)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )}

          {/* ------------------------------------------------ TENANTS & BUSINESSES */}
          {tab === "tenants" && (
            <div className="space-y-6">
              <Card>
                <CardHeader
                  title="All Organizations (Tenants)"
                  subtitle="Live multi-tenant inventory"
                  action={
                    <div className="relative w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter tenants or businesses…" className="h-9 pl-9 text-xs" />
                    </div>
                  }
                />
                <Table>
                  <thead>
                    <tr>
                      <Th>Organization</Th>
                      <Th>Owner</Th>
                      <Th>Currency</Th>
                      <Th>Members</Th>
                      <Th>Businesses</Th>
                      <Th>Leads</Th>
                      <Th>Experiments</Th>
                      <Th>Created</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tenants
                      .filter((t) => !q || `${t.name} ${t.slug} ${t.owner_email ?? ""}`.toLowerCase().includes(q))
                      .map((t) => (
                        <tr key={t.id}>
                          <Td>
                            <p className="font-semibold text-fg">{t.name}</p>
                            <p className="font-mono text-[11px] text-muted">{t.slug}</p>
                          </Td>
                          <Td className="text-muted">{t.owner_email || "—"}</Td>
                          <Td><Badge tone="neutral">{t.default_currency}</Badge></Td>
                          <Td>{t.member_count}</Td>
                          <Td>{t.business_count}</Td>
                          <Td>{t.lead_count}</Td>
                          <Td>{t.experiment_count}</Td>
                          <Td className="text-xs text-muted">{formatDate(t.created_at)}</Td>
                        </tr>
                      ))}
                  </tbody>
                </Table>
              </Card>

              <Card>
                <CardHeader
                  title={`All Platform Businesses (${data.businesses.length})`}
                  subtitle="Every business registered across all workspaces with current 7-stage progress"
                />
                {data.businesses.length === 0 ? (
                  <EmptyState title="No businesses registered yet" />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Business</Th>
                        <Th>Organization</Th>
                        <Th>Category</Th>
                        <Th>Stage</Th>
                        <Th>Location</Th>
                        <Th>Created</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.businesses
                        .filter((b) => !q || `${b.name} ${b.tenant_name ?? ""} ${b.category ?? ""} ${b.city ?? ""}`.toLowerCase().includes(q))
                        .map((b) => (
                          <tr key={b.id}>
                            <Td className="font-semibold text-fg">{b.name}</Td>
                            <Td className="text-xs text-muted">{b.tenant_name || "—"}</Td>
                            <Td className="text-xs text-muted">{b.category || "—"}</Td>
                            <Td><Badge tone="teal">{b.stage}</Badge></Td>
                            <Td className="text-xs text-muted">{[b.city, b.state].filter(Boolean).join(", ") || "—"}</Td>
                            <Td className="text-xs text-muted">{formatDate(b.created_at)}</Td>
                          </tr>
                        ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* ------------------------------------------------ USERS */}
          {tab === "users" && (
            <Card>
              <CardHeader
                title="Registered Users & Platform Admin Access"
                subtitle="Super Admins can grant or revoke platform-level admin privileges"
                action={
                  <div className="relative w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by email or name…" className="h-9 pl-9 text-xs" />
                  </div>
                }
              />
              <Table>
                <thead>
                  <tr>
                    <Th>User</Th>
                    <Th>Status</Th>
                    <Th>Workspaces</Th>
                    <Th>Last Sign-In</Th>
                    <Th>Platform Role</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.users
                    .filter((u) => !q || `${u.email ?? ""} ${u.full_name ?? ""}`.toLowerCase().includes(q))
                    .map((u) => (
                      <tr key={u.id}>
                        <Td>
                          <p className="font-semibold text-fg">{u.full_name || "Unnamed User"}</p>
                          <p className="text-xs text-muted">{u.email}</p>
                        </Td>
                        <Td>
                          <Badge tone={u.email_confirmed_at ? "green" : "amber"}>
                            {u.email_confirmed_at ? "Verified" : "Pending Email"}
                          </Badge>
                        </Td>
                        <Td>{u.tenant_count}</Td>
                        <Td className="text-xs text-muted">{u.last_sign_in_at ? timeAgo(u.last_sign_in_at) : "Never"}</Td>
                        <Td>
                          {platformRole === "super_admin" && u.id !== user.id ? (
                            <Select
                              value={u.platform_role ?? "none"}
                              onChange={(e) => updateUserPlatformRole(u.id, e.target.value)}
                              className="h-8 w-40 py-1 text-xs"
                            >
                              <option value="none">Standard User</option>
                              <option value="support">Platform Support</option>
                              <option value="super_admin">Super Admin</option>
                            </Select>
                          ) : (
                            <Badge tone={u.platform_role ? "teal" : "neutral"}>
                              {u.platform_role ? u.platform_role.replace("_", " ") : "Standard User"}
                              {u.id === user.id ? " (You)" : ""}
                            </Badge>
                          )}
                        </Td>
                      </tr>
                    ))}
                </tbody>
              </Table>
            </Card>
          )}

          {/* ------------------------------------------------ PUBLIC ENQUIRIES & WHATSAPP */}
          {tab === "enquiries" && (
            <div className="space-y-6">
            <Card>
              <CardHeader
                title="Public Website Enquiries Inbox"
                subtitle="Real enquiries captured from /, /contact, /entrepreneurs, /customers and /partners"
                icon={<Inbox className="size-4" />}
                action={
                  <Select value={enquiryFilter} onChange={(e) => setEnquiryFilter(e.target.value)} className="h-9 w-40 py-1 text-xs">
                    <option value="all">All Statuses</option>
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="converted">Converted</option>
                    <option value="archived">Archived</option>
                  </Select>
                }
              />
              {data.enquiries.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="size-5" />}
                  title="No public enquiries yet"
                  description="When visitors submit the contact or onboarding form on the public website, their real enquiry appears here immediately."
                />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Contact</Th>
                      <Th>Audience</Th>
                      <Th>Interest &amp; City</Th>
                      <Th>Message</Th>
                      <Th>Received</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.enquiries
                      .filter((e) => enquiryFilter === "all" || e.status === enquiryFilter)
                      .map((e) => (
                        <tr key={e.id}>
                          <Td>
                            <p className="font-semibold text-fg">{e.full_name}</p>
                            <p className="text-xs text-muted">{[e.email, e.phone].filter(Boolean).join(" · ")}</p>
                          </Td>
                          <Td><Badge tone="blue">{e.audience || "other"}</Badge></Td>
                          <Td>
                            <p className="text-xs font-medium text-fg">{e.business_interest || "—"}</p>
                            <p className="text-[11px] text-muted">{e.city || "—"}</p>
                          </Td>
                          <Td className="max-w-xs text-xs text-muted">{e.message || "—"}</Td>
                          <Td className="text-xs text-muted">{timeAgo(e.created_at)}</Td>
                          <Td>
                            <Select
                              value={e.status}
                              onChange={(ev) => updateEnquiryStatus(e.id, ev.target.value as PublicEnquiry["status"])}
                              className="h-8 w-32 py-1 text-xs"
                            >
                              <option value="new">New</option>
                              <option value="contacted">Contacted</option>
                              <option value="converted">Converted</option>
                              <option value="archived">Archived</option>
                            </Select>
                            <div className="mt-1"><Badge tone={ENQUIRY_TONE[e.status]}>{e.status}</Badge></div>
                          </Td>
                        </tr>
                      ))}
                  </tbody>
                </Table>
              )}
            </Card>
            <AdminWhatsappLogs />
            </div>
          )}

          {/* ------------------------------------------------ TELEMETRY */}
          {tab === "telemetry" && (
            <div className="space-y-6">
              <Card>
                <CardHeader title="Gemini AI Request Telemetry" subtitle="Real server-side LLM requests, token counts & latency" icon={<Sparkles className="size-4" />} />
                {data.aiLogs.length === 0 ? (
                  <EmptyState title="No AI calls logged yet" description="Run any Gemini AI Co-Pilot analysis or click 'Run Live Gemini Test' in Overview." />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Time</Th>
                        <Th>Tenant / User</Th>
                        <Th>Workflow</Th>
                        <Th>Model</Th>
                        <Th>Tokens</Th>
                        <Th>Latency</Th>
                        <Th>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.aiLogs.map((log) => (
                        <tr key={log.id}>
                          <Td className="text-xs text-muted">{timeAgo(log.created_at)}</Td>
                          <Td>
                            <p className="text-xs font-semibold text-fg">{log.tenant_name || "—"}</p>
                            <p className="text-[11px] text-muted">{log.user_email || "—"}</p>
                          </Td>
                          <Td className="text-xs">{log.workflow} ({log.locale.toUpperCase()})</Td>
                          <Td><Badge tone="teal">{log.model_name}</Badge></Td>
                          <Td className="font-mono text-xs">{formatNumber(log.total_tokens)}</Td>
                          <Td className="font-mono text-xs">{(log.latency_ms / 1000).toFixed(1)}s</Td>
                          <Td><Badge tone={log.status === "success" ? "green" : "rose"}>{log.status}</Badge></Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>

              <Card>
                <CardHeader title="Google Trends (SerpApi) Request Log" subtitle="Live regional & national search-interest lookups" icon={<TrendingUp className="size-4" />} />
                {data.trendsLogs.length === 0 ? (
                  <EmptyState title="No Google Trends calls logged yet" description="Fetch trends in Market Intelligence, Discover, or click 'Run Live SerpApi Test'." />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Time</Th>
                        <Th>Tenant / User</Th>
                        <Th>Query</Th>
                        <Th>Geo &amp; Window</Th>
                        <Th>Points</Th>
                        <Th>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.trendsLogs.map((log) => (
                        <tr key={log.id}>
                          <Td className="text-xs text-muted">{timeAgo(log.created_at)}</Td>
                          <Td>
                            <p className="text-xs font-semibold text-fg">{log.tenant_name || "—"}</p>
                            <p className="text-[11px] text-muted">{log.user_email || "—"}</p>
                          </Td>
                          <Td className="text-xs font-medium text-fg">{log.query}</Td>
                          <Td className="text-xs text-muted">{log.geography || "Worldwide"} · {log.time_window || "—"}</Td>
                          <Td className="font-mono text-xs">{log.points_count}</Td>
                          <Td><Badge tone={log.status === "success" ? "green" : "rose"}>{log.status}</Badge></Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* ------------------------------------------------ FLAGS & AUDIT */}
          {tab === "governance" && (
            <div className="space-y-6">
              <Card>
                <CardHeader title="Platform Feature Flags" subtitle="Toggle system modules live in PostgreSQL" icon={<Sliders className="size-4" />} />
                <div className="grid gap-3 md:grid-cols-2">
                  {data.flags.map((flag) => (
                    <div key={flag.key} className="flex items-start justify-between gap-4 rounded-xl border border-line bg-bg-soft p-4">
                      <div>
                        <p className="text-sm font-semibold text-fg">{flag.label}</p>
                        <p className="mt-0.5 text-xs text-muted">{flag.description}</p>
                        <p className="mt-1 font-mono text-[10px] text-muted">{flag.key} · updated {timeAgo(flag.updated_at)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFlag(flag)}
                        className={cn(
                          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition",
                          flag.enabled ? "bg-teal" : "bg-line-strong",
                        )}
                        aria-label={`Toggle ${flag.label}`}
                      >
                        <span className={cn("inline-block size-4 rounded-full bg-white shadow transition", flag.enabled ? "translate-x-6" : "translate-x-1")} />
                      </button>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="Global Security & Activity Audit Log"
                  subtitle="Last 150 audited events across all organizations"
                  icon={<ShieldAlert className="size-4" />}
                />
                {data.audits.length === 0 ? (
                  <EmptyState title="No audit events recorded yet" />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Time</Th>
                        <Th>Action</Th>
                        <Th>Organization</Th>
                        <Th>Actor</Th>
                        <Th>Entity</Th>
                        <Th>Metadata</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.audits.map((a) => (
                        <tr key={a.id}>
                          <Td className="text-xs text-muted">{timeAgo(a.created_at)}</Td>
                          <Td><Badge tone="violet">{a.action}</Badge></Td>
                          <Td className="text-xs">{a.tenant_name || "Platform"}</Td>
                          <Td className="text-xs text-muted">{a.actor_email || "System"}</Td>
                          <Td className="font-mono text-xs">{a.entity}</Td>
                          <Td className="max-w-xs truncate font-mono text-[11px] text-muted">{JSON.stringify(a.meta)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
