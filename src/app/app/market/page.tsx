"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BarChart3,
  Building,
  Calendar,
  Edit3,
  ExternalLink,
  Globe2,
  Info,
  LineChart as LineChartIcon,
  Lock,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Store,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
  Select,
  Stat,
  Tabs,
  Textarea,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { scoped, useWorkspace } from "@/components/workspace";
import { GoogleTrendsExplorer } from "@/components/trends-explorer";
import { cn, errorMessage, formatDate, formatNumber, toNum } from "@/lib/utils";

/* ------------------------------------------------------------------ Types */

type EvidenceClass = "official" | "observed" | "modelled" | "platform_estimate" | "assumption";
type ConfidenceLevel = "low" | "medium" | "high";
type MarketTab = "observations" | "competitors";

type MarketObservation = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  provider: string;
  query: string;
  geography: string | null;
  time_window: string | null;
  metric: string;
  value: number | string | null;
  unit: string | null;
  evidence_class: EvidenceClass;
  confidence: ConfidenceLevel | null;
  source_url: string | null;
  limitations: string | null;
  observed_at: string;
  created_at: string;
};

type Competitor = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  name: string;
  location: string | null;
  price_point: string | null;
  rating: number | string | null;
  strengths: string | null;
  weaknesses: string | null;
  source_url: string | null;
  observed_at: string;
  created_at: string;
  updated_at: string;
};

type MarketPayload = {
  observations: MarketObservation[];
  competitors: Competitor[];
};

type ChartPoint = {
  id: string;
  label: string;
  observed_at: string;
  numericValue: number;
  unit: string | null;
  query: string;
  metric: string;
  provider: string;
  geography: string | null;
  evidence_class: EvidenceClass;
};

const PROVIDER_PRESETS = [
  "Manual Research",
  "Official Govt/MSME",
  "OpenStreetMap",
  "Customer Survey",
  "Google Business Profile Manual",
] as const;

const EVIDENCE_OPTIONS: { value: EvidenceClass; label: string }[] = [
  { value: "official", label: "Official (Govt / Statutory)" },
  { value: "observed", label: "Observed (Primary Data)" },
  { value: "modelled", label: "Modelled (Derived Estimate)" },
  { value: "platform_estimate", label: "Platform Estimate" },
  { value: "assumption", label: "Assumption (Hypothesis)" },
];

const CONFIDENCE_TONE: Record<ConfidenceLevel, Tone> = {
  high: "green",
  medium: "amber",
  low: "rose",
};

/* ------------------------------------------------------------------ Helpers */

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function parseOptNum(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function toOptStr(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  return String(v);
}

/* ------------------------------------------------------------------ Page */

export default function MarketIntelligencePage() {
  const { supabase, tenant, businessId, business, can, t } = useWorkspace();
  const toast = useToast();

  const [tab, setTab] = useState<MarketTab>("observations");

  // Observation filters & chart controls
  const [queryFilter, setQueryFilter] = useState<string>("all");
  const [metricFilter, setMetricFilter] = useState<string>("all");
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  // Competitor filter
  const [competitorSearch, setCompetitorSearch] = useState("");

  // Modals
  const [obsModalOpen, setObsModalOpen] = useState(false);
  const [editingObs, setEditingObs] = useState<MarketObservation | null>(null);
  const [deleteObsTarget, setDeleteObsTarget] = useState<MarketObservation | null>(null);

  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<Competitor | null>(null);
  const [deleteCompTarget, setDeleteCompTarget] = useState<Competitor | null>(null);

  const [deleting, setDeleting] = useState(false);

  const { data, error, loading, reload } = useAsync<MarketPayload>(async () => {
    const [obsRes, compRes] = await Promise.all([
      scoped(supabase.from("market_observations").select("*"), tenant.id, businessId)
        .order("observed_at", { ascending: false })
        .order("created_at", { ascending: false }),
      scoped(supabase.from("competitors").select("*"), tenant.id, businessId)
        .order("observed_at", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    return {
      observations: (must(obsRes) ?? []) as MarketObservation[],
      competitors: (must(compRes) ?? []) as Competitor[],
    };
  }, [tenant.id, businessId]);

  const observations = useMemo(() => data?.observations ?? [], [data?.observations]);
  const competitors = useMemo(() => data?.competitors ?? [], [data?.competitors]);

  // Distinct queries & metrics for filters
  const uniqueQueries = useMemo(
    () => Array.from(new Set(observations.map((o) => o.query).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [observations],
  );
  const uniqueMetrics = useMemo(
    () => Array.from(new Set(observations.map((o) => o.metric).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [observations],
  );

  const effectiveQuery = queryFilter === "all" || uniqueQueries.includes(queryFilter) ? queryFilter : "all";
  const effectiveMetric = metricFilter === "all" || uniqueMetrics.includes(metricFilter) ? metricFilter : "all";

  const filteredObservations = useMemo(
    () =>
      observations.filter((o) => {
        if (effectiveQuery !== "all" && o.query !== effectiveQuery) return false;
        if (effectiveMetric !== "all" && o.metric !== effectiveMetric) return false;
        return true;
      }),
    [observations, effectiveQuery, effectiveMetric],
  );

  const allNumericObservations = useMemo(
    () => observations.filter((o) => o.value !== null && o.value !== "" && Number.isFinite(Number(o.value))),
    [observations],
  );

  const chartPoints = useMemo<ChartPoint[]>(() => {
    return filteredObservations
      .filter((o) => o.value !== null && o.value !== "" && Number.isFinite(Number(o.value)))
      .sort((a, b) => a.observed_at.localeCompare(b.observed_at) || a.created_at.localeCompare(b.created_at))
      .map((o) => ({
        id: o.id,
        label: `${formatDate(o.observed_at, { day: "2-digit", month: "short" })} · ${o.query.slice(0, 18)}`,
        observed_at: o.observed_at,
        numericValue: toNum(o.value),
        unit: o.unit,
        query: o.query,
        metric: o.metric,
        provider: o.provider,
        geography: o.geography,
        evidence_class: o.evidence_class,
      }));
  }, [filteredObservations]);

  const mixedUnitsInChart = useMemo(() => {
    const units = new Set(chartPoints.map((p) => (p.unit ?? "").trim().toLowerCase()));
    return units.size > 1;
  }, [chartPoints]);

  // Competitor summary stats
  const competitorStats = useMemo(() => {
    const rated = competitors.filter((c) => c.rating !== null && c.rating !== "" && Number.isFinite(Number(c.rating)));
    const avgRating = rated.length > 0 ? rated.reduce((sum, c) => sum + toNum(c.rating), 0) / rated.length : null;
    const withPrice = competitors.filter((c) => Boolean(c.price_point?.trim())).length;
    const latestDate = competitors.length > 0 ? competitors[0].observed_at : null;
    return {
      total: competitors.length,
      ratedCount: rated.length,
      avgRating,
      withPrice,
      latestDate,
    };
  }, [competitors]);

  const filteredCompetitors = useMemo(() => {
    const q = competitorSearch.trim().toLowerCase();
    if (!q) return competitors;
    return competitors.filter((c) =>
      [c.name, c.location, c.price_point, c.strengths, c.weaknesses]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [competitors, competitorSearch]);

  const verifiedObsCount = useMemo(
    () => observations.filter((o) => o.evidence_class === "official" || o.evidence_class === "observed").length,
    [observations],
  );

  async function handleDeleteObservation() {
    if (!deleteObsTarget || !can.write) return;
    setDeleting(true);
    try {
      const res = await supabase
        .from("market_observations")
        .delete()
        .eq("id", deleteObsTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw new Error(res.error.message);
      toast("success", "Observation deleted.");
      setDeleteObsTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteCompetitor() {
    if (!deleteCompTarget || !can.write) return;
    setDeleting(true);
    try {
      const res = await supabase
        .from("competitors")
        .delete()
        .eq("id", deleteCompTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw new Error(res.error.message);
      toast("success", `Removed competitor "${deleteCompTarget.name}".`);
      setDeleteCompTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 2 · Evidence & Landscape"
        title={t("nav.market")}
        description={
          business
            ? `Ground your decisions for ${business.name} in sourced market observations and tracked competitors — never unlabelled guesses.`
            : "Ground your decisions in sourced market observations and tracked competitors across all businesses in this workspace."
        }
        actions={
          <>
            <InlineAiAssist
              workflow="evidence_summary"
              buttonLabel="AI Evidence Synthesis"
              title="Gemini Market Evidence Synthesis"
            />
            <Button
              variant="secondary"
              icon={<Store className="size-4" />}
              disabled={!can.write}
              onClick={() => {
                setEditingComp(null);
                setCompModalOpen(true);
              }}
            >
              Add competitor
            </Button>
            <Button
              icon={<Plus className="size-4" />}
              disabled={!can.write}
              onClick={() => {
                setEditingObs(null);
                setObsModalOpen(true);
              }}
            >
              Log observation
            </Button>
          </>
        }
      />

      {!can.write && (
        <Notice tone="amber" title="Read-only access" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
          Your workspace role has read-only access to market research and competitor records.
        </Notice>
      )}

      {/* Live Server-Side GoogleTrendsProvider (SerpApi / Official API) */}
      <GoogleTrendsExplorer onSavedObservations={() => reload(true)} />

      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {loading && !data ? (
        <LoadingBlock rows={5} />
      ) : (
        <>
          <Tabs<MarketTab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "observations", label: "Market Observations", count: observations.length },
              { value: "competitors", label: "Competitor Explorer", count: competitors.length },
            ]}
          />

          {/* ---------------------------------------------------------- TAB 1: MARKET OBSERVATIONS */}
          {tab === "observations" && (
            <div className="space-y-5">
              {/* Stats */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                  label="Observations logged"
                  value={formatNumber(observations.length)}
                  hint={`${allNumericObservations.length} with numeric values`}
                  icon={<Globe2 className="size-4" />}
                  tone="violet"
                />
                <Stat
                  label="Official & observed"
                  value={formatNumber(verifiedObsCount)}
                  hint="Primary or statutory records"
                  icon={<ShieldCheck className="size-4" />}
                  tone="teal"
                />
                <Stat
                  label="Queries tracked"
                  value={formatNumber(uniqueQueries.length)}
                  hint={`${uniqueMetrics.length} distinct metrics`}
                  icon={<Search className="size-4" />}
                  tone="blue"
                />
                <Stat
                  label="Latest observation"
                  value={observations[0]?.observed_at ? formatDate(observations[0].observed_at) : "—"}
                  hint={observations[0]?.provider ?? "No observations yet"}
                  icon={<Calendar className="size-4" />}
                  tone="green"
                />
              </div>

              {/* Filter & Chart Section (when >= 1 numeric observations exist) */}
              {allNumericObservations.length >= 1 && (
                <Card>
                  <CardHeader
                    title="Observed metrics chart"
                    subtitle="Plots only real numeric values logged in your workspace. Filter by query and metric for apples-to-apples comparison."
                    icon={chartType === "bar" ? <BarChart3 className="size-4" /> : <LineChartIcon className="size-4" />}
                    action={
                      <div className="flex items-center gap-1 rounded-xl border border-line bg-bg-soft p-1">
                        <button
                          type="button"
                          onClick={() => setChartType("bar")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition",
                            chartType === "bar" ? "bg-surface-2 text-fg" : "text-muted hover:text-fg",
                          )}
                        >
                          <BarChart3 className="size-3.5" />
                          Bar
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartType("line")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition",
                            chartType === "line" ? "bg-surface-2 text-fg" : "text-muted hover:text-fg",
                          )}
                        >
                          <LineChartIcon className="size-3.5" />
                          Line
                        </button>
                      </div>
                    }
                  />

                  <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Filter by query">
                      <Select value={effectiveQuery} onChange={(e) => setQueryFilter(e.target.value)}>
                        <option value="all">All queries ({uniqueQueries.length})</option>
                        {uniqueQueries.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Filter by metric">
                      <Select value={effectiveMetric} onChange={(e) => setMetricFilter(e.target.value)}>
                        <option value="all">All metrics ({uniqueMetrics.length})</option>
                        {uniqueMetrics.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  {mixedUnitsInChart && (
                    <div className="mb-3">
                      <Notice tone="amber" icon={<Info className="mt-0.5 size-4 shrink-0 text-amber" />}>
                        Current filter combines observations with different units. Pick a single metric above for direct scale comparison.
                      </Notice>
                    </div>
                  )}

                  {chartPoints.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-line-strong py-10 text-center text-xs text-muted">
                      No numeric observations match the selected query and metric filters.
                    </div>
                  ) : (
                    <div className="h-72 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        {chartType === "bar" ? (
                          <BarChart data={chartPoints} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fill: "var(--muted)", fontSize: 11 }}
                              axisLine={{ stroke: "var(--line)" }}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: "var(--muted)", fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              width={56}
                            />
                            <Tooltip content={<ObservationTooltip />} cursor={{ fill: "rgba(139, 92, 246, 0.08)" }} />
                            <Bar dataKey="numericValue" name="Observed value" fill="var(--violet)" radius={[6, 6, 0, 0]} maxBarSize={48} />
                          </BarChart>
                        ) : (
                          <LineChart data={chartPoints} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fill: "var(--muted)", fontSize: 11 }}
                              axisLine={{ stroke: "var(--line)" }}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: "var(--muted)", fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              width={56}
                            />
                            <Tooltip content={<ObservationTooltip />} />
                            <Line
                              type="monotone"
                              dataKey="numericValue"
                              name="Observed value"
                              stroke="var(--teal)"
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: "var(--teal)", strokeWidth: 0 }}
                              activeDot={{ r: 6, fill: "var(--violet)" }}
                            />
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>
              )}

              {/* Filters when no numeric chart is rendered but observations exist */}
              {allNumericObservations.length === 0 && observations.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Filter by query">
                    <Select value={effectiveQuery} onChange={(e) => setQueryFilter(e.target.value)}>
                      <option value="all">All queries ({uniqueQueries.length})</option>
                      {uniqueQueries.map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Filter by metric">
                    <Select value={effectiveMetric} onChange={(e) => setMetricFilter(e.target.value)}>
                      <option value="all">All metrics ({uniqueMetrics.length})</option>
                      {uniqueMetrics.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              )}

              {/* Observations list */}
              {observations.length === 0 ? (
                <EmptyState
                  icon={<Globe2 className="size-5" />}
                  title="No market observations recorded yet"
                  description="Log real findings from customer interviews, official MSME/government data, OpenStreetMap counts, or manual Google Business Profile checks with sources and limitations."
                  action={
                    <Button
                      icon={<Plus className="size-4" />}
                      disabled={!can.write}
                      onClick={() => {
                        setEditingObs(null);
                        setObsModalOpen(true);
                      }}
                    >
                      Log first observation
                    </Button>
                  }
                />
              ) : filteredObservations.length === 0 ? (
                <EmptyState
                  icon={<Search className="size-5" />}
                  title="No observations match your filters"
                  description="Clear the query or metric filter to inspect all logged observations."
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setQueryFilter("all");
                        setMetricFilter("all");
                      }}
                    >
                      Reset filters
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredObservations.map((obs) => {
                    const href = safeExternalUrl(obs.source_url);
                    const hasValue = obs.value !== null && obs.value !== "" && Number.isFinite(Number(obs.value));
                    return (
                      <Card key={obs.id} className="flex flex-col justify-between gap-3">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <EvidenceBadge value={obs.evidence_class} />
                                {obs.confidence && (
                                  <Badge tone={CONFIDENCE_TONE[obs.confidence]}>
                                    {obs.confidence} confidence
                                  </Badge>
                                )}
                                <Badge tone="blue">{obs.provider}</Badge>
                              </div>
                              <h3 className="font-display text-base font-semibold text-fg">{obs.query}</h3>
                              <p className="text-xs text-muted">{obs.metric}</p>
                            </div>

                            <div className="shrink-0 rounded-xl border border-line bg-bg-soft px-3 py-2 text-right">
                              <p className="font-display text-lg font-bold text-fg">
                                {hasValue ? formatNumber(toNum(obs.value), 2) : "Qualitative"}
                              </p>
                              <p className="text-[11px] text-muted">{obs.unit?.trim() || (hasValue ? "value" : "note only")}</p>
                            </div>
                          </div>

                          {/* Required metadata grid: geography, observed date, time window, source */}
                          <div className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-bg-soft/80 p-3 text-xs sm:grid-cols-2">
                            <div className="flex items-center gap-1.5 text-muted">
                              <MapPin className="size-3.5 shrink-0 text-teal" />
                              <span className="truncate">
                                <span className="font-medium text-fg">Geography:</span> {obs.geography?.trim() || "Not specified"}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-muted">
                              <Calendar className="size-3.5 shrink-0 text-violet" />
                              <span>
                                <span className="font-medium text-fg">Observed:</span> {formatDate(obs.observed_at)}
                              </span>
                            </div>
                            <div className="text-muted">
                              <span className="font-medium text-fg">Time window:</span> {obs.time_window?.trim() || "Point-in-time"}
                            </div>
                            <div className="truncate text-muted">
                              <span className="font-medium text-fg">Source: </span>
                              {href ? (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue hover:underline"
                                >
                                  Open link
                                  <ExternalLink className="size-3" />
                                </a>
                              ) : obs.source_url?.trim() ? (
                                <span>{obs.source_url.trim()}</span>
                              ) : (
                                <span>{obs.provider} (no URL)</span>
                              )}
                            </div>
                          </div>

                          {/* Limitations always visible */}
                          <div className="rounded-xl border border-amber/20 bg-amber/6 px-3 py-2 text-xs">
                            <p className="flex items-center gap-1.5 font-medium text-fg">
                              <AlertCircle className="size-3.5 text-amber" />
                              Limitations & caveats
                            </p>
                            <p className="mt-1 leading-relaxed text-muted">
                              {obs.limitations?.trim() || "No limitations recorded yet — document sample size, bias, or normalization caveats."}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1.5 border-t border-line pt-3">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Edit3 className="size-3.5" />}
                            disabled={!can.write}
                            onClick={() => {
                              setEditingObs(obs);
                              setObsModalOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Trash2 className="size-3.5 text-rose" />}
                            disabled={!can.write}
                            onClick={() => setDeleteObsTarget(obs)}
                            aria-label={`Delete observation ${obs.query}`}
                          />
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------- TAB 2: COMPETITOR EXPLORER */}
          {tab === "competitors" && (
            <div className="space-y-5">
              {/* Summary stats */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                  label="Competitors tracked"
                  value={formatNumber(competitorStats.total)}
                  hint={business ? `For ${business.name}` : "Across workspace"}
                  icon={<Store className="size-4" />}
                  tone="violet"
                />
                <Stat
                  label="Average rating"
                  value={
                    competitorStats.avgRating !== null
                      ? `${competitorStats.avgRating.toFixed(1)} / 5`
                      : "—"
                  }
                  hint={
                    competitorStats.ratedCount > 0
                      ? `From ${competitorStats.ratedCount} rated of ${competitorStats.total}`
                      : "No ratings recorded yet"
                  }
                  icon={<Star className="size-4" />}
                  tone="amber"
                />
                <Stat
                  label="With price point"
                  value={formatNumber(competitorStats.withPrice)}
                  hint="Pricing intelligence captured"
                  icon={<Building className="size-4" />}
                  tone="teal"
                />
                <Stat
                  label="Last observed"
                  value={competitorStats.latestDate ? formatDate(competitorStats.latestDate) : "—"}
                  hint="Most recent competitor audit"
                  icon={<Calendar className="size-4" />}
                  tone="blue"
                />
              </div>

              {competitors.length > 0 && (
                <div className="relative max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input
                    value={competitorSearch}
                    onChange={(e) => setCompetitorSearch(e.target.value)}
                    placeholder="Filter competitors by name, location, price or notes…"
                    className="pl-9"
                  />
                </div>
              )}

              {competitors.length === 0 ? (
                <EmptyState
                  icon={<Store className="size-5" />}
                  title="No competitors tracked yet"
                  description="Record real local or online competitors with verified pricing, ratings, strengths, weaknesses, and source links to uncover differentiation gaps."
                  action={
                    <Button
                      icon={<Plus className="size-4" />}
                      disabled={!can.write}
                      onClick={() => {
                        setEditingComp(null);
                        setCompModalOpen(true);
                      }}
                    >
                      Add first competitor
                    </Button>
                  }
                />
              ) : filteredCompetitors.length === 0 ? (
                <EmptyState
                  icon={<Search className="size-5" />}
                  title="No matching competitors"
                  description={`No competitors match "${competitorSearch}".`}
                  action={
                    <Button size="sm" variant="secondary" onClick={() => setCompetitorSearch("")}>
                      Clear search
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredCompetitors.map((comp) => {
                    const href = safeExternalUrl(comp.source_url);
                    const hasRating = comp.rating !== null && comp.rating !== "" && Number.isFinite(Number(comp.rating));
                    const ratingVal = hasRating ? toNum(comp.rating) : null;
                    return (
                      <Card key={comp.id} className="flex flex-col justify-between gap-3">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-display text-base font-semibold text-fg">{comp.name}</h3>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                                {comp.location && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="size-3.5 text-teal" />
                                    {comp.location}
                                  </span>
                                )}
                                {comp.price_point && <Badge tone="violet">{comp.price_point}</Badge>}
                              </div>
                            </div>

                            {ratingVal !== null && (
                              <div className="flex shrink-0 items-center gap-1 rounded-xl border border-amber/30 bg-amber/10 px-2.5 py-1.5 text-xs font-semibold text-amber">
                                <Star className="size-3.5 fill-amber text-amber" />
                                {ratingVal.toFixed(1)} / 5
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="rounded-xl border border-teal/20 bg-teal/6 p-3 text-xs">
                              <p className="font-semibold text-teal">Strengths</p>
                              <p className="mt-1 leading-relaxed text-muted">
                                {comp.strengths?.trim() || "Not documented"}
                              </p>
                            </div>
                            <div className="rounded-xl border border-rose/20 bg-rose/6 p-3 text-xs">
                              <p className="font-semibold text-rose">Weaknesses / gaps</p>
                              <p className="mt-1 leading-relaxed text-muted">
                                {comp.weaknesses?.trim() || "Not documented"}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                          <div className="flex flex-wrap items-center gap-3">
                            <span>Observed {formatDate(comp.observed_at)}</span>
                            {href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue hover:underline"
                              >
                                Source
                                <ExternalLink className="size-3" />
                              </a>
                            ) : comp.source_url?.trim() ? (
                              <span className="truncate max-w-[180px]">{comp.source_url.trim()}</span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Edit3 className="size-3.5" />}
                              disabled={!can.write}
                              onClick={() => {
                                setEditingComp(comp);
                                setCompModalOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Trash2 className="size-3.5 text-rose" />}
                              disabled={!can.write}
                              onClick={() => setDeleteCompTarget(comp)}
                              aria-label={`Delete competitor ${comp.name}`}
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
        </>
      )}

      {/* Observation Modal */}
      <ObservationModal
        key={obsModalOpen ? (editingObs ? `obs-${editingObs.id}` : "obs-new") : "obs-closed"}
        open={obsModalOpen}
        observation={editingObs}
        tenantId={tenant.id}
        businessId={businessId}
        canWrite={can.write}
        onClose={() => setObsModalOpen(false)}
        onSaved={async () => {
          setObsModalOpen(false);
          await reload(true);
        }}
      />

      {/* Competitor Modal */}
      <CompetitorModal
        key={compModalOpen ? (editingComp ? `comp-${editingComp.id}-${editingComp.updated_at}` : "comp-new") : "comp-closed"}
        open={compModalOpen}
        competitor={editingComp}
        tenantId={tenant.id}
        businessId={businessId}
        canWrite={can.write}
        onClose={() => setCompModalOpen(false)}
        onSaved={async () => {
          setCompModalOpen(false);
          await reload(true);
        }}
      />

      {/* Delete observation modal */}
      <Modal
        open={Boolean(deleteObsTarget)}
        onClose={() => !deleting && setDeleteObsTarget(null)}
        title="Delete market observation"
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteObsTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteObservation}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Delete observation for <span className="font-semibold text-fg">{deleteObsTarget?.query}</span> ({deleteObsTarget?.metric})?
        </p>
      </Modal>

      {/* Delete competitor modal */}
      <Modal
        open={Boolean(deleteCompTarget)}
        onClose={() => !deleting && setDeleteCompTarget(null)}
        title="Delete competitor"
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteCompTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteCompetitor}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Permanently remove <span className="font-semibold text-fg">{deleteCompTarget?.name}</span> from Competitor Explorer?
        </p>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ Recharts Custom Tooltip */

function ObservationTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartPoint }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const pt = payload[0].payload;
  return (
    <div className="card max-w-xs space-y-1 p-3 text-xs shadow-2xl">
      <p className="font-display font-semibold text-fg">{pt.query}</p>
      <p className="text-muted">
        {pt.metric}:{" "}
        <span className="font-semibold text-fg">
          {formatNumber(pt.numericValue, 2)}
          {pt.unit ? ` ${pt.unit}` : ""}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-muted">
        <span>{pt.provider}</span>
        <span>·</span>
        <span>{pt.geography || "Unspecified"}</span>
        <span>·</span>
        <span>{formatDate(pt.observed_at)}</span>
      </div>
      <div className="pt-1">
        <EvidenceBadge value={pt.evidence_class} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Observation Modal */

function ObservationModal({
  open,
  observation,
  tenantId,
  businessId,
  canWrite,
  onClose,
  onSaved,
}: {
  open: boolean;
  observation: MarketObservation | null;
  tenantId: string;
  businessId: string | null;
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const initialPreset =
    observation && !PROVIDER_PRESETS.includes(observation.provider as (typeof PROVIDER_PRESETS)[number])
      ? "__custom__"
      : observation?.provider ?? PROVIDER_PRESETS[0];

  const [providerSelect, setProviderSelect] = useState<string>(initialPreset);
  const [customProvider, setCustomProvider] = useState<string>(
    initialPreset === "__custom__" ? (observation?.provider ?? "") : "",
  );
  const [query, setQuery] = useState(observation?.query ?? "");
  const [geography, setGeography] = useState(observation?.geography ?? "");
  const [timeWindow, setTimeWindow] = useState(observation?.time_window ?? "");
  const [metric, setMetric] = useState(observation?.metric ?? "");
  const [value, setValue] = useState(toOptStr(observation?.value));
  const [unit, setUnit] = useState(observation?.unit ?? "");
  const [evidenceClass, setEvidenceClass] = useState<EvidenceClass>(observation?.evidence_class ?? "observed");
  const [confidence, setConfidence] = useState<"" | ConfidenceLevel>(observation?.confidence ?? "medium");
  const [sourceUrl, setSourceUrl] = useState(observation?.source_url ?? "");
  const [limitations, setLimitations] = useState(observation?.limitations ?? "");
  const [observedAt, setObservedAt] = useState(observation?.observed_at ?? todayIso());
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canWrite) {
      toast("error", "You do not have permission to save market observations.");
      return;
    }
    const resolvedProvider = providerSelect === "__custom__" ? customProvider.trim() : providerSelect;
    if (!resolvedProvider) {
      toast("error", "Provider / source name is required.");
      return;
    }
    if (!query.trim()) {
      toast("error", "Query / research topic is required.");
      return;
    }
    if (!metric.trim()) {
      toast("error", "Metric name is required.");
      return;
    }

    const numericVal = parseOptNum(value);
    if (value.trim() !== "" && numericVal === null) {
      toast("error", "Value must be a valid number (or leave blank for qualitative notes).");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tenant_id: tenantId,
        business_id: observation ? observation.business_id : businessId,
        provider: resolvedProvider,
        query: query.trim(),
        geography: geography.trim() || null,
        time_window: timeWindow.trim() || null,
        metric: metric.trim(),
        value: numericVal,
        unit: unit.trim() || null,
        evidence_class: evidenceClass,
        confidence: confidence || null,
        source_url: sourceUrl.trim() || null,
        limitations: limitations.trim() || null,
        observed_at: observedAt || todayIso(),
      };

      const res = observation
        ? await supabase.from("market_observations").update(payload).eq("id", observation.id).eq("tenant_id", tenantId)
        : await supabase.from("market_observations").insert(payload);

      if (res.error) throw new Error(res.error.message);
      toast("success", observation ? "Observation updated." : "Observation logged.");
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
      title={observation ? "Edit market observation" : "Log market observation"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="observation-form" loading={saving} disabled={!canWrite}>
            {observation ? "Save changes" : "Log observation"}
          </Button>
        </>
      }
    >
      <form id="observation-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Provider / Source *">
            <Select value={providerSelect} onChange={(e) => setProviderSelect(e.target.value)}>
              {PROVIDER_PRESETS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              <option value="__custom__">Other (specify)…</option>
            </Select>
          </Field>

          {providerSelect === "__custom__" ? (
            <Field label="Custom provider name *">
              <Input
                required
                value={customProvider}
                onChange={(e) => setCustomProvider(e.target.value)}
                placeholder="e.g. Trade Association Report"
              />
            </Field>
          ) : (
            <Field label="Observation date *">
              <Input
                type="date"
                required
                value={observedAt}
                onChange={(e) => setObservedAt(e.target.value)}
              />
            </Field>
          )}
        </div>

        {providerSelect === "__custom__" && (
          <Field label="Observation date *">
            <Input
              type="date"
              required
              value={observedAt}
              onChange={(e) => setObservedAt(e.target.value)}
            />
          </Field>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Query / Topic *">
            <Input
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Specialty coffee shops, Home tiffin service"
            />
          </Field>
          <Field label="Metric *">
            <Input
              required
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              placeholder="e.g. Active listings, Avg ticket size, Survey willingness"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Numeric value" hint="Leave blank if qualitative">
            <Input
              type="number"
              step="any"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="e.g. 42"
            />
          </Field>
          <Field label="Unit">
            <Input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="e.g. shops, INR, %, responses"
            />
          </Field>
          <Field label="Time window">
            <Input
              value={timeWindow}
              onChange={(e) => setTimeWindow(e.target.value)}
              placeholder="e.g. Q1 2026, Last 30 days"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Geography">
            <Input
              value={geography}
              onChange={(e) => setGeography(e.target.value)}
              placeholder="e.g. Indiranagar, Bengaluru"
            />
          </Field>
          <Field label="Evidence class *">
            <Select value={evidenceClass} onChange={(e) => setEvidenceClass(e.target.value as EvidenceClass)}>
              {EVIDENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Confidence">
            <Select value={confidence} onChange={(e) => setConfidence(e.target.value as "" | ConfidenceLevel)}>
              <option value="">Not specified</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </Field>
        </div>

        <Field label="Source URL" hint="Include an https:// link to the report, map query, or dataset when available">
          <Input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://…"
          />
        </Field>

        <Field
          label="Limitations & methodology caveats"
          hint="Record sample size, bias, date lag, or why this metric is not direct market size"
        >
          <Textarea
            value={limitations}
            onChange={(e) => setLimitations(e.target.value)}
            placeholder="e.g. Small sample of 18 respondents in one neighbourhood; self-reported intent only."
          />
        </Field>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Competitor Modal */

function CompetitorModal({
  open,
  competitor,
  tenantId,
  businessId,
  canWrite,
  onClose,
  onSaved,
}: {
  open: boolean;
  competitor: Competitor | null;
  tenantId: string;
  businessId: string | null;
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const [name, setName] = useState(competitor?.name ?? "");
  const [location, setLocation] = useState(competitor?.location ?? "");
  const [pricePoint, setPricePoint] = useState(competitor?.price_point ?? "");
  const [rating, setRating] = useState(toOptStr(competitor?.rating));
  const [strengths, setStrengths] = useState(competitor?.strengths ?? "");
  const [weaknesses, setWeaknesses] = useState(competitor?.weaknesses ?? "");
  const [sourceUrl, setSourceUrl] = useState(competitor?.source_url ?? "");
  const [observedAt, setObservedAt] = useState(competitor?.observed_at ?? todayIso());
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canWrite) {
      toast("error", "You do not have permission to save competitors.");
      return;
    }
    if (!name.trim()) {
      toast("error", "Competitor name is required.");
      return;
    }

    const ratingVal = parseOptNum(rating);
    if (rating.trim() !== "") {
      if (ratingVal === null || ratingVal < 0 || ratingVal > 5) {
        toast("error", "Rating must be between 0 and 5.");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        tenant_id: tenantId,
        business_id: competitor ? competitor.business_id : businessId,
        name: name.trim(),
        location: location.trim() || null,
        price_point: pricePoint.trim() || null,
        rating: ratingVal !== null ? Number(ratingVal.toFixed(1)) : null,
        strengths: strengths.trim() || null,
        weaknesses: weaknesses.trim() || null,
        source_url: sourceUrl.trim() || null,
        observed_at: observedAt || todayIso(),
      };

      const res = competitor
        ? await supabase.from("competitors").update(payload).eq("id", competitor.id).eq("tenant_id", tenantId)
        : await supabase.from("competitors").insert(payload);

      if (res.error) throw new Error(res.error.message);
      toast("success", competitor ? "Competitor updated." : "Competitor added.");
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
      title={competitor ? `Edit competitor — ${competitor.name}` : "Add competitor"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="competitor-form" loading={saving} disabled={!canWrite}>
            {competitor ? "Save changes" : "Add competitor"}
          </Button>
        </>
      }
    >
      <form id="competitor-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Competitor name *">
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Local Cafe Roasters"
            />
          </Field>
          <Field label="Location / market">
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Koramangala 4th Block / Pan-India D2C"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Price point">
            <Input
              value={pricePoint}
              onChange={(e) => setPricePoint(e.target.value)}
              placeholder="e.g. ₹250–₹450 / order"
            />
          </Field>
          <Field label="Observed rating (0–5)">
            <Input
              type="number"
              min={0}
              max={5}
              step="0.1"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              placeholder="e.g. 4.3"
            />
          </Field>
          <Field label="Observed date *">
            <Input
              type="date"
              required
              value={observedAt}
              onChange={(e) => setObservedAt(e.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Strengths">
            <Textarea
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="What do customers praise? Distribution, brand, pricing, speed?"
            />
          </Field>
          <Field label="Weaknesses / opportunities">
            <Textarea
              value={weaknesses}
              onChange={(e) => setWeaknesses(e.target.value)}
              placeholder="Common complaints, missing segments, slow delivery, poor packaging?"
            />
          </Field>
        </div>

        <Field label="Source URL" hint="Website, map listing, or review page where you observed this competitor">
          <Input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://…"
          />
        </Field>
      </form>
    </Modal>
  );
}
