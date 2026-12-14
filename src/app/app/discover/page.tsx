"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Edit3,
  FileText,
  Info,
  Lightbulb,
  Lock,
  Plus,
  Printer,
  Save,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  EvidenceBadge,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Progress,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  Textarea,
  Th,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { InlineTrendsCheck } from "@/components/inline-trends-button";
import { SixStepDiscoveryWizard } from "@/components/six-step-discovery-wizard";
import { useWorkspace } from "@/components/workspace";
import type { AiDecisionOutput } from "@/lib/ai-gateway";
import { scoreOpportunity, SCORE_WEIGHTS } from "@/lib/scoring";
import { cn, errorMessage, formatDate, formatMoney, formatNumber, pct, toNum } from "@/lib/utils";
import type { Business } from "@/lib/types";

/* ------------------------------------------------------------------ Types */

type EvidenceClass = "official" | "observed" | "modelled" | "platform_estimate" | "assumption";
type OpportunityStatus = "idea" | "shortlisted" | "selected" | "rejected";
type RiskTolerance = "low" | "medium" | "high";
type DiscoverTab = "wizard" | "profile" | "opportunities" | "compare" | "plans";
type BusinessPlanStatus = "draft" | "in_review" | "final";

type EntrepreneurProfile = {
  id: string;
  tenant_id: string;
  user_id: string;
  skills: string[];
  experience_years: number | null;
  interests: string[];
  investment_min: number | string | null;
  investment_max: number | string | null;
  currency: string;
  location: string | null;
  target_state_geo?: string | null;
  catchment_type?: string | null;
  commitment_type?: "full_time" | "part_time" | "weekend" | null;
  hours_per_week: number | null;
  income_goal_monthly: number | string | null;
  risk_tolerance: RiskTolerance | null;
  timeline_months: number | null;
  funding_source?: "self_funded" | "bank_loan" | "govt_scheme" | "mixed" | null;
  business_goal?: string | null;
  assets: string | null;
  supplier_relationships: string | null;
  created_at: string;
  updated_at: string;
};

type Opportunity = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  title: string;
  category: string | null;
  description: string | null;
  est_investment: number | string | null;
  est_monthly_revenue: number | string | null;
  est_monthly_cost: number | string | null;
  demand_score: number | null;
  competition_score: number | null;
  skill_fit: number | null;
  risk_score: number | null;
  evidence_class: EvidenceClass;
  evidence_notes: string | null;
  status: OpportunityStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type BusinessPlan = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  opportunity_id: string | null;
  title: string;
  business_model: string | null;
  market_analysis: string | null;
  investment_breakdown: Record<string, unknown>;
  revenue_projection: Record<string, unknown>;
  operations_plan: string | null;
  manpower_plan: string | null;
  legal_requirements: string | null;
  funding_options: string | null;
  risk_mitigation: string | null;
  roadmap_90d: string | null;
  status: BusinessPlanStatus;
  generated_by_ai: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type DiscoverPayload = {
  profile: EntrepreneurProfile | null;
  opportunities: Opportunity[];
  businessPlans: BusinessPlan[];
};

const PLAN_STATUS_META: Record<BusinessPlanStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  in_review: { label: "In Review", tone: "amber" },
  final: { label: "Final", tone: "teal" },
};

const EVIDENCE_OPTIONS: { value: EvidenceClass; label: string }[] = [
  { value: "official", label: "Official (Govt / Statutory)" },
  { value: "observed", label: "Observed (Primary Research)" },
  { value: "modelled", label: "Modelled (Structured Calculation)" },
  { value: "platform_estimate", label: "Platform Estimate" },
  { value: "assumption", label: "Assumption (Unverified)" },
];

const STATUS_META: Record<OpportunityStatus, { label: string; tone: Tone }> = {
  idea: { label: "Idea", tone: "neutral" },
  shortlisted: { label: "Shortlisted", tone: "violet" },
  selected: { label: "Selected", tone: "teal" },
  rejected: { label: "Rejected", tone: "rose" },
};

const CONFIDENCE_TONE: Record<string, Tone> = {
  high: "green",
  medium: "amber",
  low: "rose",
};

/* ------------------------------------------------------------------ Helpers */

function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function parseOptNum(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function parseOptInt(raw: string): number | null {
  const n = parseOptNum(raw);
  return n === null ? null : Math.round(n);
}

function toOptStr(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  return String(v);
}

function calcNetMargin(o: Opportunity): number | null {
  if (o.est_monthly_revenue === null || o.est_monthly_revenue === "" || o.est_monthly_cost === null || o.est_monthly_cost === "") {
    return null;
  }
  return toNum(o.est_monthly_revenue) - toNum(o.est_monthly_cost);
}

function calcPaybackMonths(o: Opportunity): number | null {
  const net = calcNetMargin(o);
  if (net === null || o.est_investment === null || o.est_investment === "") return null;
  const inv = toNum(o.est_investment);
  if (inv <= 0) return null;
  if (net <= 0) return Infinity;
  return inv / net;
}

/* ------------------------------------------------------------------ Page */

export default function DiscoverPage() {
  const { supabase, tenant, user, profile: userProfile, businesses, business, businessId, setBusinessId, refreshBusinesses, can, t } = useWorkspace();
  const toast = useToast();
  const currency = tenant.default_currency || "INR";

  const [tab, setTab] = useState<DiscoverTab>("wizard");
  const [statusFilter, setStatusFilter] = useState<"all" | OpportunityStatus>("all");
  const [sortBy, setSortBy] = useState<"score" | "recent" | "investment">("score");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Opportunity modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOpp, setEditingOpp] = useState<Opportunity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Opportunity | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [creatingBusinessId, setCreatingBusinessId] = useState<string | null>(null);

  // Compare shortlist manual selection (null = auto-select up to 4 shortlisted/selected)
  const [manualCompareIds, setManualCompareIds] = useState<string[] | null>(null);

  const { data, error, loading, reload } = useAsync<DiscoverPayload>(async () => {
    const [profileRes, oppsRes, plansRes] = await Promise.all([
      supabase
        .from("entrepreneur_profiles")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("opportunities")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("business_plans")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("updated_at", { ascending: false }),
    ]);
    return {
      profile: must(profileRes) as EntrepreneurProfile | null,
      opportunities: (must(oppsRes) ?? []) as Opportunity[],
      businessPlans: (must(plansRes) ?? []) as BusinessPlan[],
    };
  }, [tenant.id, user.id]);

  const profile = data?.profile ?? null;
  const opportunities = useMemo(() => data?.opportunities ?? [], [data?.opportunities]);
  const businessPlans = useMemo(() => data?.businessPlans ?? [], [data?.businessPlans]);
  const budgetMax = useMemo(() => {
    if (!profile || profile.investment_max === null || profile.investment_max === "") return null;
    const n = toNum(profile.investment_max);
    return n > 0 ? n : null;
  }, [profile]);

  const businessMap = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);

  const scoredList = useMemo(
    () =>
      opportunities.map((opp) => ({
        opp,
        scored: scoreOpportunity(opp, budgetMax),
      })),
    [opportunities, budgetMax],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<OpportunityStatus, number> = { idea: 0, shortlisted: 0, selected: 0, rejected: 0 };
    for (const o of opportunities) counts[o.status] += 1;
    return counts;
  }, [opportunities]);

  const visibleOpportunities = useMemo(() => {
    const filtered = statusFilter === "all" ? scoredList : scoredList.filter((item) => item.opp.status === statusFilter);
    return [...filtered].sort((a, b) => {
      if (sortBy === "score") {
        const sa = a.scored.score ?? -1;
        const sb = b.scored.score ?? -1;
        if (sb !== sa) return sb - sa;
      } else if (sortBy === "investment") {
        const ia = a.opp.est_investment !== null && a.opp.est_investment !== "" ? toNum(a.opp.est_investment) : Number.MAX_SAFE_INTEGER;
        const ib = b.opp.est_investment !== null && b.opp.est_investment !== "" ? toNum(b.opp.est_investment) : Number.MAX_SAFE_INTEGER;
        if (ia !== ib) return ia - ib;
      }
      return new Date(b.opp.updated_at).getTime() - new Date(a.opp.updated_at).getTime();
    });
  }, [scoredList, statusFilter, sortBy]);

  const shortlistedCount = statusCounts.shortlisted + statusCounts.selected;

  // Derived comparison selection (2-4 items)
  const compareIds = useMemo(() => {
    const validIds = new Set(opportunities.map((o) => o.id));
    if (manualCompareIds !== null) {
      return manualCompareIds.filter((id) => validIds.has(id)).slice(0, 4);
    }
    const preferred = scoredList
      .filter((x) => x.opp.status === "selected" || x.opp.status === "shortlisted")
      .sort((a, b) => (b.scored.score ?? -1) - (a.scored.score ?? -1))
      .map((x) => x.opp.id);
    if (preferred.length >= 2) return preferred.slice(0, 4);
    const fallback = scoredList
      .filter((x) => x.opp.status !== "rejected")
      .sort((a, b) => (b.scored.score ?? -1) - (a.scored.score ?? -1))
      .map((x) => x.opp.id);
    return fallback.slice(0, Math.min(4, fallback.length));
  }, [opportunities, manualCompareIds, scoredList]);

  const comparedItems = useMemo(
    () =>
      compareIds
        .map((id) => scoredList.find((x) => x.opp.id === id))
        .filter((x): x is (typeof scoredList)[number] => Boolean(x)),
    [compareIds, scoredList],
  );

  function toggleCompare(id: string) {
    const current = compareIds;
    if (current.includes(id)) {
      setManualCompareIds(current.filter((x) => x !== id));
    } else {
      if (current.length >= 4) {
        toast("info", "You can compare up to 4 opportunities side-by-side.");
        return;
      }
      setManualCompareIds([...current, id]);
    }
  }

  function openCreateModal() {
    setEditingOpp(null);
    setModalOpen(true);
  }

  function openEditModal(opp: Opportunity) {
    setEditingOpp(opp);
    setModalOpen(true);
  }

  async function handleDeleteOpportunity() {
    if (!deleteTarget) return;
    if (!can.write) {
      toast("error", "Your role does not have permission to delete opportunities.");
      return;
    }
    setDeleting(true);
    try {
      const res = await supabase.from("opportunities").delete().eq("id", deleteTarget.id).eq("tenant_id", tenant.id);
      if (res.error) throw new Error(res.error.message);
      toast("success", `Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  async function handleCreateBusinessFromOpportunity(opp: Opportunity) {
    if (!can.write) {
      toast("error", "Your role does not have permission to create a business.");
      return;
    }
    setCreatingBusinessId(opp.id);
    try {
      const insertRes = await supabase
        .from("businesses")
        .insert({
          tenant_id: tenant.id,
          name: opp.title.trim(),
          category: opp.category?.trim() || null,
          stage: opp.status === "selected" ? "validating" : "idea",
          city: profile?.location?.trim() || null,
          description: opp.description?.trim() || null,
          goals:
            opp.est_monthly_revenue !== null && opp.est_monthly_revenue !== ""
              ? `Monthly revenue assumption: ${formatMoney(opp.est_monthly_revenue, currency)}`
              : null,
        })
        .select("*")
        .single();

      const created = must(insertRes) as Business;

      // Link opportunity to the newly created business so traceability is preserved
      await supabase
        .from("opportunities")
        .update({ business_id: created.id })
        .eq("id", opp.id)
        .eq("tenant_id", tenant.id);

      await refreshBusinesses();
      setBusinessId(created.id);
      await reload(true);
      toast("success", `Created business "${created.name}" and switched active workspace context.`);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setCreatingBusinessId(null);
    }
  }

  async function handleApplyAiOpportunity(output: AiDecisionOutput) {
    if (!can.write) {
      throw new Error("Your role does not have permission to save opportunities.");
    }
    const top = output.recommendations[0];
    const title = (top?.title || output.draft?.title || "").trim();
    if (!title) {
      throw new Error("Gemini did not return a recommendation to save.");
    }
    const description = (top?.detail || output.summary || "").trim() || null;
    const evidenceNotes = [
      `Generated by Gemini (${output.model_name}, ${output.confidence} confidence).`,
      output.assumptions.length ? `Assumptions: ${output.assumptions.slice(0, 3).join("; ")}` : "",
      output.unknowns.length ? `Unknowns: ${output.unknowns.slice(0, 2).join("; ")}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    const { error: insErr } = await supabase.from("opportunities").insert({
      tenant_id: tenant.id,
      business_id: businessId,
      title,
      description,
      evidence_class: "modelled",
      evidence_notes: evidenceNotes || null,
      status: "idea",
    });
    if (insErr) throw new Error(insErr.message);
    toast("success", `Saved "${title}" as a new opportunity.`);
    setTab("opportunities");
    await reload(true);
  }

  const profileCompleteness = useMemo(() => computeProfileCompleteness(profile), [profile]);

  const topScore = useMemo(() => {
    const scores = scoredList.map((s) => s.scored.score).filter((v): v is number => v !== null);
    return scores.length ? Math.max(...scores) : null;
  }, [scoredList]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 1 · Discover & Plan"
        title={t("nav.discover")}
        description="Define your founder constraints, score real business opportunities with transparent weights, and compare shortlisted ideas side-by-side."
        actions={
          <>
            <InlineAiAssist
              workflow="discover_opportunities"
              buttonLabel="AI Idea Recommender"
              title="Gemini AI Opportunity Recommender"
              applyLabel="Save Top Recommendation as Opportunity"
              onApply={can.write ? handleApplyAiOpportunity : undefined}
            />
            <Button variant="secondary" icon={<UserCheck className="size-4" />} onClick={() => setTab("profile")}>
              Profile {profileCompleteness.percent}%
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={openCreateModal} disabled={!can.write} title={!can.write ? "Read-only role" : undefined}>
              New opportunity
            </Button>
          </>
        }
      />

      {!can.write && (
        <Notice tone="amber" title="Read-only access" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
          Your workspace role can view opportunities and maintain your own founder profile, but cannot create, edit, or convert opportunities into businesses.
        </Notice>
      )}

      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {loading && !data ? (
        <LoadingBlock rows={5} />
      ) : (
        <>
          {/* Summary strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Founder profile"
              value={`${profileCompleteness.percent}%`}
              hint={`${profileCompleteness.filled} of ${profileCompleteness.total} fields completed`}
              icon={<UserCheck className="size-4" />}
              tone="teal"
            />
            <Stat
              label="Opportunities logged"
              value={formatNumber(opportunities.length)}
              hint={`${statusCounts.idea} ideas · ${statusCounts.rejected} rejected`}
              icon={<Lightbulb className="size-4" />}
              tone="violet"
            />
            <Stat
              label="Shortlisted & selected"
              value={formatNumber(shortlistedCount)}
              hint={`${statusCounts.shortlisted} shortlisted · ${statusCounts.selected} selected`}
              icon={<Compass className="size-4" />}
              tone="blue"
            />
            <Stat
              label="Highest explainable score"
              value={topScore !== null ? `${topScore} / 100` : "—"}
              hint={budgetMax ? `Budget cap: ${formatMoney(budgetMax, currency, true)}` : "Set budget cap in profile"}
              icon={<Sparkles className="size-4" />}
              tone="green"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs<DiscoverTab>
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "wizard", label: "6-Step AI & Trends Discovery" },
                { value: "opportunities", label: "Opportunities", count: opportunities.length },
                { value: "compare", label: "Compare Shortlist", count: comparedItems.length },
                { value: "plans", label: "Business Plan / DPR", count: businessPlans.length },
                { value: "profile", label: "Founder Profile", count: profileCompleteness.filled },
              ]}
            />
          </div>

          {/* ---------------------------------------------------------- TAB 0: 6-STEP WIZARD */}
          {tab === "wizard" && (
            <SixStepDiscoveryWizard
              key={profile ? `wiz-${profile.id}-${profile.updated_at}` : `wiz-new-${tenant.id}`}
              initialProfile={profile}
              onWorkspaceChanged={async () => {
                await reload(true);
              }}
            />
          )}

          {/* ---------------------------------------------------------- TAB 1: PROFILE */}
          {tab === "profile" && (
            <EntrepreneurProfileForm
              key={profile ? `${profile.id}-${profile.updated_at}` : `new-${tenant.id}-${user.id}`}
              profile={profile}
              currency={currency}
              tenantId={tenant.id}
              userId={user.id}
              onSaved={async () => {
                await reload(true);
              }}
            />
          )}

          {/* ---------------------------------------------------------- TAB 2: OPPORTUNITIES */}
          {tab === "opportunities" && (
            <div className="space-y-4">
              <Notice tone="amber" title="Estimates are models & assumptions — not profit guarantees" icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />}>
                Financial estimates (investment, monthly revenue, monthly cost, and payback months) and explainable scores are calculated solely from your entered inputs and weighted criteria (Demand {Math.round(SCORE_WEIGHTS.demand * 100)}%, Skill Fit {Math.round(SCORE_WEIGHTS.skill * 100)}%, Unit Economics {Math.round(SCORE_WEIGHTS.economics * 100)}%, Competitive Room {Math.round(SCORE_WEIGHTS.competition * 100)}%, Risk {Math.round(SCORE_WEIGHTS.risk * 100)}%). They do not guarantee market demand, revenue, or profitability.
              </Notice>

              {/* Filter bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["all", "idea", "shortlisted", "selected", "rejected"] as const).map((st) => {
                    const count = st === "all" ? opportunities.length : statusCounts[st];
                    const active = statusFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize transition",
                          active
                            ? "border-violet/50 bg-violet/15 text-fg"
                            : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                        )}
                      >
                        <span>{st}</span>
                        <span className="rounded-full bg-surface-2 px-1.5 py-0.2 text-[10px] text-muted">{count}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted">Sort:</span>
                  <Select
                    aria-label="Sort opportunities"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as "score" | "recent" | "investment")}
                    className="h-9 w-44 py-1 text-xs"
                  >
                    <option value="score">Highest score</option>
                    <option value="investment">Lowest investment</option>
                    <option value="recent">Most recently updated</option>
                  </Select>
                </div>
              </div>

              {opportunities.length === 0 ? (
                <EmptyState
                  icon={<Lightbulb className="size-5" />}
                  title="No opportunities logged yet"
                  description="Capture your first real business idea with estimated investment, revenue/cost assumptions, and evidence quality so Thryeve can compute an explainable score."
                  action={
                    <Button icon={<Plus className="size-4" />} onClick={openCreateModal} disabled={!can.write}>
                      Add first opportunity
                    </Button>
                  }
                />
              ) : visibleOpportunities.length === 0 ? (
                <EmptyState
                  icon={<Compass className="size-5" />}
                  title={`No "${statusFilter}" opportunities`}
                  description="Change the status filter above or add a new opportunity."
                  action={
                    <Button variant="secondary" size="sm" onClick={() => setStatusFilter("all")}>
                      Show all opportunities
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {visibleOpportunities.map(({ opp, scored }) => {
                    const expanded = expandedId === opp.id;
                    const netMargin = calcNetMargin(opp);
                    const payback = calcPaybackMonths(opp);
                    const linkedBusiness = opp.business_id ? businessMap.get(opp.business_id) : null;
                    const canPromote = opp.status === "shortlisted" || opp.status === "selected";
                    const exceedsBudget =
                      budgetMax !== null && opp.est_investment !== null && opp.est_investment !== "" && toNum(opp.est_investment) > budgetMax;

                    return (
                      <Card key={opp.id} className="flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          {/* Card top row */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone={STATUS_META[opp.status].tone}>{STATUS_META[opp.status].label}</Badge>
                                <EvidenceBadge value={opp.evidence_class} />
                                <Badge tone={CONFIDENCE_TONE[scored.confidence] ?? "neutral"}>
                                  {scored.confidence} confidence
                                </Badge>
                                {opp.category && <Badge tone="neutral">{opp.category}</Badge>}
                                {linkedBusiness && (
                                  <Badge tone="blue">
                                    <Building2 className="size-3" />
                                    {linkedBusiness.name}
                                  </Badge>
                                )}
                              </div>
                              <h3 className="mt-2 font-display text-base font-semibold text-fg">{opp.title}</h3>
                              {opp.description && <p className="mt-1 text-xs leading-relaxed text-muted">{opp.description}</p>}
                            </div>

                            {/* Explainable score pill */}
                            <div className="shrink-0 rounded-2xl border border-line bg-bg-soft px-3.5 py-2 text-center">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Score</p>
                              <p className="font-display text-2xl font-bold text-fg">
                                {scored.score !== null ? scored.score : "—"}
                              </p>
                              <p className="text-[10px] text-muted">
                                {Math.round(scored.completeness * 100)}% inputs
                              </p>
                            </div>
                          </div>

                          {/* Financial snapshot */}
                          <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-bg-soft/80 p-3 text-xs sm:grid-cols-4">
                            <div>
                              <p className="text-[11px] text-muted">Est. investment</p>
                              <p className={cn("mt-0.5 font-semibold text-fg", exceedsBudget && "text-amber")}>
                                {formatMoney(opp.est_investment, currency, true)}
                              </p>
                              {exceedsBudget && <p className="text-[10px] text-amber">Over budget cap</p>}
                            </div>
                            <div>
                              <p className="text-[11px] text-muted">Est. monthly rev.</p>
                              <p className="mt-0.5 font-semibold text-fg">{formatMoney(opp.est_monthly_revenue, currency, true)}</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-muted">Est. monthly net</p>
                              <p
                                className={cn(
                                  "mt-0.5 font-semibold",
                                  netMargin === null ? "text-muted" : netMargin > 0 ? "text-teal" : "text-rose",
                                )}
                              >
                                {netMargin === null ? "—" : formatMoney(netMargin, currency, true)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-muted">Est. payback</p>
                              <p className="mt-0.5 font-semibold text-fg">
                                {payback === null
                                  ? "—"
                                  : !Number.isFinite(payback)
                                    ? "Not profitable"
                                    : `${payback.toFixed(1)} mo`}
                              </p>
                            </div>
                          </div>

                          {/* Evidence notes */}
                          {opp.evidence_notes && (
                            <p className="rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-xs text-muted">
                              <span className="font-medium text-fg">Evidence notes: </span>
                              {opp.evidence_notes}
                            </p>
                          )}

                          {/* Explainable factor breakdown toggle */}
                          <div>
                            <button
                              type="button"
                              onClick={() => setExpandedId(expanded ? null : opp.id)}
                              className="flex w-full items-center justify-between rounded-xl border border-line px-3 py-2 text-xs font-medium text-muted transition hover:border-line-strong hover:text-fg"
                            >
                              <span className="flex items-center gap-1.5">
                                <Scale className="size-3.5 text-violet" />
                                Explainable score breakdown ({scored.factors.filter((f) => f.value !== null).length}/{scored.factors.length} factors)
                              </span>
                              {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                            </button>

                            {expanded && (
                              <div className="mt-2 space-y-2.5 rounded-xl border border-line bg-bg-soft p-3">
                                {scored.factors.map((f) => {
                                  const valPct = f.value === null ? 0 : Math.max(0, Math.min(100, (f.value / 10) * 100));
                                  return (
                                    <div key={f.label} className="space-y-1">
                                      <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-medium text-fg">
                                          {f.label}{" "}
                                          <span className="font-normal text-muted">({Math.round(f.weight * 100)}% wt)</span>
                                        </span>
                                        <span className="font-mono text-xs text-fg">
                                          {f.value === null ? "Not set" : `${f.value.toFixed(1)} / 10`}
                                        </span>
                                      </div>
                                      <Progress
                                        value={valPct}
                                        tone={f.value === null ? "amber" : f.value >= 7 ? "teal" : f.value >= 4 ? "violet" : "amber"}
                                      />
                                      <p className="text-[11px] text-muted">{f.note}</p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Actions footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                          <span className="text-[11px] text-muted">Updated {formatDate(opp.updated_at)}</span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <InlineTrendsCheck defaultQuery={opp.title} buttonLabel="Trends" />
                            {canPromote && (
                              <Button
                                size="sm"
                                variant="primary"
                                icon={<Building2 className="size-3.5" />}
                                loading={creatingBusinessId === opp.id}
                                disabled={!can.write || (creatingBusinessId !== null && creatingBusinessId !== opp.id)}
                                onClick={() => handleCreateBusinessFromOpportunity(opp)}
                              >
                                Create business from this
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Edit3 className="size-3.5" />}
                              disabled={!can.write}
                              onClick={() => openEditModal(opp)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Trash2 className="size-3.5 text-rose" />}
                              disabled={!can.write}
                              onClick={() => setDeleteTarget(opp)}
                              aria-label={`Delete ${opp.title}`}
                            />
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------- TAB 3: COMPARE SHORTLIST */}
          {tab === "compare" && (
            <div className="space-y-4">
              <Notice tone="amber" title="Assumption-based comparison" icon={<Info className="mt-0.5 size-4 shrink-0 text-amber" />}>
                Side-by-side economics and scores are computed strictly from the estimates and evidence class you recorded. Validate demand with real customers in Validation Lab before committing capital.
              </Notice>

              {opportunities.length < 2 ? (
                <EmptyState
                  icon={<ArrowRightLeft className="size-5" />}
                  title="Add at least 2 opportunities to compare"
                  description="Log two or more real business opportunities (and shortlist your top candidates) to evaluate investment, margins, payback period, and risk side-by-side."
                  action={
                    <Button icon={<Plus className="size-4" />} onClick={openCreateModal} disabled={!can.write}>
                      Add opportunity
                    </Button>
                  }
                />
              ) : (
                <>
                  {/* Selector card */}
                  <Card>
                    <CardHeader
                      title="Select 2 to 4 opportunities to compare"
                      subtitle={`Selected ${compareIds.length} of 4 maximum · Shortlisted & selected ideas are prioritized by default.`}
                      icon={<ArrowRightLeft className="size-4" />}
                      action={
                        manualCompareIds !== null && (
                          <Button size="sm" variant="ghost" onClick={() => setManualCompareIds(null)}>
                            Reset selection
                          </Button>
                        )
                      }
                    />
                    <div className="flex flex-wrap gap-2">
                      {scoredList.map(({ opp, scored }) => {
                        const checked = compareIds.includes(opp.id);
                        const disabled = !checked && compareIds.length >= 4;
                        return (
                          <button
                            key={opp.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => toggleCompare(opp.id)}
                            className={cn(
                              "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-45",
                              checked
                                ? "border-violet/60 bg-violet/15 text-fg"
                                : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                            )}
                          >
                            <span
                              className={cn(
                                "grid size-4 place-items-center rounded border text-[10px]",
                                checked ? "border-violet bg-violet text-white" : "border-line-strong bg-surface",
                              )}
                            >
                              {checked ? "✓" : ""}
                            </span>
                            <span className="font-medium">{opp.title}</span>
                            <Badge tone={STATUS_META[opp.status].tone}>{STATUS_META[opp.status].label}</Badge>
                            {scored.score !== null && <span className="font-mono text-[11px] text-muted">{scored.score}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </Card>

                  {comparedItems.length < 2 ? (
                    <EmptyState
                      icon={<Scale className="size-5" />}
                      title="Select at least 2 opportunities above"
                      description="Check 2 to 4 opportunities in the selector to inspect their financials, scores, and evidence quality side-by-side."
                    />
                  ) : (
                    <ComparisonMatrix
                      items={comparedItems}
                      currency={currency}
                      budgetMax={budgetMax}
                      canWrite={can.write}
                      creatingBusinessId={creatingBusinessId}
                      onCreateBusiness={handleCreateBusinessFromOpportunity}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------- TAB 4: BUSINESS PLAN / DPR */}
          {tab === "plans" && (
            <BusinessPlansTab
              plans={businessPlans}
              opportunities={opportunities}
              businesses={businesses}
              tenantId={tenant.id}
              tenantName={tenant.name}
              businessId={businessId}
              activeBusinessName={business?.name ?? null}
              locale={userProfile.locale ?? "en"}
              canWrite={can.write}
              onReload={async () => {
                await reload(true);
              }}
            />
          )}
        </>
      )}

      {/* Opportunity Create / Edit Modal */}
      <OpportunityModal
        key={modalOpen ? (editingOpp ? `edit-${editingOpp.id}-${editingOpp.updated_at}` : "create-new") : "closed"}
        open={modalOpen}
        opportunity={editingOpp}
        currency={currency}
        budgetMax={budgetMax}
        tenantId={tenant.id}
        businessId={businessId}
        canWrite={can.write}
        onClose={() => setModalOpen(false)}
        onSaved={async () => {
          setModalOpen(false);
          await reload(true);
        }}
      />

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete opportunity"
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteOpportunity}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Are you sure you want to permanently remove <span className="font-semibold text-fg">{deleteTarget?.title}</span>? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ Profile completeness helper */

function computeProfileCompleteness(profile: EntrepreneurProfile | null) {
  const checks = [
    Boolean(profile && profile.skills.length > 0),
    Boolean(profile && profile.interests.length > 0),
    Boolean(profile && profile.experience_years !== null),
    Boolean(profile && profile.investment_min !== null && profile.investment_min !== ""),
    Boolean(profile && profile.investment_max !== null && profile.investment_max !== ""),
    Boolean(profile && profile.location?.trim()),
    Boolean(profile && profile.hours_per_week !== null),
    Boolean(profile && profile.income_goal_monthly !== null && profile.income_goal_monthly !== ""),
    Boolean(profile && profile.risk_tolerance),
    Boolean(profile && profile.timeline_months !== null),
    Boolean(profile && profile.assets?.trim()),
    Boolean(profile && profile.supplier_relationships?.trim()),
  ];
  const filled = checks.filter(Boolean).length;
  const total = checks.length;
  return { filled, total, percent: Math.round((filled / total) * 100) };
}

/* ------------------------------------------------------------------ Entrepreneur Profile Tab */

function EntrepreneurProfileForm({
  profile,
  currency,
  tenantId,
  userId,
  onSaved,
}: {
  profile: EntrepreneurProfile | null;
  currency: string;
  tenantId: string;
  userId: string;
  onSaved: () => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const [skillsText, setSkillsText] = useState((profile?.skills ?? []).join(", "));
  const [interestsText, setInterestsText] = useState((profile?.interests ?? []).join(", "));
  const [experienceYears, setExperienceYears] = useState(toOptStr(profile?.experience_years));
  const [investmentMin, setInvestmentMin] = useState(toOptStr(profile?.investment_min));
  const [investmentMax, setInvestmentMax] = useState(toOptStr(profile?.investment_max));
  const [location, setLocation] = useState(profile?.location ?? "");
  const [hoursPerWeek, setHoursPerWeek] = useState(toOptStr(profile?.hours_per_week));
  const [incomeGoal, setIncomeGoal] = useState(toOptStr(profile?.income_goal_monthly));
  const [riskTolerance, setRiskTolerance] = useState<"" | RiskTolerance>(profile?.risk_tolerance ?? "");
  const [timelineMonths, setTimelineMonths] = useState(toOptStr(profile?.timeline_months));
  const [assets, setAssets] = useState(profile?.assets ?? "");
  const [supplierRelationships, setSupplierRelationships] = useState(profile?.supplier_relationships ?? "");
  const [saving, setSaving] = useState(false);

  const skillTags = useMemo(() => parseTags(skillsText), [skillsText]);
  const interestTags = useMemo(() => parseTags(interestsText), [interestsText]);

  const liveCompleteness = useMemo(() => {
    const checks = [
      skillTags.length > 0,
      interestTags.length > 0,
      experienceYears.trim() !== "",
      investmentMin.trim() !== "",
      investmentMax.trim() !== "",
      location.trim() !== "",
      hoursPerWeek.trim() !== "",
      incomeGoal.trim() !== "",
      riskTolerance !== "",
      timelineMonths.trim() !== "",
      assets.trim() !== "",
      supplierRelationships.trim() !== "",
    ];
    const filled = checks.filter(Boolean).length;
    return { filled, total: checks.length, percent: Math.round((filled / checks.length) * 100) };
  }, [
    skillTags,
    interestTags,
    experienceYears,
    investmentMin,
    investmentMax,
    location,
    hoursPerWeek,
    incomeGoal,
    riskTolerance,
    timelineMonths,
    assets,
    supplierRelationships,
  ]);

  function removeTag(kind: "skills" | "interests", tag: string) {
    const next = (kind === "skills" ? skillTags : interestTags).filter((t) => t !== tag).join(", ");
    if (kind === "skills") setSkillsText(next);
    else setInterestsText(next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const minVal = parseOptNum(investmentMin);
    const maxVal = parseOptNum(investmentMax);
    const expVal = parseOptInt(experienceYears);
    const hoursVal = parseOptInt(hoursPerWeek);
    const timelineVal = parseOptInt(timelineMonths);
    const incomeVal = parseOptNum(incomeGoal);

    if (expVal !== null && expVal < 0) {
      toast("error", "Years of experience must be 0 or greater.");
      return;
    }
    if (minVal !== null && minVal < 0) {
      toast("error", "Minimum investment cannot be negative.");
      return;
    }
    if (maxVal !== null && maxVal < 0) {
      toast("error", "Maximum investment cannot be negative.");
      return;
    }
    if (minVal !== null && maxVal !== null && maxVal < minVal) {
      toast("error", "Maximum investment should be greater than or equal to minimum investment.");
      return;
    }
    if (hoursVal !== null && (hoursVal < 0 || hoursVal > 168)) {
      toast("error", "Hours per week must be between 0 and 168.");
      return;
    }
    if (timelineVal !== null && timelineVal < 0) {
      toast("error", "Timeline months must be 0 or greater.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tenant_id: tenantId,
        user_id: userId,
        skills: skillTags,
        interests: interestTags,
        experience_years: expVal,
        investment_min: minVal,
        investment_max: maxVal,
        currency,
        location: location.trim() || null,
        hours_per_week: hoursVal,
        income_goal_monthly: incomeVal,
        risk_tolerance: riskTolerance || null,
        timeline_months: timelineVal,
        assets: assets.trim() || null,
        supplier_relationships: supplierRelationships.trim() || null,
      };
      const res = await supabase
        .from("entrepreneur_profiles")
        .upsert(payload, { onConflict: "tenant_id,user_id" })
        .select("*")
        .single();
      must(res);
      toast("success", "Entrepreneur profile saved.");
      await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Live completeness bar */}
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-semibold text-fg">Profile completeness</h3>
              <Badge tone={liveCompleteness.percent >= 80 ? "teal" : liveCompleteness.percent >= 40 ? "violet" : "amber"}>
                {liveCompleteness.percent}%
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {liveCompleteness.filled} of {liveCompleteness.total} fields filled. Your maximum investment budget directly calibrates opportunity unit-economics scoring.
            </p>
          </div>
          {profile?.updated_at && (
            <span className="text-xs text-muted">Last saved {formatDate(profile.updated_at)}</span>
          )}
        </div>
        <div className="mt-3">
          <Progress
            value={liveCompleteness.percent}
            tone={liveCompleteness.percent >= 80 ? "teal" : liveCompleteness.percent >= 40 ? "violet" : "amber"}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Skills & background */}
        <Card className="space-y-4">
          <CardHeader
            title="Skills, interests & experience"
            subtitle="Used to assess founder-market skill fit across opportunities."
            icon={<Briefcase className="size-4" />}
          />

          <Field
            label="Skills (comma-separated)"
            hint="Example: retail sales, food prep, digital marketing, accounting"
          >
            <Input
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Enter skills separated by commas"
            />
          </Field>
          {skillTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {skillTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-violet/30 bg-violet/12 px-2.5 py-0.5 text-xs text-fg"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag("skills", tag)}
                    className="rounded-full p-0.5 text-muted hover:text-fg"
                    aria-label={`Remove skill ${tag}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <Field
            label="Interests & target sectors (comma-separated)"
            hint="Example: specialty coffee, D2C wellness, B2B logistics"
          >
            <Input
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              placeholder="Enter interests separated by commas"
            />
          </Field>
          {interestTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {interestTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-teal/30 bg-teal/12 px-2.5 py-0.5 text-xs text-fg"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag("interests", tag)}
                    className="rounded-full p-0.5 text-muted hover:text-fg"
                    aria-label={`Remove interest ${tag}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Experience (years)">
              <Input
                type="number"
                min={0}
                max={80}
                step={1}
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="e.g. 5"
              />
            </Field>
            <Field label="Primary location / city">
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Pune, Maharashtra"
              />
            </Field>
          </div>
        </Card>

        {/* Capital, time & risk constraints */}
        <Card className="space-y-4">
          <CardHeader
            title="Capital, capacity & risk constraints"
            subtitle={`Amounts stored in ${currency}. Maximum investment flags over-budget ideas automatically.`}
            icon={<ShieldAlert className="size-4" />}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`Min. investment (${currency})`}>
              <Input
                type="number"
                min={0}
                step="any"
                value={investmentMin}
                onChange={(e) => setInvestmentMin(e.target.value)}
                placeholder="e.g. 200000"
              />
            </Field>
            <Field label={`Max. investment (${currency})`}>
              <Input
                type="number"
                min={0}
                step="any"
                value={investmentMax}
                onChange={(e) => setInvestmentMax(e.target.value)}
                placeholder="e.g. 1000000"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`Monthly income goal (${currency})`}>
              <Input
                type="number"
                min={0}
                step="any"
                value={incomeGoal}
                onChange={(e) => setIncomeGoal(e.target.value)}
                placeholder="e.g. 100000"
              />
            </Field>
            <Field label="Available hours / week">
              <Input
                type="number"
                min={0}
                max={168}
                step={1}
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(e.target.value)}
                placeholder="e.g. 40"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Risk tolerance">
              <Select
                value={riskTolerance}
                onChange={(e) => setRiskTolerance(e.target.value as "" | RiskTolerance)}
              >
                <option value="">Select risk tolerance</option>
                <option value="low">Low — capital preservation first</option>
                <option value="medium">Medium — balanced growth & safety</option>
                <option value="high">High — willing to back high-variance bets</option>
              </Select>
            </Field>
            <Field label="Target launch timeline (months)">
              <Input
                type="number"
                min={1}
                max={120}
                step={1}
                value={timelineMonths}
                onChange={(e) => setTimelineMonths(e.target.value)}
                placeholder="e.g. 6"
              />
            </Field>
          </div>
        </Card>
      </div>

      {/* Assets & supplier relationships */}
      <Card className="space-y-4">
        <CardHeader
          title="Existing assets & unfair advantages"
          subtitle="Document real spaces, equipment, licenses, or vendor relationships you can leverage."
          icon={<CheckCircle2 className="size-4" />}
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field label="Existing assets" hint="Owned premises, machinery, vehicles, distribution channels, existing customer base">
            <Textarea
              value={assets}
              onChange={(e) => setAssets(e.target.value)}
              placeholder="Describe physical, digital, or financial assets you already have"
            />
          </Field>
          <Field label="Supplier & partner relationships" hint="Known wholesalers, manufacturers, distributors, or industry mentors">
            <Textarea
              value={supplierRelationships}
              onChange={(e) => setSupplierRelationships(e.target.value)}
              placeholder="Describe verified supplier or trade relationships"
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-muted">
            Saved to your personal entrepreneur profile in this workspace.
          </p>
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
            Save profile
          </Button>
        </div>
      </Card>
    </form>
  );
}

/* ------------------------------------------------------------------ Opportunity Create / Edit Modal */

function OpportunityModal({
  open,
  opportunity,
  currency,
  budgetMax,
  tenantId,
  businessId,
  canWrite,
  onClose,
  onSaved,
}: {
  open: boolean;
  opportunity: Opportunity | null;
  currency: string;
  budgetMax: number | null;
  tenantId: string;
  businessId: string | null;
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const [title, setTitle] = useState(opportunity?.title ?? "");
  const [category, setCategory] = useState(opportunity?.category ?? "");
  const [description, setDescription] = useState(opportunity?.description ?? "");
  const [estInvestment, setEstInvestment] = useState(toOptStr(opportunity?.est_investment));
  const [estMonthlyRevenue, setEstMonthlyRevenue] = useState(toOptStr(opportunity?.est_monthly_revenue));
  const [estMonthlyCost, setEstMonthlyCost] = useState(toOptStr(opportunity?.est_monthly_cost));
  const [demandScore, setDemandScore] = useState(toOptStr(opportunity?.demand_score));
  const [competitionScore, setCompetitionScore] = useState(toOptStr(opportunity?.competition_score));
  const [skillFit, setSkillFit] = useState(toOptStr(opportunity?.skill_fit));
  const [riskScore, setRiskScore] = useState(toOptStr(opportunity?.risk_score));
  const [evidenceClass, setEvidenceClass] = useState<EvidenceClass>(opportunity?.evidence_class ?? "assumption");
  const [evidenceNotes, setEvidenceNotes] = useState(opportunity?.evidence_notes ?? "");
  const [status, setStatus] = useState<OpportunityStatus>(opportunity?.status ?? "idea");
  const [saving, setSaving] = useState(false);

  const livePreview = useMemo(
    () =>
      scoreOpportunity(
        {
          demand_score: parseOptInt(demandScore),
          competition_score: parseOptInt(competitionScore),
          skill_fit: parseOptInt(skillFit),
          risk_score: parseOptInt(riskScore),
          est_investment: parseOptNum(estInvestment),
          est_monthly_revenue: parseOptNum(estMonthlyRevenue),
          est_monthly_cost: parseOptNum(estMonthlyCost),
        },
        budgetMax,
      ),
    [demandScore, competitionScore, skillFit, riskScore, estInvestment, estMonthlyRevenue, estMonthlyCost, budgetMax],
  );

  function validateScore(label: string, raw: string): number | null {
    const val = parseOptInt(raw);
    if (val === null) return null;
    if (val < 0 || val > 10) {
      throw new Error(`${label} must be between 0 and 10.`);
    }
    return val;
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!canWrite) {
      toast("error", "You do not have permission to save opportunities.");
      return;
    }
    if (!title.trim()) {
      toast("error", "Opportunity title is required.");
      return;
    }

    let dScore: number | null;
    let cScore: number | null;
    let sFit: number | null;
    let rScore: number | null;
    try {
      dScore = validateScore("Demand score", demandScore);
      cScore = validateScore("Competition score", competitionScore);
      sFit = validateScore("Skill fit", skillFit);
      rScore = validateScore("Risk score", riskScore);
    } catch (err) {
      toast("error", errorMessage(err));
      return;
    }

    const inv = parseOptNum(estInvestment);
    const rev = parseOptNum(estMonthlyRevenue);
    const cost = parseOptNum(estMonthlyCost);
    if ((inv !== null && inv < 0) || (rev !== null && rev < 0) || (cost !== null && cost < 0)) {
      toast("error", "Financial estimates cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tenant_id: tenantId,
        business_id: opportunity ? opportunity.business_id : businessId,
        title: title.trim(),
        category: category.trim() || null,
        description: description.trim() || null,
        est_investment: inv,
        est_monthly_revenue: rev,
        est_monthly_cost: cost,
        demand_score: dScore,
        competition_score: cScore,
        skill_fit: sFit,
        risk_score: rScore,
        evidence_class: evidenceClass,
        evidence_notes: evidenceNotes.trim() || null,
        status,
      };

      const res = opportunity
        ? await supabase.from("opportunities").update(payload).eq("id", opportunity.id).eq("tenant_id", tenantId)
        : await supabase.from("opportunities").insert(payload);

      if (res.error) throw new Error(res.error.message);
      toast("success", opportunity ? "Opportunity updated." : "Opportunity created.");
      await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={opportunity ? `Edit opportunity — ${opportunity.title}` : "New business opportunity"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="opportunity-form" loading={saving} disabled={!canWrite}>
            {opportunity ? "Save changes" : "Create opportunity"}
          </Button>
        </>
      }
    >
      <form id="opportunity-form" onSubmit={handleSave} className="space-y-4">
        {/* Live score preview strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg-soft p-3">
          <div>
            <p className="text-xs font-medium text-fg">Live explainable score preview</p>
            <p className="text-[11px] text-muted">
              Based on {Math.round(livePreview.completeness * 100)}% factor inputs · Estimates do not guarantee outcomes
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={CONFIDENCE_TONE[livePreview.confidence] ?? "neutral"}>{livePreview.confidence} confidence</Badge>
            <span className="font-display text-xl font-bold text-violet">
              {livePreview.score !== null ? `${livePreview.score}/100` : "—"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Title *" className="sm:col-span-2">
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Neighbourhood Cold-Pressed Juice Kiosk"
            />
          </Field>
          <Field label="Category">
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Food & Beverage, B2B Services"
            />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as OpportunityStatus)}>
              <option value="idea">Idea</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="selected">Selected</option>
              <option value="rejected">Rejected</option>
            </Select>
          </Field>
        </div>

        <Field label="Description">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Who is the customer, what problem does this solve, and how will you deliver it?"
          />
        </Field>

        {/* Financial assumptions */}
        <div className="space-y-2 rounded-xl border border-line bg-bg-soft/60 p-3.5">
          <p className="text-xs font-semibold text-fg">Financial assumptions ({currency})</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Est. initial investment">
              <Input
                type="number"
                min={0}
                step="any"
                value={estInvestment}
                onChange={(e) => setEstInvestment(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label="Est. monthly revenue">
              <Input
                type="number"
                min={0}
                step="any"
                value={estMonthlyRevenue}
                onChange={(e) => setEstMonthlyRevenue(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label="Est. monthly cost">
              <Input
                type="number"
                min={0}
                step="any"
                value={estMonthlyCost}
                onChange={(e) => setEstMonthlyCost(e.target.value)}
                placeholder="0"
              />
            </Field>
          </div>
        </div>

        {/* Factor scores 0-10 */}
        <div className="space-y-2 rounded-xl border border-line bg-bg-soft/60 p-3.5">
          <p className="text-xs font-semibold text-fg">Evaluation criteria (0–10)</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Demand (0–10)" hint="Higher = stronger">
              <Input
                type="number"
                min={0}
                max={10}
                step={1}
                value={demandScore}
                onChange={(e) => setDemandScore(e.target.value)}
                placeholder="0-10"
              />
            </Field>
            <Field label="Competition (0–10)" hint="Higher = crowded">
              <Input
                type="number"
                min={0}
                max={10}
                step={1}
                value={competitionScore}
                onChange={(e) => setCompetitionScore(e.target.value)}
                placeholder="0-10"
              />
            </Field>
            <Field label="Skill fit (0–10)" hint="Higher = better fit">
              <Input
                type="number"
                min={0}
                max={10}
                step={1}
                value={skillFit}
                onChange={(e) => setSkillFit(e.target.value)}
                placeholder="0-10"
              />
            </Field>
            <Field label="Risk (0–10)" hint="Higher = riskier">
              <Input
                type="number"
                min={0}
                max={10}
                step={1}
                value={riskScore}
                onChange={(e) => setRiskScore(e.target.value)}
                placeholder="0-10"
              />
            </Field>
          </div>
        </div>

        {/* Evidence quality */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Evidence class">
            <Select value={evidenceClass} onChange={(e) => setEvidenceClass(e.target.value as EvidenceClass)}>
              {EVIDENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Evidence notes & assumptions">
            <Input
              value={evidenceNotes}
              onChange={(e) => setEvidenceNotes(e.target.value)}
              placeholder="Cite interviews, vendor quotes, or assumptions"
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Comparison Matrix */

function ComparisonMatrix({
  items,
  currency,
  budgetMax,
  canWrite,
  creatingBusinessId,
  onCreateBusiness,
}: {
  items: { opp: Opportunity; scored: ReturnType<typeof scoreOpportunity> }[];
  currency: string;
  budgetMax: number | null;
  canWrite: boolean;
  creatingBusinessId: string | null;
  onCreateBusiness: (opp: Opportunity) => Promise<void>;
}) {
  const bestScore = useMemo(() => {
    const vals = items.map((i) => i.scored.score).filter((v): v is number => v !== null);
    return vals.length >= 2 ? Math.max(...vals) : null;
  }, [items]);

  const bestMargin = useMemo(() => {
    const vals = items.map((i) => calcNetMargin(i.opp)).filter((v): v is number => v !== null);
    return vals.length >= 2 ? Math.max(...vals) : null;
  }, [items]);

  const shortestPayback = useMemo(() => {
    const vals = items.map((i) => calcPaybackMonths(i.opp)).filter((v): v is number => v !== null && Number.isFinite(v));
    return vals.length >= 2 ? Math.min(...vals) : null;
  }, [items]);

  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-48">Metric</Th>
          {items.map(({ opp }) => (
            <Th key={opp.id} className="min-w-[180px] normal-case">
              <div className="space-y-1">
                <p className="font-display text-sm font-semibold text-fg">{opp.title}</p>
                <div className="flex flex-wrap gap-1">
                  <Badge tone={STATUS_META[opp.status].tone}>{STATUS_META[opp.status].label}</Badge>
                  {opp.category && <Badge tone="neutral">{opp.category}</Badge>}
                </div>
              </div>
            </Th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <Td className="font-medium text-muted">Explainable total score</Td>
          {items.map(({ opp, scored }) => (
            <Td key={opp.id}>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "font-display text-lg font-bold",
                    bestScore !== null && scored.score === bestScore ? "text-teal" : "text-fg",
                  )}
                >
                  {scored.score !== null ? `${scored.score} / 100` : "—"}
                </span>
                <Badge tone={CONFIDENCE_TONE[scored.confidence] ?? "neutral"}>{scored.confidence}</Badge>
              </div>
            </Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Evidence class</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>
              <div className="space-y-1">
                <EvidenceBadge value={opp.evidence_class} />
                {opp.evidence_notes && <p className="text-[11px] text-muted">{opp.evidence_notes}</p>}
              </div>
            </Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Est. investment</Td>
          {items.map(({ opp }) => {
            const over = budgetMax !== null && opp.est_investment !== null && opp.est_investment !== "" && toNum(opp.est_investment) > budgetMax;
            return (
              <Td key={opp.id}>
                <span className={cn("font-semibold", over ? "text-amber" : "text-fg")}>
                  {formatMoney(opp.est_investment, currency)}
                </span>
                {over && <p className="text-[11px] text-amber">Exceeds profile max budget</p>}
              </Td>
            );
          })}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Est. monthly revenue</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>{formatMoney(opp.est_monthly_revenue, currency)}</Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Est. monthly cost</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>{formatMoney(opp.est_monthly_cost, currency)}</Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Est. monthly net margin</Td>
          {items.map(({ opp }) => {
            const net = calcNetMargin(opp);
            const rev = opp.est_monthly_revenue !== null && opp.est_monthly_revenue !== "" ? toNum(opp.est_monthly_revenue) : 0;
            const marginPct = net !== null && rev > 0 ? pct(net, rev) : null;
            const isBest = bestMargin !== null && net === bestMargin && net > 0;
            return (
              <Td key={opp.id}>
                <span className={cn("font-semibold", net === null ? "text-muted" : net <= 0 ? "text-rose" : isBest ? "text-teal" : "text-fg")}>
                  {net === null ? "—" : formatMoney(net, currency)}
                </span>
                {marginPct && <span className="ml-1.5 text-xs text-muted">({marginPct})</span>}
              </Td>
            );
          })}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Est. payback months</Td>
          {items.map(({ opp }) => {
            const pb = calcPaybackMonths(opp);
            const isBest = shortestPayback !== null && pb === shortestPayback;
            return (
              <Td key={opp.id}>
                <span className={cn("font-medium", pb !== null && !Number.isFinite(pb) ? "text-rose" : isBest ? "text-teal font-semibold" : "text-fg")}>
                  {pb === null ? "—" : !Number.isFinite(pb) ? "Not profitable" : `${pb.toFixed(1)} months`}
                </span>
              </Td>
            );
          })}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Demand score (0–10)</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>{opp.demand_score !== null ? `${opp.demand_score} / 10` : "—"}</Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Competition score (0–10, lower = better)</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>{opp.competition_score !== null ? `${opp.competition_score} / 10` : "—"}</Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Skill fit (0–10)</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>{opp.skill_fit !== null ? `${opp.skill_fit} / 10` : "—"}</Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Risk score (0–10, lower = better)</Td>
          {items.map(({ opp }) => (
            <Td key={opp.id}>{opp.risk_score !== null ? `${opp.risk_score} / 10` : "—"}</Td>
          ))}
        </tr>

        <tr>
          <Td className="font-medium text-muted">Action</Td>
          {items.map(({ opp }) => {
            const canPromote = opp.status === "shortlisted" || opp.status === "selected";
            return (
              <Td key={opp.id}>
                {canPromote ? (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Building2 className="size-3.5" />}
                    disabled={!canWrite || (creatingBusinessId !== null && creatingBusinessId !== opp.id)}
                    loading={creatingBusinessId === opp.id}
                    onClick={() => onCreateBusiness(opp)}
                  >
                    Create business
                  </Button>
                ) : (
                  <span className="text-xs text-muted">Shortlist or select to launch</span>
                )}
              </Td>
            );
          })}
        </tr>
      </tbody>
    </Table>
  );
}

/* ------------------------------------------------------------------ Business Plans / DPR Tab */

function BusinessPlansTab({
  plans,
  opportunities,
  businesses,
  tenantId,
  tenantName,
  businessId,
  activeBusinessName,
  locale,
  canWrite,
  onReload,
}: {
  plans: BusinessPlan[];
  opportunities: Opportunity[];
  businesses: Business[];
  tenantId: string;
  tenantName: string;
  businessId: string | null;
  activeBusinessName: string | null;
  locale: "en" | "hi";
  canWrite: boolean;
  onReload: () => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [aiOpportunityId, setAiOpportunityId] = useState<string>("");
  const [draftingAi, setDraftingAi] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<BusinessPlan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BusinessPlan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const oppMap = useMemo(() => new Map(opportunities.map((o) => [o.id, o])), [opportunities]);
  const bizMap = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);

  const activePlan = useMemo(() => {
    if (plans.length === 0) return null;
    if (selectedPlanId) {
      const found = plans.find((p) => p.id === selectedPlanId);
      if (found) return found;
    }
    return plans[0];
  }, [plans, selectedPlanId]);

  function openCreatePlan() {
    setEditingPlan(null);
    setModalOpen(true);
  }

  function openEditPlan(plan: BusinessPlan) {
    setEditingPlan(plan);
    setModalOpen(true);
  }

  async function handleDraftWithGemini() {
    if (!canWrite) {
      toast("error", "Your role does not have permission to create business plans.");
      return;
    }
    setDraftingAi(true);
    try {
      const focusOpp = aiOpportunityId ? oppMap.get(aiOpportunityId) ?? null : null;
      const prompt = focusOpp
        ? `Draft a structured Business Plan / DPR outline focused on the opportunity "${focusOpp.title}"${focusOpp.category ? ` (${focusOpp.category})` : ""}. Ground all evidence strictly in our workspace records and clearly flag missing financial or market assumptions.`
        : `Draft a structured Business Plan / DPR outline for ${activeBusinessName || tenantName} grounded strictly in our real workspace records, entrepreneur profile, opportunities, and cash-flow data. Clearly label all assumptions and unknowns.`;

      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          businessId,
          workflow: "business_plan",
          locale,
          prompt,
        }),
      });
      const json = (await res.json()) as AiDecisionOutput & { error?: string };
      if (!res.ok) throw new Error(json.error || `Gemini AI request failed (${res.status})`);

      const planTitle =
        json.draft?.title?.trim() ||
        (focusOpp
          ? `${focusOpp.title} — Business Plan / DPR`
          : activeBusinessName
            ? `${activeBusinessName} — Business Plan / DPR`
            : `${tenantName} — Business Plan / DPR`);

      const businessModel = [
        json.summary,
        json.draft?.offer ? `Core Offer: ${json.draft.offer}` : "",
        json.draft?.headline ? `Positioning: ${json.draft.headline}` : "",
        json.draft?.subtext ? `Value Proposition: ${json.draft.subtext}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const marketAnalysis = [
        json.evidence.length
          ? `Workspace Evidence Cited:\n${json.evidence.map((item) => `• ${item}`).join("\n")}`
          : "No prior market observations or competitor records logged yet.",
        json.unknowns.length
          ? `Unknowns & Data Gaps to Verify:\n${json.unknowns.map((item) => `• ${item}`).join("\n")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const operationsPlan = json.recommendations.length
        ? json.recommendations
            .map((r, idx) => `${idx + 1}. [${r.priority.toUpperCase()}] ${r.title}\n   ${r.detail}`)
            .join("\n\n")
        : json.summary;

      const fundingOptions = [
        json.assumptions.length
          ? `Financial & Funding Assumptions to Validate:\n${json.assumptions.map((a) => `• ${a}`).join("\n")}`
          : "No verified funding terms recorded yet. Confirm lender quotes, capital needs, and working-capital buffers before submission.",
        `Generated by ${json.model_name} (${json.confidence} confidence). Planning draft only — does not imply lender approval or government scheme eligibility.`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const riskMitigation = json.risks.length
        ? json.risks.map((r) => `• ${r}`).join("\n")
        : "Document demand, pricing, execution, and working-capital risks before committing funds.";

      const roadmap90d = json.next_actions.length
        ? json.next_actions.map((step, idx) => `${idx + 1}. ${step}`).join("\n")
        : "Define 30 / 60 / 90 day milestones after validating customer demand.";

      const insertRes = await supabase
        .from("business_plans")
        .insert({
          tenant_id: tenantId,
          business_id: businessId,
          opportunity_id: focusOpp ? focusOpp.id : null,
          title: planTitle,
          business_model: businessModel || null,
          market_analysis: marketAnalysis || null,
          operations_plan: operationsPlan || null,
          funding_options: fundingOptions || null,
          risk_mitigation: riskMitigation || null,
          roadmap_90d: roadmap90d || null,
          status: "draft",
          generated_by_ai: true,
        })
        .select("*")
        .single();

      const created = must(insertRes) as BusinessPlan;
      setSelectedPlanId(created.id);
      toast("success", `Drafted "${created.title}" with Gemini AI.`);
      await onReload();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setDraftingAi(false);
    }
  }

  async function handleStatusChange(plan: BusinessPlan, nextStatus: BusinessPlanStatus) {
    if (!canWrite || nextStatus === plan.status) return;
    setUpdatingStatus(true);
    try {
      const { error } = await supabase
        .from("business_plans")
        .update({ status: nextStatus })
        .eq("id", plan.id)
        .eq("tenant_id", tenantId);
      if (error) throw new Error(error.message);
      toast("success", `Plan status updated to ${PLAN_STATUS_META[nextStatus].label}.`);
      await onReload();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDeletePlan() {
    if (!deleteTarget || !canWrite) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("business_plans")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("tenant_id", tenantId);
      if (error) throw new Error(error.message);
      toast("success", `Deleted "${deleteTarget.title}".`);
      if (selectedPlanId === deleteTarget.id) setSelectedPlanId(null);
      setDeleteTarget(null);
      await onReload();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  const activeOpp = activePlan?.opportunity_id ? oppMap.get(activePlan.opportunity_id) ?? null : null;
  const activeBiz = activePlan?.business_id ? bizMap.get(activePlan.business_id) ?? null : null;

  const dprSections: { label: string; value: string | null }[] = activePlan
    ? [
        { label: "Business Model & Value Proposition", value: activePlan.business_model },
        { label: "Market Analysis & Evidence", value: activePlan.market_analysis },
        { label: "Operations Plan", value: activePlan.operations_plan },
        { label: "Manpower & Team Plan", value: activePlan.manpower_plan },
        { label: "Legal & Compliance Requirements", value: activePlan.legal_requirements },
        { label: "Funding Options & Capital Assumptions", value: activePlan.funding_options },
        { label: "Risk Mitigation", value: activePlan.risk_mitigation },
        { label: "90-Day Execution Roadmap", value: activePlan.roadmap_90d },
      ]
    : [];

  return (
    <div className="space-y-4">
      <Notice
        tone="amber"
        title="Planning & DPR working document — verify assumptions before lender submission"
        icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />}
      >
        Business Plans / Detailed Project Reports (DPRs) organize your workspace evidence, operations plan, funding assumptions, and risks. AI-generated drafts do not guarantee profitability, bank loan sanction, or government scheme eligibility.
      </Notice>

      {/* Action toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {opportunities.length > 0 && (
            <Select
              aria-label="Opportunity focus for Gemini AI Business Plan"
              value={aiOpportunityId}
              onChange={(e) => setAiOpportunityId(e.target.value)}
              className="h-9 w-64 py-1 text-xs"
            >
              <option value="">AI focus: Active workspace context</option>
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  Focus: {o.title}
                </option>
              ))}
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<Sparkles className="size-3.5 text-violet" />}
            loading={draftingAi}
            disabled={!canWrite || draftingAi}
            onClick={handleDraftWithGemini}
          >
            {draftingAi ? "Drafting with Gemini…" : "Draft Plan with Gemini AI"}
          </Button>
          <Button size="sm" icon={<Plus className="size-3.5" />} disabled={!canWrite} onClick={openCreatePlan}>
            New Business Plan
          </Button>
        </div>
      </div>

      {plans.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-5" />}
          title="No Business Plans / DPRs yet"
          description="Generate a structured first draft from your live workspace data with Gemini AI, or start a manual Business Plan / DPR document."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="secondary"
                icon={<Sparkles className="size-4 text-violet" />}
                loading={draftingAi}
                disabled={!canWrite || draftingAi}
                onClick={handleDraftWithGemini}
              >
                Draft Plan with Gemini AI
              </Button>
              <Button icon={<Plus className="size-4" />} disabled={!canWrite} onClick={openCreatePlan}>
                Create blank plan
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Plans sidebar list */}
          <div className="space-y-2.5 lg:col-span-4 print:hidden">
            {plans.map((plan) => {
              const selected = activePlan?.id === plan.id;
              const linkedOpp = plan.opportunity_id ? oppMap.get(plan.opportunity_id) : null;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={cn(
                    "w-full rounded-2xl border p-3.5 text-left transition",
                    selected
                      ? "border-violet/60 bg-violet/10 shadow-sm"
                      : "border-line bg-surface hover:border-line-strong",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={PLAN_STATUS_META[plan.status].tone}>{PLAN_STATUS_META[plan.status].label}</Badge>
                    {plan.generated_by_ai && (
                      <Badge tone="violet">
                        <Sparkles className="size-2.5" /> Gemini AI Draft
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 font-display text-sm font-semibold text-fg">{plan.title}</p>
                  {linkedOpp && <p className="mt-0.5 truncate text-[11px] text-muted">Opportunity: {linkedOpp.title}</p>}
                  <p className="mt-1.5 text-[11px] text-muted">Updated {formatDate(plan.updated_at)}</p>
                </button>
              );
            })}
          </div>

          {/* Active plan DPR viewer */}
          {activePlan && (
            <Card className="space-y-5 lg:col-span-8 print:col-span-12 print:border-0 print:shadow-none">
              <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={PLAN_STATUS_META[activePlan.status].tone}>
                      {PLAN_STATUS_META[activePlan.status].label}
                    </Badge>
                    {activePlan.generated_by_ai && (
                      <Badge tone="violet">
                        <Sparkles className="size-3" /> Generated by Gemini AI
                      </Badge>
                    )}
                    {activeBiz && (
                      <Badge tone="blue">
                        <Building2 className="size-3" /> {activeBiz.name}
                      </Badge>
                    )}
                    {activeOpp && <Badge tone="neutral">Opportunity: {activeOpp.title}</Badge>}
                  </div>
                  <h2 className="font-display text-xl font-semibold text-fg">{activePlan.title}</h2>
                  <p className="text-xs text-muted">
                    Created {formatDate(activePlan.created_at)} · Last updated {formatDate(activePlan.updated_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                  <Select
                    aria-label="Business plan status"
                    value={activePlan.status}
                    disabled={!canWrite || updatingStatus}
                    onChange={(e) => handleStatusChange(activePlan, e.target.value as BusinessPlanStatus)}
                    className="h-8 w-32 py-1 text-xs"
                  >
                    <option value="draft">Draft</option>
                    <option value="in_review">In Review</option>
                    <option value="final">Final</option>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Printer className="size-3.5" />}
                    onClick={() => window.print()}
                  >
                    Print / Save PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Edit3 className="size-3.5" />}
                    disabled={!canWrite}
                    onClick={() => openEditPlan(activePlan)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 className="size-3.5 text-rose" />}
                    disabled={!canWrite}
                    onClick={() => setDeleteTarget(activePlan)}
                    aria-label={`Delete ${activePlan.title}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {dprSections.map((section) => (
                  <div key={section.label} className="rounded-xl border border-line bg-bg-soft/70 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-violet">{section.label}</h3>
                    {section.value?.trim() ? (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg">{section.value}</p>
                    ) : (
                      <p className="mt-1.5 text-xs italic text-muted">
                        Not documented yet — click Edit to add details for this DPR section.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Create / Edit Business Plan Modal */}
      <BusinessPlanModal
        key={modalOpen ? (editingPlan ? `edit-plan-${editingPlan.id}-${editingPlan.updated_at}` : "create-plan") : "closed-plan"}
        open={modalOpen}
        plan={editingPlan}
        opportunities={opportunities}
        tenantId={tenantId}
        businessId={businessId}
        canWrite={canWrite}
        onClose={() => setModalOpen(false)}
        onSaved={async (savedId) => {
          setModalOpen(false);
          if (savedId) setSelectedPlanId(savedId);
          await onReload();
        }}
      />

      {/* Delete Plan Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Business Plan / DPR"
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeletePlan}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Are you sure you want to permanently delete <span className="font-semibold text-fg">{deleteTarget?.title}</span>? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ Business Plan Modal */

function BusinessPlanModal({
  open,
  plan,
  opportunities,
  tenantId,
  businessId,
  canWrite,
  onClose,
  onSaved,
}: {
  open: boolean;
  plan: BusinessPlan | null;
  opportunities: Opportunity[];
  tenantId: string;
  businessId: string | null;
  canWrite: boolean;
  onClose: () => void;
  onSaved: (savedId?: string) => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const [title, setTitle] = useState(plan?.title ?? "");
  const [status, setStatus] = useState<BusinessPlanStatus>(plan?.status ?? "draft");
  const [opportunityId, setOpportunityId] = useState(plan?.opportunity_id ?? "");
  const [businessModel, setBusinessModel] = useState(plan?.business_model ?? "");
  const [marketAnalysis, setMarketAnalysis] = useState(plan?.market_analysis ?? "");
  const [operationsPlan, setOperationsPlan] = useState(plan?.operations_plan ?? "");
  const [manpowerPlan, setManpowerPlan] = useState(plan?.manpower_plan ?? "");
  const [legalRequirements, setLegalRequirements] = useState(plan?.legal_requirements ?? "");
  const [fundingOptions, setFundingOptions] = useState(plan?.funding_options ?? "");
  const [riskMitigation, setRiskMitigation] = useState(plan?.risk_mitigation ?? "");
  const [roadmap90d, setRoadmap90d] = useState(plan?.roadmap_90d ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!canWrite) {
      toast("error", "You do not have permission to save business plans.");
      return;
    }
    if (!title.trim()) {
      toast("error", "Plan title is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tenant_id: tenantId,
        business_id: plan ? plan.business_id : businessId,
        opportunity_id: opportunityId || null,
        title: title.trim(),
        status,
        business_model: businessModel.trim() || null,
        market_analysis: marketAnalysis.trim() || null,
        operations_plan: operationsPlan.trim() || null,
        manpower_plan: manpowerPlan.trim() || null,
        legal_requirements: legalRequirements.trim() || null,
        funding_options: fundingOptions.trim() || null,
        risk_mitigation: riskMitigation.trim() || null,
        roadmap_90d: roadmap90d.trim() || null,
      };

      if (plan) {
        const res = await supabase
          .from("business_plans")
          .update(payload)
          .eq("id", plan.id)
          .eq("tenant_id", tenantId);
        if (res.error) throw new Error(res.error.message);
        toast("success", "Business Plan / DPR updated.");
        await onSaved(plan.id);
      } else {
        const res = await supabase
          .from("business_plans")
          .insert({ ...payload, generated_by_ai: false })
          .select("id")
          .single();
        const created = must(res) as { id: string };
        toast("success", "Business Plan / DPR created.");
        await onSaved(created.id);
      }
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={plan ? `Edit Business Plan / DPR — ${plan.title}` : "New Business Plan / DPR"}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="business-plan-form" loading={saving} disabled={!canWrite}>
            {plan ? "Save changes" : "Create plan"}
          </Button>
        </>
      }
    >
      <form id="business-plan-form" onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <Field label="Plan title *" className="sm:col-span-6">
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Regional Cold-Pressed Juice Kiosk — DPR"
            />
          </Field>
          <Field label="Status" className="sm:col-span-3">
            <Select value={status} onChange={(e) => setStatus(e.target.value as BusinessPlanStatus)}>
              <option value="draft">Draft</option>
              <option value="in_review">In Review</option>
              <option value="final">Final</option>
            </Select>
          </Field>
          <Field label="Linked opportunity" className="sm:col-span-3">
            <Select value={opportunityId} onChange={(e) => setOpportunityId(e.target.value)}>
              <option value="">None</option>
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field label="Business model & value proposition">
            <Textarea
              value={businessModel}
              onChange={(e) => setBusinessModel(e.target.value)}
              placeholder="Customer segment, core offer, pricing model, and delivery channel…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="Market analysis & workspace evidence">
            <Textarea
              value={marketAnalysis}
              onChange={(e) => setMarketAnalysis(e.target.value)}
              placeholder="Demand observations, competitor pricing, local catchment, and open unknowns…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="Operations plan">
            <Textarea
              value={operationsPlan}
              onChange={(e) => setOperationsPlan(e.target.value)}
              placeholder="Sourcing, production/fulfillment workflow, quality checks, and supplier setup…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="Manpower & team plan">
            <Textarea
              value={manpowerPlan}
              onChange={(e) => setManpowerPlan(e.target.value)}
              placeholder="Founder responsibilities, key hires, shifts, and monthly payroll assumptions…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="Legal & compliance requirements">
            <Textarea
              value={legalRequirements}
              onChange={(e) => setLegalRequirements(e.target.value)}
              placeholder="Udyam/MSME registration, GST, FSSAI, Shops & Establishment, local permits…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="Funding options & capital assumptions">
            <Textarea
              value={fundingOptions}
              onChange={(e) => setFundingOptions(e.target.value)}
              placeholder="Promoter equity, working capital reserve, bank term-loan or scheme notes…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="Risk mitigation">
            <Textarea
              value={riskMitigation}
              onChange={(e) => setRiskMitigation(e.target.value)}
              placeholder="Demand risk, supplier dependency, cash-flow buffer, and contingency steps…"
              className="min-h-[110px]"
            />
          </Field>
          <Field label="90-day execution roadmap">
            <Textarea
              value={roadmap90d}
              onChange={(e) => setRoadmap90d(e.target.value)}
              placeholder="Day 1–30 validation & setup, Day 31–60 pilot launch, Day 61–90 scale milestones…"
              className="min-h-[110px]"
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
