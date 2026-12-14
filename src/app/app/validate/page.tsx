"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  FlaskConical,
  MapPin,
  Percent,
  Plus,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { scoped, useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  EvidenceBadge,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Progress,
  Select,
  Stat,
  Tabs,
  Textarea,
  type Tone,
} from "@/components/ui";
import { errorMessage, formatDate, formatMoney, formatNumber, pct, slugify, toNum } from "@/lib/utils";

type ExperimentStatus = "draft" | "running" | "paused" | "completed";
type ExperimentDecision = "proceed" | "improve" | "stop";
type SuccessMetric = "enquiry_rate" | "waitlist_rate" | "booking_rate" | "order_rate";

type ValidationExperiment = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  name: string;
  hypothesis: string;
  target_segment: string | null;
  geography: string | null;
  offer: string | null;
  price: number | string | null;
  currency: string;
  success_metric: string;
  success_threshold: number | string;
  min_sample: number;
  status: ExperimentStatus;
  starts_on: string | null;
  ends_on: string | null;
  public_slug: string | null;
  landing_headline: string | null;
  landing_subtext: string | null;
  cta_label: string | null;
  budget: number | string | null;
  campaign_approved_at: string | null;
  decision: ExperimentDecision | null;
  decision_notes: string | null;
  decided_at: string | null;
  created_at: string;
};

type ExperimentEventRow = {
  experiment_id: string;
  event_type: "view" | "cta_click" | "enquiry" | "waitlist" | "booking" | "order";
  session_id: string | null;
};

type ExperimentStats = {
  views: number;
  ctaClicks: number;
  conversions: number;
};

const STATUS_TONE: Record<ExperimentStatus, Tone> = {
  draft: "neutral",
  running: "teal",
  paused: "amber",
  completed: "blue",
};

const DECISION_TONE: Record<ExperimentDecision, Tone> = {
  proceed: "green",
  improve: "amber",
  stop: "rose",
};

const METRIC_LABELS: Record<SuccessMetric, string> = {
  enquiry_rate: "Enquiry rate",
  waitlist_rate: "Waitlist rate",
  booking_rate: "Booking rate",
  order_rate: "Order rate",
};

const CONVERSION_EVENTS = new Set(["enquiry", "waitlist", "booking", "order"]);

type CreateFormState = {
  name: string;
  hypothesis: string;
  target_segment: string;
  geography: string;
  offer: string;
  price: string;
  success_metric: SuccessMetric;
  success_threshold: string;
  min_sample: string;
  starts_on: string;
  ends_on: string;
  landing_headline: string;
  landing_subtext: string;
  cta_label: string;
  budget: string;
};

const INITIAL_FORM: CreateFormState = {
  name: "",
  hypothesis: "",
  target_segment: "",
  geography: "",
  offer: "",
  price: "",
  success_metric: "enquiry_rate",
  success_threshold: "5",
  min_sample: "100",
  starts_on: "",
  ends_on: "",
  landing_headline: "",
  landing_subtext: "",
  cta_label: "Join the waitlist",
  budget: "",
};

export default function ValidatePage() {
  const { supabase, tenant, businessId, business, can } = useWorkspace();
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState<"all" | ExperimentStatus>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateFormState>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    const expQuery = scoped(
      supabase.from("validation_experiments").select("*"),
      tenant.id,
      businessId,
    ).order("created_at", { ascending: false });

    const experiments = must<ValidationExperiment[]>(await expQuery) ?? [];

    let events: ExperimentEventRow[] = [];
    if (experiments.length > 0) {
      const ids = experiments.map((e) => e.id);
      events =
        must<ExperimentEventRow[]>(
          await supabase
            .from("experiment_events")
            .select("experiment_id, event_type, session_id")
            .eq("tenant_id", tenant.id)
            .in("experiment_id", ids),
        ) ?? [];
    }

    return { experiments, events };
  }, [tenant.id, businessId]);

  const statsByExp = useMemo(() => {
    const map = new Map<string, { viewSessions: Set<string>; ctaClicks: number; conversions: number }>();
    if (!data) return new Map<string, ExperimentStats>();

    data.events.forEach((ev, idx) => {
      let bucket = map.get(ev.experiment_id);
      if (!bucket) {
        bucket = { viewSessions: new Set<string>(), ctaClicks: 0, conversions: 0 };
        map.set(ev.experiment_id, bucket);
      }
      if (ev.event_type === "view") {
        bucket.viewSessions.add(ev.session_id || `anon-${idx}`);
      } else if (ev.event_type === "cta_click") {
        bucket.ctaClicks += 1;
      } else if (CONVERSION_EVENTS.has(ev.event_type)) {
        bucket.conversions += 1;
      }
    });

    const out = new Map<string, ExperimentStats>();
    map.forEach((b, id) => {
      out.set(id, {
        views: b.viewSessions.size,
        ctaClicks: b.ctaClicks,
        conversions: b.conversions,
      });
    });
    return out;
  }, [data]);

  const experiments = useMemo(() => data?.experiments ?? [], [data]);

  const counts = useMemo(() => {
    const c = { all: experiments.length, draft: 0, running: 0, paused: 0, completed: 0 };
    for (const exp of experiments) c[exp.status] += 1;
    return c;
  }, [experiments]);

  const totals = useMemo(() => {
    let views = 0;
    let conversions = 0;
    let decided = 0;
    for (const exp of experiments) {
      const s = statsByExp.get(exp.id);
      if (s) {
        views += s.views;
        conversions += s.conversions;
      }
      if (exp.decision) decided += 1;
    }
    return { views, conversions, decided };
  }, [experiments, statsByExp]);

  const filtered = useMemo(
    () => (statusFilter === "all" ? experiments : experiments.filter((e) => e.status === statusFilter)),
    [experiments, statusFilter],
  );

  const openCreateModal = () => {
    setForm({
      ...INITIAL_FORM,
      geography: business?.city ? [business.city, business.state].filter(Boolean).join(", ") : "",
    });
    setFormError(null);
    setCreateOpen(true);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!can.write) return;
    const trimmedName = form.name.trim();
    const trimmedHypothesis = form.hypothesis.trim();
    if (!trimmedName || !trimmedHypothesis) {
      setFormError("Experiment name and hypothesis are required.");
      return;
    }
    const threshold = Number(form.success_threshold);
    const minSample = Number(form.min_sample);
    if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100) {
      setFormError("Success threshold must be between 0.1% and 100%.");
      return;
    }
    if (!Number.isInteger(minSample) || minSample < 1) {
      setFormError("Minimum sample size must be a whole number of at least 1.");
      return;
    }
    if (form.starts_on && form.ends_on && form.ends_on < form.starts_on) {
      setFormError("End date must be on or after start date.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const baseSlug = slugify(trimmedName) || "experiment";
      const publicSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      const { error: insertErr } = await supabase.from("validation_experiments").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        name: trimmedName,
        hypothesis: trimmedHypothesis,
        target_segment: form.target_segment.trim() || null,
        geography: form.geography.trim() || null,
        offer: form.offer.trim() || null,
        price: form.price !== "" ? Number(form.price) : null,
        currency: tenant.default_currency,
        success_metric: form.success_metric,
        success_threshold: threshold,
        min_sample: minSample,
        status: "draft",
        starts_on: form.starts_on || null,
        ends_on: form.ends_on || null,
        public_slug: publicSlug,
        landing_headline: form.landing_headline.trim() || trimmedName,
        landing_subtext: form.landing_subtext.trim() || null,
        cta_label: form.cta_label.trim() || "Join the waitlist",
        budget: form.budget !== "" ? Number(form.budget) : null,
      });

      if (insertErr) throw new Error(insertErr.message);

      toast("success", `Experiment "${trimmedName}" created in draft.`);
      setCreateOpen(false);
      await reload(true);
    } catch (err) {
      const msg = errorMessage(err);
      setFormError(msg);
      toast("error", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 2 · Real Demand Proof"
        title="Validation Lab"
        description="Test hypotheses with live landing pages, track observed visitor conversions, and make evidence-based proceed, improve, or stop decisions."
        actions={
          <Button
            icon={<Plus className="size-4" />}
            onClick={openCreateModal}
            disabled={!can.write}
            title={!can.write ? "Your role has read-only access" : undefined}
          >
            New experiment
          </Button>
        }
      />

      {loading && <LoadingBlock rows={5} />}
      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {!loading && !error && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Total experiments"
              value={formatNumber(experiments.length)}
              hint={`${counts.running} running · ${totals.decided} decided`}
              icon={<FlaskConical className="size-4" />}
              tone="violet"
            />
            <Stat
              label="Active tests"
              value={formatNumber(counts.running)}
              hint={`${counts.draft} draft · ${counts.paused} paused`}
              icon={<Sparkles className="size-4" />}
              tone="teal"
            />
            <Stat
              label="Observed unique views"
              value={formatNumber(totals.views)}
              hint="Deduplicated per browser session"
              icon={<Eye className="size-4" />}
              tone="blue"
            />
            <Stat
              label="Observed conversions"
              value={pct(totals.conversions, totals.views)}
              hint={`${formatNumber(totals.conversions)} conversions / ${formatNumber(totals.views)} views`}
              icon={<Percent className="size-4" />}
              tone="green"
            />
          </div>

          {experiments.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="size-5" />}
              title="No validation experiments yet"
              description="Create your first real-world demand test with a clear hypothesis, target audience, offer, and measurable conversion threshold."
              action={
                <Button icon={<Plus className="size-4" />} onClick={openCreateModal} disabled={!can.write}>
                  Create first experiment
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs
                  value={statusFilter}
                  onChange={setStatusFilter}
                  tabs={[
                    { value: "all", label: "All", count: counts.all },
                    { value: "running", label: "Running", count: counts.running },
                    { value: "draft", label: "Draft", count: counts.draft },
                    { value: "paused", label: "Paused", count: counts.paused },
                    { value: "completed", label: "Completed", count: counts.completed },
                  ]}
                />
                <div className="flex items-center gap-2 text-xs text-muted">
                  <EvidenceBadge value="observed" />
                  <span>Live landing page events</span>
                </div>
              </div>

              {filtered.length === 0 ? (
                <EmptyState
                  title={`No ${statusFilter} experiments`}
                  description="Switch filters above or create a new experiment to start collecting demand evidence."
                  action={
                    <Button variant="secondary" onClick={() => setStatusFilter("all")}>
                      Show all experiments
                    </Button>
                  }
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {filtered.map((exp) => {
                    const stats = statsByExp.get(exp.id) ?? { views: 0, ctaClicks: 0, conversions: 0 };
                    const samplePct = exp.min_sample > 0 ? Math.min(100, (stats.views / exp.min_sample) * 100) : 0;
                    const currency = exp.currency || tenant.default_currency;
                    const metricLabel =
                      METRIC_LABELS[exp.success_metric as SuccessMetric] ?? exp.success_metric.replace("_", " ");

                    return (
                      <Card key={exp.id} className="flex flex-col justify-between gap-4 transition hover:border-line-strong">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone={STATUS_TONE[exp.status]}>{exp.status}</Badge>
                                {exp.decision && (
                                  <Badge tone={DECISION_TONE[exp.decision]}>
                                    <CheckCircle2 className="size-3" />
                                    Decision: {exp.decision}
                                  </Badge>
                                )}
                                {exp.campaign_approved_at && <Badge tone="violet">Spend approved</Badge>}
                              </div>
                              <Link
                                href={`/app/validate/${exp.id}`}
                                className="mt-2 block font-display text-lg font-semibold text-fg hover:text-violet"
                              >
                                {exp.name}
                              </Link>
                            </div>
                            <Link
                              href={`/app/validate/${exp.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg-soft px-2.5 py-1.5 text-xs font-medium text-fg hover:border-line-strong hover:bg-surface-2"
                            >
                              Inspect <ArrowUpRight className="size-3.5" />
                            </Link>
                          </div>

                          <p className="text-sm leading-relaxed text-muted">{exp.hypothesis}</p>

                          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                            {exp.target_segment && (
                              <span className="inline-flex items-center gap-1.5">
                                <Users className="size-3.5 text-violet" />
                                {exp.target_segment}
                              </span>
                            )}
                            {exp.geography && (
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="size-3.5 text-blue" />
                                {exp.geography}
                              </span>
                            )}
                            {(exp.starts_on || exp.ends_on) && (
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="size-3.5 text-teal" />
                                {formatDate(exp.starts_on)} – {formatDate(exp.ends_on)}
                              </span>
                            )}
                          </div>

                          {(exp.offer || exp.price !== null) && (
                            <div className="rounded-xl border border-line bg-bg-soft px-3 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-fg">{exp.offer || "Offer configured"}</span>
                                {exp.price !== null && (
                                  <span className="font-display text-sm font-semibold text-teal">
                                    {formatMoney(exp.price, currency)}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 border-t border-line pt-3">
                          <div className="grid grid-cols-3 gap-2">
                            <div className="rounded-xl bg-bg-soft px-3 py-2">
                              <p className="text-[11px] text-muted">Unique views</p>
                              <p className="mt-0.5 font-display text-base font-semibold text-fg">
                                {formatNumber(stats.views)}
                              </p>
                              <p className="text-[10px] text-muted">Target: {formatNumber(exp.min_sample)}</p>
                            </div>
                            <div className="rounded-xl bg-bg-soft px-3 py-2">
                              <p className="text-[11px] text-muted">Conversions</p>
                              <p className="mt-0.5 font-display text-base font-semibold text-fg">
                                {formatNumber(stats.conversions)}
                              </p>
                              <p className="text-[10px] text-muted">Enq / Wait / Book / Ord</p>
                            </div>
                            <div className="rounded-xl bg-bg-soft px-3 py-2">
                              <p className="text-[11px] text-muted">Conv. rate</p>
                              <p className="mt-0.5 font-display text-base font-semibold text-teal">
                                {pct(stats.conversions, stats.views)}
                              </p>
                              <p className="text-[10px] text-muted">
                                {stats.conversions} / {stats.views} · goal {toNum(exp.success_threshold)}%
                              </p>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-muted">
                              <span className="inline-flex items-center gap-1">
                                <Target className="size-3 text-violet" />
                                Sample progress ({metricLabel})
                              </span>
                              <span>
                                {formatNumber(stats.views)} / {formatNumber(exp.min_sample)} views
                              </span>
                            </div>
                            <Progress value={samplePct} tone={stats.views >= exp.min_sample ? "teal" : "violet"} />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <Link
                              href={`/app/validate/${exp.id}`}
                              className="text-xs font-medium text-violet hover:underline"
                            >
                              View funnel, UTM builder & decision →
                            </Link>
                            {exp.status === "running" && exp.public_slug && (
                              <a
                                href={`/e/${exp.public_slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal/30 bg-teal/10 px-2.5 py-1 text-xs font-medium text-teal hover:bg-teal/15"
                              >
                                Public page <ExternalLink className="size-3" />
                              </a>
                            )}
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

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create validation experiment"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="create-experiment-form" loading={saving} disabled={!can.write}>
              Create experiment
            </Button>
          </>
        }
      >
        <form id="create-experiment-form" onSubmit={handleCreate} className="space-y-4">
          {formError && <ErrorState message={formError} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Experiment name *" className="sm:col-span-2">
              <Input
                required
                placeholder="e.g. Same-day Cold-Pressed Juice Subscription — Koramangala"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>

            <Field
              label="Hypothesis *"
              hint="What customer behaviour are you testing, and why?"
              className="sm:col-span-2"
            >
              <Textarea
                required
                placeholder="If we offer a weekly 5-bottle doorstep pack at ₹699, at least 6% of local gym-goers visiting our page will join the waitlist."
                value={form.hypothesis}
                onChange={(e) => setForm((f) => ({ ...f, hypothesis: e.target.value }))}
              />
            </Field>

            <Field label="Target segment">
              <Input
                placeholder="e.g. Working professionals aged 24–38"
                value={form.target_segment}
                onChange={(e) => setForm((f) => ({ ...f, target_segment: e.target.value }))}
              />
            </Field>

            <Field label="Geography">
              <Input
                placeholder="e.g. Bengaluru — Koramangala & Indiranagar"
                value={form.geography}
                onChange={(e) => setForm((f) => ({ ...f, geography: e.target.value }))}
              />
            </Field>

            <Field label="Offer description">
              <Input
                placeholder="e.g. 5-day trial pack delivered at 7 AM"
                value={form.offer}
                onChange={(e) => setForm((f) => ({ ...f, offer: e.target.value }))}
              />
            </Field>

            <Field label={`Offer price (${tenant.default_currency})`}>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 699"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              />
            </Field>

            <Field label="Success metric">
              <Select
                value={form.success_metric}
                onChange={(e) => setForm((f) => ({ ...f, success_metric: e.target.value as SuccessMetric }))}
              >
                <option value="enquiry_rate">Enquiry rate</option>
                <option value="waitlist_rate">Waitlist rate</option>
                <option value="booking_rate">Booking rate</option>
                <option value="order_rate">Order rate</option>
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Threshold (%) *">
                <Input
                  type="number"
                  required
                  min="0.1"
                  max="100"
                  step="0.1"
                  value={form.success_threshold}
                  onChange={(e) => setForm((f) => ({ ...f, success_threshold: e.target.value }))}
                />
              </Field>
              <Field label="Min sample (views) *">
                <Input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={form.min_sample}
                  onChange={(e) => setForm((f) => ({ ...f, min_sample: e.target.value }))}
                />
              </Field>
            </div>

            <Field label="Start date">
              <Input
                type="date"
                value={form.starts_on}
                onChange={(e) => setForm((f) => ({ ...f, starts_on: e.target.value }))}
              />
            </Field>

            <Field label="End date">
              <Input
                type="date"
                value={form.ends_on}
                onChange={(e) => setForm((f) => ({ ...f, ends_on: e.target.value }))}
              />
            </Field>

            <Field label={`Planned paid ad budget (${tenant.default_currency})`} hint="Paid spend requires separate approval before launch">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 5000"
                value={form.budget}
                onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
              />
            </Field>

            <Field label="Primary CTA button label">
              <Input
                placeholder="Join the waitlist"
                value={form.cta_label}
                onChange={(e) => setForm((f) => ({ ...f, cta_label: e.target.value }))}
              />
            </Field>

            <Field label="Public landing headline" className="sm:col-span-2" hint="Defaults to experiment name if left blank">
              <Input
                placeholder="Fresh cold-pressed nutrition at your door before 7 AM"
                value={form.landing_headline}
                onChange={(e) => setForm((f) => ({ ...f, landing_headline: e.target.value }))}
              />
            </Field>

            <Field label="Public landing subtext" className="sm:col-span-2">
              <Textarea
                placeholder="Explain the key benefit, delivery window, and why early signups matter."
                value={form.landing_subtext}
                onChange={(e) => setForm((f) => ({ ...f, landing_subtext: e.target.value }))}
              />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
