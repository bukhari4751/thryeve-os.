"use client";

import { useState } from "react";
import { AlertCircle, BookmarkPlus, ExternalLink, Search, TrendingUp } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Button, Field, Input, Modal, Notice, Select } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { useToast } from "@/components/hooks";
import { TRENDS_GEOS, TRENDS_TIMEFRAMES, type TrendsResult } from "@/lib/trends-provider";
import { errorMessage } from "@/lib/utils";

export function InlineTrendsCheck({
  defaultQuery,
  buttonLabel = "Check Google Trends",
  onSaved,
}: {
  defaultQuery: string;
  buttonLabel?: string;
  onSaved?: () => Promise<void> | void;
}) {
  const { supabase, tenant, businessId, can } = useWorkspace();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(defaultQuery);
  const [geo, setGeo] = useState("IN");
  const [timeframe, setTimeframe] = useState<(typeof TRENDS_TIMEFRAMES)[number]["value"]>("today 12-m");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrendsResult | null>(null);

  async function runQuery(qStr = query, g = geo, tf = timeframe) {
    if (!qStr.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/market/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: qStr.trim(), geo: g, date: tf, gprop: "", tenantId: tenant.id }),
      });
      const json = (await res.json()) as TrendsResult & { error?: string };
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      setResult(json);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function saveObservation() {
    if (!result || !can.write || !result.summaries.length) return;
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
        limitations: `${result.limitations} Peak: ${s.peak} (${s.peakDate}); Latest: ${s.latest} (${s.latestDate}).`,
        observed_at: observedAt,
      }));
      const { error: err } = await supabase.from("market_observations").insert(rows);
      if (err) throw err;
      toast("success", "Saved Google Trends observation to Market Intelligence.");
      if (onSaved) await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const chartData = result ? result.points.map((p) => ({ dateLabel: p.dateLabel, ...p.values })) : [];

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        icon={<TrendingUp className="size-3.5 text-teal" />}
        onClick={() => {
          setQuery(defaultQuery);
          setOpen(true);
          if (!result && defaultQuery.trim()) void runQuery(defaultQuery, geo, timeframe);
        }}
      >
        {buttonLabel}
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="Google Trends Demand Check" size="lg">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <Field label="Keyword(s)">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. cloud kitchen" />
              </Field>
            </div>
            <div className="sm:col-span-3">
              <Field label="Geography">
                <Select value={geo} onChange={(e) => setGeo(e.target.value)}>
                  {TRENDS_GEOS.map((g) => (
                    <option key={g.value || "world"} value={g.value}>{g.label}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="sm:col-span-4 flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label="Timeframe">
                  <Select value={timeframe} onChange={(e) => setTimeframe(e.target.value as (typeof TRENDS_TIMEFRAMES)[number]["value"])}>
                    {TRENDS_TIMEFRAMES.map((tf) => (
                      <option key={tf.value} value={tf.value}>{tf.label}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button size="md" loading={loading} onClick={() => runQuery()} icon={<Search className="size-4" />}>
                Fetch
              </Button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-3 text-xs text-rose">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="teal">{result.providerName}</Badge>
                  <Badge tone="blue">{result.geography}</Badge>
                  <Badge tone="neutral">{result.timeWindow}</Badge>
                  {result.sourceUrl && (
                    <a href={result.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-blue hover:underline">
                      Source <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
                {can.write && (
                  <Button size="sm" loading={saving} onClick={saveObservation} icon={<BookmarkPlus className="size-3.5" />}>
                    Save Observation
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {result.summaries.map((s) => (
                  <div key={s.query} className="rounded-xl border border-line bg-bg-soft p-3 text-xs">
                    <p className="font-semibold text-fg">{s.query}</p>
                    <div className="mt-2 flex justify-between">
                      <span>Avg: <strong className="text-fg">{s.average}</strong></span>
                      <span>Peak: <strong className="text-teal">{s.peak}</strong></span>
                      <span>Latest: <strong className="text-violet">{s.latest}</strong></span>
                    </div>
                  </div>
                ))}
              </div>

              {chartData.length > 0 && (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="dateLabel" tick={{ fill: "var(--muted)", fontSize: 11 }} interval="preserveStartEnd" />
                      <YAxis domain={[0, 100]} tick={{ fill: "var(--muted)", fontSize: 11 }} width={32} />
                      <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line-strong)", borderRadius: 12, fontSize: 12 }} />
                      {result.queries.map((q) => (
                        <Line key={q} type="monotone" dataKey={q} stroke="var(--blue)" strokeWidth={2.2} dot={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <Notice tone="blue">{result.limitations}</Notice>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
