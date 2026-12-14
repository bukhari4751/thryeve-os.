"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Info,
  KeyRound,
  Search,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Card, Field, Input, Notice, Select } from "@/components/ui";
import { useAsync, useToast } from "@/components/hooks";
import { useWorkspace } from "@/components/workspace";
import {
  TRENDS_GEOS,
  TRENDS_PROPERTIES,
  TRENDS_TIMEFRAMES,
  type TrendsProviderStatus,
  type TrendsResult,
} from "@/lib/trends-provider";
import { errorMessage, formatDate } from "@/lib/utils";

const LINE_COLORS = ["var(--violet)", "var(--teal)", "var(--blue)", "var(--amber)", "var(--rose)"];

export function GoogleTrendsExplorer({ onSavedObservations }: { onSavedObservations: () => Promise<void> }) {
  const { supabase, tenant, businessId, can } = useWorkspace();
  const toast = useToast();

  const { data: status, loading: statusLoading } = useAsync<TrendsProviderStatus>(async () => {
    const res = await fetch("/api/market/trends", { cache: "no-store" });
    if (!res.ok) throw new Error("Could not check trends provider status");
    return (await res.json()) as TrendsProviderStatus;
  }, []);

  const [query, setQuery] = useState("");
  const [geo, setGeo] = useState("IN");
  const [timeframe, setTimeframe] = useState<(typeof TRENDS_TIMEFRAMES)[number]["value"]>("today 12-m");
  const [gprop, setGprop] = useState<(typeof TRENDS_PROPERTIES)[number]["value"]>("");
  const [fetching, setFetching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [result, setResult] = useState<TrendsResult | null>(null);

  const chartData = useMemo(() => {
    if (!result) return [];
    return result.points.map((pt) => ({
      dateLabel: pt.dateLabel,
      isoDate: pt.isoDate,
      partial: pt.partial,
      ...pt.values,
    }));
  }, [result]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      setFetchError("Enter 1 to 5 comma-separated keywords.");
      return;
    }
    setFetchError(null);
    setFetching(true);
    try {
      const res = await fetch("/api/market/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: query.trim(), geo, date: timeframe, gprop, tenantId: tenant.id }),
      });
      const json = (await res.json()) as TrendsResult & { error?: string };
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      setResult(json);
      if (json.points.length === 0) {
        toast("info", "No Google Trends data points were returned for that query & geography.");
      }
    } catch (err) {
      setFetchError(errorMessage(err));
    } finally {
      setFetching(false);
    }
  }

  async function handleSaveToObservations() {
    if (!result || !can.write || result.summaries.length === 0) return;
    setSaving(true);
    try {
      const observedAt = result.retrievedAt.slice(0, 10);
      const rows = result.summaries.map((s) => ({
        tenant_id: tenant.id,
        business_id: businessId,
        provider: result.providerName,
        query: s.query,
        geography: result.geography,
        time_window: `${result.timeWindow} (${result.searchType})`,
        metric: "Relative search interest (period avg, 0–100)",
        value: s.average,
        unit: "index (0–100)",
        evidence_class: "platform_estimate",
        confidence: s.pointCount >= 12 ? "medium" : "low",
        source_url: result.sourceUrl,
        limitations: `${result.limitations} Peak: ${s.peak} (${s.peakDate}); Latest: ${s.latest} (${s.latestDate}); Points: ${s.pointCount}.`,
        observed_at: observedAt,
      }));
      const { error } = await supabase.from("market_observations").insert(rows);
      if (error) throw error;
      toast("success", `Saved ${rows.length} trend observation${rows.length === 1 ? "" : "s"} to Market Observations.`);
      await onSavedObservations();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const configured = Boolean(status?.configured);

  return (
    <Card className={configured ? "border-teal/30" : "border-amber/25"}>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                configured ? "bg-teal/15 text-teal" : "bg-amber/12 text-amber"
              }`}
            >
              <TrendingUp className="size-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-fg">GoogleTrendsProvider</h2>
                {statusLoading ? (
                  <Badge tone="neutral">Checking server config…</Badge>
                ) : configured ? (
                  <Badge tone="teal">
                    <CheckCircle2 className="size-3" /> Connected · {status?.providerName}
                  </Badge>
                ) : (
                  <Badge tone="amber">Not configured</Badge>
                )}
                <Badge tone="neutral">Server-side only · No scraping</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                Google Trends values represent <span className="font-medium text-fg">normalized relative search interest (0–100)</span> for a specific query, geography, and timeframe — never absolute search volume, customer count, or market size.
              </p>
            </div>
          </div>
        </div>

        {/* Truthful unconfigured instructions */}
        {!statusLoading && !configured && (
          <Notice tone="amber" title="Server API key required for live queries" icon={<KeyRound className="mt-0.5 size-4 shrink-0 text-amber" />}>
            <p>
              No server-side key is active yet. To enable live queries via <span className="font-medium text-fg">SerpApi Google Trends</span> (or the official Google Trends API), add one of the following to <code className="rounded bg-bg px-1 py-0.5 text-fg">apps/web/.env.local</code> and restart the dev server:
            </p>
            <div className="mt-2 rounded-lg border border-line bg-bg/80 p-2.5 font-mono text-[11px] text-fg">
              <div>SERPAPI_API_KEY=your_serpapi_key_here</div>
              <div className="mt-1 text-muted"># Or official Google Trends API:</div>
              <div>GOOGLE_TRENDS_API_BASE_URL=https://...</div>
              <div>GOOGLE_TRENDS_API_KEY=your_google_key_here</div>
            </div>
            <p className="mt-2">
              Credentials stay strictly on the server and are never exposed to the browser. Never fabricate trend numbers when unconfigured.
            </p>
          </Notice>
        )}

        {/* Query Form */}
        <form onSubmit={handleSearch} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-12 xl:col-span-4">
            <Field label="Keywords (1–5 comma-separated)">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. cloud kitchen, specialty coffee"
                disabled={!configured || fetching}
              />
            </Field>
          </div>
          <div className="md:col-span-4 xl:col-span-3">
            <Field label="Geography">
              <Select value={geo} onChange={(e) => setGeo(e.target.value)} disabled={!configured || fetching}>
                {TRENDS_GEOS.map((g) => (
                  <option key={g.value || "world"} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="md:col-span-4 xl:col-span-2">
            <Field label="Timeframe">
              <Select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as (typeof TRENDS_TIMEFRAMES)[number]["value"])}
                disabled={!configured || fetching}
              >
                {TRENDS_TIMEFRAMES.map((tf) => (
                  <option key={tf.value} value={tf.value}>
                    {tf.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex items-end gap-2 md:col-span-4 xl:col-span-3">
            <div className="min-w-0 flex-1">
              <Field label="Search type">
                <Select
                  value={gprop}
                  onChange={(e) => setGprop(e.target.value as (typeof TRENDS_PROPERTIES)[number]["value"])}
                  disabled={!configured || fetching}
                >
                  {TRENDS_PROPERTIES.map((p) => (
                    <option key={p.value || "web"} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button type="submit" loading={fetching} disabled={!configured} icon={<Search className="size-4" />}>
              Fetch
            </Button>
          </div>
        </form>

        {fetchError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-3 text-xs text-rose">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
        )}

        {/* Live Result Chart + Summaries */}
        {result && (
          <div className="space-y-4 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="teal">{result.providerName}</Badge>
                <Badge tone="blue">{result.geography}</Badge>
                <Badge tone="neutral">{result.timeWindow}</Badge>
                <Badge tone="neutral">{result.searchType}</Badge>
                <span>Retrieved {formatDate(result.retrievedAt)}</span>
                {result.sourceUrl && (
                  <a
                    href={result.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue hover:underline"
                  >
                    Google Trends source <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
              {can.write && result.summaries.length > 0 && (
                <Button size="sm" variant="secondary" loading={saving} onClick={handleSaveToObservations} icon={<BookmarkPlus className="size-3.5" />}>
                  Save to Market Observations
                </Button>
              )}
            </div>

            {/* Per-keyword summaries */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {result.summaries.map((s, idx) => (
                <div key={s.query} className="rounded-xl border border-line bg-bg-soft p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-display text-sm font-semibold text-fg">
                      <span className="size-2.5 rounded-full" style={{ background: LINE_COLORS[idx % LINE_COLORS.length] }} />
                      {s.query}
                    </span>
                    <span className="text-[11px] text-muted">{s.pointCount} pts</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[10px] uppercase text-muted">Average</p>
                      <p className="font-display text-base font-bold text-fg">{s.average}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted">Peak</p>
                      <p className="font-display text-base font-bold text-teal">{s.peak}</p>
                      <p className="truncate text-[10px] text-muted">{s.peakDate}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted">Latest</p>
                      <p className="font-display text-base font-bold text-violet">{s.latest}</p>
                      <p className="truncate text-[10px] text-muted">{s.latestDate}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Time-series chart */}
            {chartData.length > 0 ? (
              <div className="h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="dateLabel" tick={{ fill: "var(--muted)", fontSize: 11 }} stroke="var(--line)" interval="preserveStartEnd" />
                    <YAxis domain={[0, 100]} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                    <Tooltip
                      contentStyle={{ background: "var(--surface)", border: "1px solid var(--line-strong)", borderRadius: 12, fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {result.queries.map((q, idx) => (
                      <Line
                        key={q}
                        type="monotone"
                        dataKey={q}
                        name={`${q} (0–100 index)`}
                        stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                        strokeWidth={2.2}
                        dot={false}
                        activeDot={{ r: 5 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
                No timeline data points returned for this keyword/region combination.
              </div>
            )}

            <Notice tone="blue" icon={<Info className="mt-0.5 size-4 shrink-0 text-blue" />}>
              {result.limitations}
            </Notice>
          </div>
        )}
      </div>
    </Card>
  );
}
