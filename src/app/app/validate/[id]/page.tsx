"use client";

import Link from "next/link";
import { use, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FlaskConical,
  Link2,
  MapPin,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  StopCircle,
  Target,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { InlineTrendsCheck } from "@/components/inline-trends-button";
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
  Table,
  Td,
  Textarea,
  Th,
  type Tone,
} from "@/components/ui";
import { cn, errorMessage, formatDate, formatMoney, formatNumber, pct, timeAgo, toNum } from "@/lib/utils";

type ExperimentStatus = "draft" | "running" | "paused" | "completed";
type ExperimentDecision = "proceed" | "improve" | "stop";
type EventType = "view" | "cta_click" | "enquiry" | "waitlist" | "booking" | "order";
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
  campaign_approved_by: string | null;
  decision: ExperimentDecision | null;
  decision_notes: string | null;
  decided_at: string | null;
  unit_selling_price: number | string | null;
  unit_product_cost: number | string | null;
  unit_marketing_cost: number | string | null;
  unit_other_cost: number | string | null;
  created_at: string;
  updated_at: string;
};

type ExperimentEvent = {
  id: number;
  experiment_id: string;
  event_type: EventType;
  session_id: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  referrer: string | null;
  created_at: string;
};

type ExperimentLead = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";
  score: number;
  utm_source: string | null;
  utm_campaign: string | null;
  created_at: string;
};

type DirectoryMember = {
  user_id: string;
  full_name: string | null;
  email: string;
  role: string;
  status: string;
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

const LEAD_STATUS_TONE: Record<ExperimentLead["status"], Tone> = {
  new: "violet",
  contacted: "blue",
  qualified: "teal",
  proposal: "amber",
  won: "green",
  lost: "rose",
};

const CONVERSION_TYPES = new Set<EventType>(["enquiry", "waitlist", "booking", "order"]);
const emptySubscribe = () => () => {};

function useOrigin() {
  return useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => "",
  );
}

type MetricCardProps = {
  label: string;
  value: string;
  definition: string;
  ratio: string;
  dateRange: string;
  tone?: "violet" | "blue" | "teal" | "green" | "amber";
};

function FunnelMetricCard({ label, value, definition, ratio, dateRange, tone = "violet" }: MetricCardProps) {
  const accent = {
    violet: "text-violet",
    blue: "text-blue",
    teal: "text-teal",
    green: "text-green",
    amber: "text-amber",
  }[tone];

  return (
    <div className="card flex flex-col justify-between gap-2.5 p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-fg">{label}</p>
        <Badge tone="teal" className="shrink-0 text-[10px]">
          Observed · Thryeve landing page events
        </Badge>
      </div>
      <div>
        <p className={cn("font-display text-2xl font-semibold tracking-tight", accent)}>{value}</p>
        <p className="mt-1 text-[11px] font-medium text-fg/85">{ratio}</p>
      </div>
      <div className="space-y-1 border-t border-line pt-2 text-[11px] text-muted">
        <p>{definition}</p>
        <p className="flex items-center gap-1 text-[10px] text-muted/85">
          <Calendar className="size-3 shrink-0" />
          Window: {dateRange}
        </p>
      </div>
    </div>
  );
}

function EditExperimentModal({
  open,
  onClose,
  exp,
  currency,
  canWrite,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  exp: ValidationExperiment;
  currency: string;
  canWrite: boolean;
  onSaved: () => Promise<void>;
}) {
  const { supabase, tenant } = useWorkspace();
  const toast = useToast();

  const [name, setName] = useState(exp.name);
  const [hypothesis, setHypothesis] = useState(exp.hypothesis);
  const [targetSegment, setTargetSegment] = useState(exp.target_segment ?? "");
  const [geography, setGeography] = useState(exp.geography ?? "");
  const [offer, setOffer] = useState(exp.offer ?? "");
  const [price, setPrice] = useState(exp.price !== null ? String(exp.price) : "");
  const [budget, setBudget] = useState(exp.budget !== null ? String(exp.budget) : "");
  const [successMetric, setSuccessMetric] = useState<SuccessMetric>(
    (["enquiry_rate", "waitlist_rate", "booking_rate", "order_rate"].includes(exp.success_metric)
      ? exp.success_metric
      : "enquiry_rate") as SuccessMetric,
  );
  const [successThreshold, setSuccessThreshold] = useState(String(exp.success_threshold));
  const [minSample, setMinSample] = useState(String(exp.min_sample));
  const [startsOn, setStartsOn] = useState(exp.starts_on ?? "");
  const [endsOn, setEndsOn] = useState(exp.ends_on ?? "");
  const [headline, setHeadline] = useState(exp.landing_headline ?? "");
  const [subtext, setSubtext] = useState(exp.landing_subtext ?? "");
  const [ctaLabel, setCtaLabel] = useState(exp.cta_label ?? "Join the waitlist");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!name.trim() || !hypothesis.trim()) {
      setFormError("Name and hypothesis are required.");
      return;
    }
    const threshold = Number(successThreshold);
    const sample = Number(minSample);
    if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100) {
      setFormError("Success threshold must be between 0.1% and 100%.");
      return;
    }
    if (!Number.isInteger(sample) || sample < 1) {
      setFormError("Minimum sample must be at least 1.");
      return;
    }
    if (startsOn && endsOn && endsOn < startsOn) {
      setFormError("End date must be on or after start date.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const { error } = await supabase
        .from("validation_experiments")
        .update({
          name: name.trim(),
          hypothesis: hypothesis.trim(),
          target_segment: targetSegment.trim() || null,
          geography: geography.trim() || null,
          offer: offer.trim() || null,
          price: price !== "" ? Number(price) : null,
          budget: budget !== "" ? Number(budget) : null,
          success_metric: successMetric,
          success_threshold: threshold,
          min_sample: sample,
          starts_on: startsOn || null,
          ends_on: endsOn || null,
          landing_headline: headline.trim() || name.trim(),
          landing_subtext: subtext.trim() || null,
          cta_label: ctaLabel.trim() || "Join the waitlist",
        })
        .eq("id", exp.id)
        .eq("tenant_id", tenant.id);

      if (error) throw new Error(error.message);
      toast("success", "Experiment & landing page copy updated.");
      onClose();
      await onSaved();
    } catch (err) {
      const msg = errorMessage(err);
      setFormError(msg);
      toast("error", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit landing page copy & experiment settings"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="edit-exp-form" loading={saving} disabled={!canWrite}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="edit-exp-form" onSubmit={handleSave} className="space-y-4">
        {formError && <ErrorState message={formError} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Landing page headline" className="sm:col-span-2">
            <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
          </Field>
          <Field label="Landing page subtext" className="sm:col-span-2">
            <Textarea value={subtext} onChange={(e) => setSubtext(e.target.value)} />
          </Field>
          <Field label="Primary CTA button label">
            <Input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} />
          </Field>
          <Field label="Offer description">
            <Input value={offer} onChange={(e) => setOffer(e.target.value)} />
          </Field>
          <Field label={`Offer price (${currency})`}>
            <Input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Field label={`Planned paid ad budget (${currency})`}>
            <Input type="number" min="0" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          <Field label="Experiment name *" className="sm:col-span-2">
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Hypothesis *" className="sm:col-span-2">
            <Textarea required value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} />
          </Field>
          <Field label="Target segment">
            <Input value={targetSegment} onChange={(e) => setTargetSegment(e.target.value)} />
          </Field>
          <Field label="Geography">
            <Input value={geography} onChange={(e) => setGeography(e.target.value)} />
          </Field>
          <Field label="Success metric">
            <Select value={successMetric} onChange={(e) => setSuccessMetric(e.target.value as SuccessMetric)}>
              <option value="enquiry_rate">Enquiry rate</option>
              <option value="waitlist_rate">Waitlist rate</option>
              <option value="booking_rate">Booking rate</option>
              <option value="order_rate">Order rate</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Threshold (%)">
              <Input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={successThreshold}
                onChange={(e) => setSuccessThreshold(e.target.value)}
              />
            </Field>
            <Field label="Min sample">
              <Input type="number" min="1" step="1" value={minSample} onChange={(e) => setMinSample(e.target.value)} />
            </Field>
          </div>
          <Field label="Start date">
            <Input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </Field>
          <Field label="End date">
            <Input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function DecisionPanel({
  exp,
  views,
  conversions,
  metricConversions,
  canWrite,
  onSaved,
}: {
  exp: ValidationExperiment;
  views: number;
  conversions: number;
  metricConversions: number;
  canWrite: boolean;
  onSaved: () => Promise<void>;
}) {
  const { supabase, tenant } = useWorkspace();
  const toast = useToast();

  const [decision, setDecision] = useState<ExperimentDecision | "">(exp.decision ?? "");
  const [notes, setNotes] = useState(exp.decision_notes ?? "");
  const [saving, setSaving] = useState(false);

  const threshold = toNum(exp.success_threshold);
  const overallRate = views > 0 ? (conversions / views) * 100 : 0;
  const insufficientSample = views < exp.min_sample;

  const recommendation = useMemo(() => {
    if (insufficientSample) {
      return {
        tone: "amber" as const,
        badge: "Collect more evidence",
        suggested: null as ExperimentDecision | null,
        summary: `Insufficient sample size: ${formatNumber(views)} / ${formatNumber(exp.min_sample)} views — collect more evidence before deciding.`,
      };
    }
    if (overallRate >= threshold) {
      return {
        tone: "teal" as const,
        badge: "Rule-based signal: Proceed",
        suggested: "proceed" as ExperimentDecision,
        summary: `Observed conversion rate ${pct(conversions, views)} (${conversions} / ${views} unique views) meets or exceeds your ${threshold}% threshold across the minimum sample (${formatNumber(views)} / ${formatNumber(exp.min_sample)} views).`,
      };
    }
    if (conversions > 0 && overallRate >= threshold * 0.5) {
      return {
        tone: "blue" as const,
        badge: "Rule-based signal: Improve",
        suggested: "improve" as ExperimentDecision,
        summary: `Observed conversion rate ${pct(conversions, views)} (${conversions} / ${views}) is below the ${threshold}% target, but shows partial traction (at least half of target). Consider refining the offer, pricing, or targeting and running another test.`,
      };
    }
    return {
      tone: "amber" as const,
      badge: "Rule-based signal: Stop",
      suggested: "stop" as ExperimentDecision,
      summary: `Observed conversion rate ${pct(conversions, views)} (${conversions} / ${views}) is well below your ${threshold}% threshold after reaching the minimum sample (${formatNumber(views)} / ${formatNumber(exp.min_sample)} views).`,
    };
  }, [insufficientSample, views, exp.min_sample, overallRate, threshold, conversions]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canWrite || !decision) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("validation_experiments")
        .update({
          decision,
          decision_notes: notes.trim() || null,
        })
        .eq("id", exp.id)
        .eq("tenant_id", tenant.id);
      if (error) throw new Error(error.message);
      toast("success", `Decision recorded: ${decision.toUpperCase()}.`);
      await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<ClipboardCheck className="size-4" />}
        title="Evidence-based Decision Panel"
        subtitle="Transparent threshold check from observed landing page events"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <EvidenceBadge value="observed" />
            <EvidenceBadge value="modelled" />
          </div>
        }
      />

      <div className="space-y-4">
        <Notice
          tone={recommendation.tone}
          title={recommendation.badge}
          icon={
            insufficientSample ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />
            ) : (
              <Sparkles className="mt-0.5 size-4 shrink-0 text-teal" />
            )
          }
        >
          <p>{recommendation.summary}</p>
          <p className="mt-1.5 text-[11px] text-muted/90">
            Selected metric ({exp.success_metric.replace("_", " ")}):{" "}
            <strong className="text-fg">{pct(metricConversions, views)}</strong> ({metricConversions} / {views}) · Total
            conversions: <strong className="text-fg">{pct(conversions, views)}</strong> ({conversions} / {views}) ·
            Threshold: <strong className="text-fg">{threshold}%</strong>.
          </p>
          <p className="mt-1.5 text-[11px] text-muted/85">
            <strong>Limitations:</strong> Landing page enquiries, waitlist signups, and booking requests signal interest,
            not guaranteed paying revenue or profitability. Traffic quality, small-sample variance, and pricing friction
            can affect real purchase conversion.
          </p>
        </Notice>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Sample sufficiency</span>
            <span className="font-medium text-fg">
              {formatNumber(views)} / {formatNumber(exp.min_sample)} unique views ({pct(Math.min(views, exp.min_sample), exp.min_sample, 0)})
            </span>
          </div>
          <Progress value={exp.min_sample > 0 ? (views / exp.min_sample) * 100 : 0} tone={insufficientSample ? "amber" : "teal"} />
        </div>

        {exp.decision && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-bg-soft px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted">Current decision:</span>
              <Badge tone={DECISION_TONE[exp.decision]}>{exp.decision}</Badge>
            </div>
            {exp.decided_at && (
              <span className="text-muted">Recorded {formatDate(exp.decided_at)} ({timeAgo(exp.decided_at)})</span>
            )}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "proceed", label: "Proceed", desc: "Strong demand signal", tone: "border-green/40 bg-green/12 text-green" },
                { value: "improve", label: "Improve", desc: "Iterate & re-test", tone: "border-amber/40 bg-amber/12 text-amber" },
                { value: "stop", label: "Stop", desc: "Pause or pivot away", tone: "border-rose/40 bg-rose/12 text-rose" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={!canWrite}
                onClick={() => setDecision(opt.value)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
                  decision === opt.value
                    ? opt.tone
                    : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                <p className="font-display text-sm font-semibold">{opt.label}</p>
                <p className="mt-0.5 text-[11px] opacity-85">{opt.desc}</p>
              </button>
            ))}
          </div>

          <Field label="Decision notes & rationale">
            <Textarea
              disabled={!canWrite}
              placeholder="Document what you learned from real customer responses, traffic quality, and why you chose this outcome..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>

          <div className="flex items-center justify-between gap-2">
            {!canWrite ? (
              <p className="text-xs text-muted">Your role is read-only and cannot record decisions.</p>
            ) : (
              <p className="text-[11px] text-muted">Decisions are logged to the workspace audit trail.</p>
            )}
            <Button type="submit" loading={saving} disabled={!canWrite || !decision}>
              Save decision
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}

function parseOptAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function toAmountStr(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  return String(v);
}

function UnitEconomicsCard({
  exp,
  currency,
  canWrite,
  onSaved,
}: {
  exp: ValidationExperiment;
  currency: string;
  canWrite: boolean;
  onSaved: () => Promise<void>;
}) {
  const { supabase, tenant } = useWorkspace();
  const toast = useToast();

  const initialSelling = toAmountStr(exp.unit_selling_price);
  const initialProduct = toAmountStr(exp.unit_product_cost);
  const initialMarketing = toAmountStr(exp.unit_marketing_cost);
  const initialOther = toAmountStr(exp.unit_other_cost);

  const [sellingPriceStr, setSellingPriceStr] = useState(initialSelling);
  const [productCostStr, setProductCostStr] = useState(initialProduct);
  const [marketingCostStr, setMarketingCostStr] = useState(initialMarketing);
  const [otherCostStr, setOtherCostStr] = useState(initialOther);
  const [saving, setSaving] = useState(false);

  const isDirty =
    sellingPriceStr !== initialSelling ||
    productCostStr !== initialProduct ||
    marketingCostStr !== initialMarketing ||
    otherCostStr !== initialOther;

  const sellingPrice = parseOptAmount(sellingPriceStr);
  const productCost = parseOptAmount(productCostStr);
  const marketingCost = parseOptAmount(marketingCostStr);
  const otherCost = parseOptAmount(otherCostStr);

  const hasAnyCost = productCost !== null || marketingCost !== null || otherCost !== null;
  const totalVariableCost = hasAnyCost
    ? (productCost ?? 0) + (marketingCost ?? 0) + (otherCost ?? 0)
    : null;
  const contributionMargin =
    sellingPrice !== null && totalVariableCost !== null ? sellingPrice - totalVariableCost : null;
  const contributionMarginPct =
    contributionMargin !== null && sellingPrice !== null && sellingPrice > 0
      ? pct(contributionMargin, sellingPrice)
      : "—";

  const handleReset = () => {
    setSellingPriceStr(initialSelling);
    setProductCostStr(initialProduct);
    setMarketingCostStr(initialMarketing);
    setOtherCostStr(initialOther);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;

    const entries: Array<[string, string, number | null]> = [
      ["Unit selling price", sellingPriceStr, sellingPrice],
      ["Product / COGS cost", productCostStr, productCost],
      ["Marketing / CAC cost", marketingCostStr, marketingCost],
      ["Other variable cost", otherCostStr, otherCost],
    ];

    for (const [label, raw, parsed] of entries) {
      if (raw.trim() !== "" && parsed === null) {
        toast("error", `${label} must be a valid number.`);
        return;
      }
      if (parsed !== null && parsed < 0) {
        toast("error", `${label} cannot be negative.`);
        return;
      }
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from("validation_experiments")
        .update({
          unit_selling_price: sellingPrice,
          unit_product_cost: productCost,
          unit_marketing_cost: marketingCost,
          unit_other_cost: otherCost,
        })
        .eq("id", exp.id)
        .eq("tenant_id", tenant.id);
      if (error) throw new Error(error.message);
      toast("success", "Unit economics assumptions saved.");
      await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<Calculator className="size-4" />}
        title="Unit Economics"
        subtitle="Estimate per-order variable costs and contribution margin before scaling paid acquisition."
        action={<Badge tone="amber">Assumption / Estimate</Badge>}
      />

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={`Unit selling price (${currency})`}>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!canWrite || saving}
              placeholder="e.g. 999"
              value={sellingPriceStr}
              onChange={(e) => setSellingPriceStr(e.target.value)}
            />
          </Field>
          <Field label={`Product / COGS cost (${currency})`}>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!canWrite || saving}
              placeholder="e.g. 350"
              value={productCostStr}
              onChange={(e) => setProductCostStr(e.target.value)}
            />
          </Field>
          <Field label={`Marketing / CAC per order (${currency})`}>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!canWrite || saving}
              placeholder="e.g. 180"
              value={marketingCostStr}
              onChange={(e) => setMarketingCostStr(e.target.value)}
            />
          </Field>
          <Field label={`Other variable cost (${currency})`} hint="Packaging, logistics, gateway fees">
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!canWrite || saving}
              placeholder="e.g. 70"
              value={otherCostStr}
              onChange={(e) => setOtherCostStr(e.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-3 rounded-xl border border-line bg-bg-soft p-4 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Total Variable Cost / Order</p>
            <p className="mt-1 font-display text-xl font-semibold text-fg">
              {totalVariableCost !== null ? formatMoney(totalVariableCost, currency) : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {hasAnyCost ? "Product + Marketing + Other variable costs" : "Enter at least one cost input"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Contribution Margin / Order</p>
            <p
              className={cn(
                "mt-1 font-display text-xl font-semibold",
                contributionMargin === null
                  ? "text-muted"
                  : contributionMargin > 0
                    ? "text-teal"
                    : contributionMargin < 0
                      ? "text-rose"
                      : "text-amber",
              )}
            >
              {contributionMargin !== null ? formatMoney(contributionMargin, currency) : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">Selling price minus total variable cost</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Contribution Margin %</p>
            <p
              className={cn(
                "mt-1 font-display text-xl font-semibold",
                contributionMarginPct === "—"
                  ? "text-muted"
                  : contributionMargin !== null && contributionMargin > 0
                    ? "text-teal"
                    : contributionMargin !== null && contributionMargin < 0
                      ? "text-rose"
                      : "text-amber",
              )}
            >
              {contributionMarginPct}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {sellingPrice !== null && sellingPrice > 0
                ? "Share of unit selling price left for fixed costs & profit"
                : "Requires unit selling price > 0"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-[11px] text-muted">
            Pre-launch unit estimates only — validate real supplier quotes and actual ad CAC before committing capital.
          </p>
          <div className="flex items-center gap-2">
            {isDirty && canWrite && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={<RotateCcw className="size-3.5" />}
                onClick={handleReset}
                disabled={saving}
              >
                Reset
              </Button>
            )}
            <Button
              type="submit"
              size="sm"
              loading={saving}
              disabled={!canWrite || !isDirty}
              icon={<Save className="size-3.5" />}
            >
              Save unit economics
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}

export default function ExperimentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { supabase, tenant, role, can } = useWorkspace();
  const toast = useToast();
  const origin = useOrigin();

  const [statusBusy, setStatusBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  // UTM builder state
  const [utmSource, setUtmSource] = useState("");
  const [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [utmContent, setUtmContent] = useState("");
  const [copied, setCopied] = useState(false);

  // Paid campaign approval state
  const [approveChecked, setApproveChecked] = useState(false);
  const [approving, setApproving] = useState(false);

  const canApproveCampaign = can.approve || role === "business_owner";

  const { data, error, loading, reload } = useAsync(async () => {
    const [expRes, eventsRes, leadsRes, dirRes] = await Promise.all([
      supabase
        .from("validation_experiments")
        .select("*")
        .eq("id", id)
        .eq("tenant_id", tenant.id)
        .maybeSingle(),
      supabase
        .from("experiment_events")
        .select("*")
        .eq("experiment_id", id)
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("leads")
        .select("id, full_name, email, phone, status, score, utm_source, utm_campaign, created_at")
        .eq("experiment_id", id)
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false }),
      supabase.rpc("tenant_directory", { p_tenant: tenant.id }),
    ]);

    const experiment = must<ValidationExperiment | null>(expRes);
    const events = must<ExperimentEvent[]>(eventsRes) ?? [];
    const leads = must<ExperimentLead[]>(leadsRes) ?? [];
    const members = (dirRes.data as DirectoryMember[] | null) ?? [];

    return { experiment, events, leads, members };
  }, [id, tenant.id]);

  const exp = data?.experiment ?? null;
  const events = useMemo(() => data?.events ?? [], [data]);
  const leads = useMemo(() => data?.leads ?? [], [data]);
  const memberById = useMemo(() => {
    const map = new Map<string, DirectoryMember>();
    for (const m of data?.members ?? []) map.set(m.user_id, m);
    return map;
  }, [data]);

  const funnel = useMemo(() => {
    const viewSessions = new Set<string>();
    let ctaClicks = 0;
    let enquiries = 0;
    let waitlist = 0;
    let bookings = 0;
    let orders = 0;

    events.forEach((ev, idx) => {
      switch (ev.event_type) {
        case "view":
          viewSessions.add(ev.session_id || `row-${idx}`);
          break;
        case "cta_click":
          ctaClicks += 1;
          break;
        case "enquiry":
          enquiries += 1;
          break;
        case "waitlist":
          waitlist += 1;
          break;
        case "booking":
          bookings += 1;
          break;
        case "order":
          orders += 1;
          break;
      }
    });

    const views = viewSessions.size;
    const conversions = enquiries + waitlist + bookings + orders;
    return { views, ctaClicks, enquiries, waitlist, bookings, orders, conversions };
  }, [events]);

  const dateRangeLabel = useMemo(() => {
    if (exp?.starts_on || exp?.ends_on) {
      return `${exp.starts_on ? formatDate(exp.starts_on) : "Start"} – ${exp.ends_on ? formatDate(exp.ends_on) : "Ongoing"}`;
    }
    if (events.length > 0) {
      const first = events[0].created_at;
      const last = events[events.length - 1].created_at;
      return `${formatDate(first)} – ${formatDate(last)}`;
    }
    return "No events recorded yet";
  }, [exp, events]);

  const dailyChartData = useMemo(() => {
    const byDate = new Map<string, { date: string; viewSessions: Set<string>; cta_clicks: number; conversions: number }>();
    events.forEach((ev, idx) => {
      const day = ev.created_at.slice(0, 10);
      let row = byDate.get(day);
      if (!row) {
        row = { date: day, viewSessions: new Set<string>(), cta_clicks: 0, conversions: 0 };
        byDate.set(day, row);
      }
      if (ev.event_type === "view") row.viewSessions.add(ev.session_id || `row-${idx}`);
      else if (ev.event_type === "cta_click") row.cta_clicks += 1;
      else if (CONVERSION_TYPES.has(ev.event_type)) row.conversions += 1;
    });

    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        date: formatDate(r.date, { day: "2-digit", month: "short" }),
        views: r.viewSessions.size,
        cta_clicks: r.cta_clicks,
        conversions: r.conversions,
      }));
  }, [events]);

  const utmBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        source: string;
        medium: string;
        campaign: string;
        viewSessions: Set<string>;
        ctaClicks: number;
        conversions: number;
      }
    >();

    events.forEach((ev, idx) => {
      const src = ev.utm_source?.trim() || "(direct)";
      const med = ev.utm_medium?.trim() || "—";
      const camp = ev.utm_campaign?.trim() || "—";
      const key = `${src}::${med}::${camp}`;
      let row = map.get(key);
      if (!row) {
        row = { source: src, medium: med, campaign: camp, viewSessions: new Set<string>(), ctaClicks: 0, conversions: 0 };
        map.set(key, row);
      }
      if (ev.event_type === "view") row.viewSessions.add(ev.session_id || `row-${idx}`);
      else if (ev.event_type === "cta_click") row.ctaClicks += 1;
      else if (CONVERSION_TYPES.has(ev.event_type)) row.conversions += 1;
    });

    return Array.from(map.values())
      .map((r) => ({
        source: r.source,
        medium: r.medium,
        campaign: r.campaign,
        views: r.viewSessions.size,
        ctaClicks: r.ctaClicks,
        conversions: r.conversions,
      }))
      .sort((a, b) => b.views - a.views || b.conversions - a.conversions);
  }, [events]);

  const publicSlug = exp?.public_slug ?? null;

  const builtPublicUrl = useMemo(() => {
    if (!publicSlug) return "";
    const qs = new URLSearchParams();
    if (utmSource.trim()) qs.set("utm_source", utmSource.trim());
    if (utmMedium.trim()) qs.set("utm_medium", utmMedium.trim());
    if (utmCampaign.trim()) qs.set("utm_campaign", utmCampaign.trim());
    if (utmContent.trim()) qs.set("utm_content", utmContent.trim());
    const query = qs.toString();
    const path = `/e/${publicSlug}${query ? `?${query}` : ""}`;
    return origin ? `${origin}${path}` : path;
  }, [publicSlug, utmSource, utmMedium, utmCampaign, utmContent, origin]);

  const handleTransition = async (next: ExperimentStatus) => {
    if (!exp || !can.write) return;
    setStatusBusy(true);
    try {
      const { error: updErr } = await supabase
        .from("validation_experiments")
        .update({ status: next })
        .eq("id", exp.id)
        .eq("tenant_id", tenant.id);
      if (updErr) throw new Error(updErr.message);
      toast("success", `Experiment status updated to ${next}.`);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setStatusBusy(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!builtPublicUrl) return;
    try {
      const full = builtPublicUrl.startsWith("http") ? builtPublicUrl : `${window.location.origin}${builtPublicUrl}`;
      await navigator.clipboard.writeText(full);
      setCopied(true);
      toast("success", "Shareable experiment URL copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("error", "Could not copy to clipboard.");
    }
  };

  const handleApproveCampaign = async () => {
    if (!exp || !canApproveCampaign || !approveChecked) return;
    setApproving(true);
    try {
      const { error: updErr } = await supabase
        .from("validation_experiments")
        .update({ campaign_approved_at: new Date().toISOString() })
        .eq("id", exp.id)
        .eq("tenant_id", tenant.id);
      if (updErr) throw new Error(updErr.message);
      toast("success", "Paid campaign spend authorized and recorded.");
      setApproveChecked(false);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setApproving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Link href="/app/validate" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
          <ArrowLeft className="size-3.5" /> Back to Validation Lab
        </Link>
        <LoadingBlock rows={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/app/validate" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
          <ArrowLeft className="size-3.5" /> Back to Validation Lab
        </Link>
        <ErrorState message={error} onRetry={() => reload()} />
      </div>
    );
  }

  if (!exp) {
    return (
      <div className="space-y-4">
        <Link href="/app/validate" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
          <ArrowLeft className="size-3.5" /> Back to Validation Lab
        </Link>
        <EmptyState
          icon={<FlaskConical className="size-5" />}
          title="Experiment not found"
          description="This validation experiment does not exist in your active workspace or you do not have access to it."
          action={
            <Link href="/app/validate">
              <Button variant="secondary">Return to Validation Lab</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const currency = exp.currency || tenant.default_currency;
  const approver = exp.campaign_approved_by ? memberById.get(exp.campaign_approved_by) : null;
  const metricConversions =
    exp.success_metric === "enquiry_rate"
      ? funnel.enquiries
      : exp.success_metric === "waitlist_rate"
        ? funnel.waitlist
        : exp.success_metric === "booking_rate"
          ? funnel.bookings
          : exp.success_metric === "order_rate"
            ? funnel.orders
            : funnel.conversions;

  const aiCoachPrompt = [
    `Review my validation experiment "${exp.name}" (status: ${exp.status}).`,
    `Hypothesis: ${exp.hypothesis}.`,
    `Target segment: ${exp.target_segment || "unspecified"}, Geography: ${exp.geography || "unspecified"}, Offer: ${exp.offer || "unspecified"}${exp.price !== null ? ` at ${formatMoney(exp.price, currency)}` : ""}.`,
    `Observed metrics so far: ${funnel.views} unique views (min sample ${exp.min_sample}), ${funnel.ctaClicks} CTA clicks, ${funnel.conversions} total conversions (${pct(funnel.conversions, funnel.views)}), target threshold ${toNum(exp.success_threshold)}% on ${exp.success_metric.replace("_", " ")}.`,
    "Coach me on hypothesis sharpness, landing copy/CTA improvements, and next validation steps.",
  ]
    .join(" ")
    .slice(0, 1400);

  return (
    <div className="space-y-6">
      <Link href="/app/validate" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
        <ArrowLeft className="size-3.5" /> Back to Validation Lab
      </Link>

      <PageHeader
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>Validation Experiment</span>
            <Badge tone={STATUS_TONE[exp.status]}>{exp.status}</Badge>
            {exp.decision && <Badge tone={DECISION_TONE[exp.decision]}>Decision: {exp.decision}</Badge>}
          </span>
        }
        title={exp.name}
        description={exp.hypothesis}
        actions={
          <>
            <InlineTrendsCheck defaultQuery={exp.name} buttonLabel="Check Google Trends" />
            <InlineAiAssist
              workflow="validation_hypothesis"
              buttonLabel="AI Validation Coach"
              title="Gemini Validation Coach"
              defaultPrompt={aiCoachPrompt}
            />
            <Button
              variant="secondary"
              size="sm"
              icon={<Edit3 className="size-3.5" />}
              onClick={() => setEditOpen(true)}
              disabled={!can.write}
            >
              Edit landing copy
            </Button>

            {exp.status === "draft" && (
              <Button
                size="sm"
                icon={<Play className="size-3.5" />}
                onClick={() => handleTransition("running")}
                loading={statusBusy}
                disabled={!can.write}
              >
                Launch experiment
              </Button>
            )}
            {exp.status === "running" && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Pause className="size-3.5" />}
                  onClick={() => handleTransition("paused")}
                  loading={statusBusy}
                  disabled={!can.write}
                >
                  Pause
                </Button>
                <Button
                  size="sm"
                  icon={<StopCircle className="size-3.5" />}
                  onClick={() => handleTransition("completed")}
                  loading={statusBusy}
                  disabled={!can.write}
                >
                  Mark completed
                </Button>
              </>
            )}
            {exp.status === "paused" && (
              <>
                <Button
                  size="sm"
                  icon={<Play className="size-3.5" />}
                  onClick={() => handleTransition("running")}
                  loading={statusBusy}
                  disabled={!can.write}
                >
                  Resume
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<StopCircle className="size-3.5" />}
                  onClick={() => handleTransition("completed")}
                  loading={statusBusy}
                  disabled={!can.write}
                >
                  Mark completed
                </Button>
              </>
            )}
            {exp.status === "completed" && (
              <Button
                variant="outline"
                size="sm"
                icon={<Play className="size-3.5" />}
                onClick={() => handleTransition("running")}
                loading={statusBusy}
                disabled={!can.write}
              >
                Re-open test
              </Button>
            )}
          </>
        }
      />

      {/* Experiment context strip */}
      <Card className="p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-2.5">
            <Users className="mt-0.5 size-4 shrink-0 text-violet" />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Target segment</p>
              <p className="mt-0.5 text-sm text-fg">{exp.target_segment || "Not specified"}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 size-4 shrink-0 text-blue" />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Geography</p>
              <p className="mt-0.5 text-sm text-fg">{exp.geography || "Not specified"}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <ShoppingBag className="mt-0.5 size-4 shrink-0 text-teal" />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Offer & price</p>
              <p className="mt-0.5 text-sm text-fg">
                {exp.offer || "—"}
                {exp.price !== null ? ` · ${formatMoney(exp.price, currency)}` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Target className="mt-0.5 size-4 shrink-0 text-amber" />
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Success target</p>
              <p className="mt-0.5 text-sm text-fg">
                ≥ {toNum(exp.success_threshold)}% ({exp.success_metric.replace("_", " ")}) · {formatNumber(exp.min_sample)} min views
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Unit Economics Card */}
      <UnitEconomicsCard
        key={`${exp.id}-${exp.updated_at}`}
        exp={exp}
        currency={currency}
        canWrite={can.write}
        onSaved={() => reload(true)}
      />

      {/* Public URL & UTM Link Builder */}
      <Card>
        <CardHeader
          icon={<Link2 className="size-4" />}
          title="Public Test Page & UTM Link Builder"
          subtitle="Share tracked links across WhatsApp, social, ads, or local communities to measure real channel demand."
          action={
            exp.public_slug && (
              <a
                href={`/e/${exp.public_slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg-soft px-3 py-1.5 text-xs font-medium text-fg hover:border-line-strong hover:bg-surface-2"
              >
                Open public page <ExternalLink className="size-3.5" />
              </a>
            )
          }
        />

        {exp.status !== "running" && (
          <div className="mb-4">
            <Notice tone="amber" title="Public page is currently inactive">
              This experiment is in <strong>{exp.status}</strong> status. Visitors opening{" "}
              <code>/e/{exp.public_slug}</code> will see an &ldquo;Experiment unavailable&rdquo; notice until you switch
              the status to <strong>running</strong>.
            </Notice>
          </div>
        )}

        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              readOnly
              value={builtPublicUrl}
              aria-label="Shareable public URL"
              className="font-mono text-xs"
            />
            <Button
              variant="secondary"
              icon={copied ? <Check className="size-4 text-green" /> : <Copy className="size-4" />}
              onClick={handleCopyUrl}
              disabled={!builtPublicUrl}
            >
              {copied ? "Copied" : "Copy URL"}
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="utm_source">
              <Input
                placeholder="e.g. instagram, whatsapp"
                value={utmSource}
                onChange={(e) => setUtmSource(e.target.value)}
              />
            </Field>
            <Field label="utm_medium">
              <Input
                placeholder="e.g. reel, paid_ad, referral"
                value={utmMedium}
                onChange={(e) => setUtmMedium(e.target.value)}
              />
            </Field>
            <Field label="utm_campaign">
              <Input
                placeholder="e.g. launch_week_1"
                value={utmCampaign}
                onChange={(e) => setUtmCampaign(e.target.value)}
              />
            </Field>
            <Field label="utm_content">
              <Input
                placeholder="e.g. variant_a"
                value={utmContent}
                onChange={(e) => setUtmContent(e.target.value)}
              />
            </Field>
          </div>
        </div>
      </Card>

      {/* Funnel Metrics */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-fg">Observed Funnel Metrics</h2>
            <p className="text-xs text-muted">
              Every figure below is aggregated directly from recorded events on this experiment&apos;s public landing page.
            </p>
          </div>
          <Badge tone="teal">Observed · Thryeve landing page events</Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FunnelMetricCard
            label="Unique Views"
            value={formatNumber(funnel.views)}
            ratio={`${formatNumber(funnel.views)} / ${formatNumber(exp.min_sample)} min sample`}
            definition="Distinct browser sessions that loaded the public experiment page."
            dateRange={dateRangeLabel}
            tone="violet"
          />
          <FunnelMetricCard
            label="CTA Clicks"
            value={formatNumber(funnel.ctaClicks)}
            ratio={`${pct(funnel.ctaClicks, funnel.views)} (${funnel.ctaClicks} / ${funnel.views} views)`}
            definition="Clicks on the primary call-to-action button scrolling to the form."
            dateRange={dateRangeLabel}
            tone="blue"
          />
          <FunnelMetricCard
            label="Overall Conversion"
            value={pct(funnel.conversions, funnel.views)}
            ratio={`${funnel.conversions} conversions / ${funnel.views} views`}
            definition="Combined enquiries, waitlist signups, bookings, and orders divided by unique views."
            dateRange={dateRangeLabel}
            tone="green"
          />
          <FunnelMetricCard
            label="Enquiries"
            value={formatNumber(funnel.enquiries)}
            ratio={`${pct(funnel.enquiries, funnel.views)} (${funnel.enquiries} / ${funnel.views} views)`}
            definition="Completed form submissions marked as direct customer enquiries."
            dateRange={dateRangeLabel}
            tone="teal"
          />
          <FunnelMetricCard
            label="Waitlist Signups"
            value={formatNumber(funnel.waitlist)}
            ratio={`${pct(funnel.waitlist, funnel.views)} (${funnel.waitlist} / ${funnel.views} views)`}
            definition="Completed form submissions requesting early access via the waitlist."
            dateRange={dateRangeLabel}
            tone="violet"
          />
          <FunnelMetricCard
            label="Bookings"
            value={formatNumber(funnel.bookings)}
            ratio={`${pct(funnel.bookings, funnel.views)} (${funnel.bookings} / ${funnel.views} views)`}
            definition="Completed form submissions requesting a slot, demo, or consultation booking."
            dateRange={dateRangeLabel}
            tone="blue"
          />
          <FunnelMetricCard
            label="Orders / Pre-orders"
            value={formatNumber(funnel.orders)}
            ratio={`${pct(funnel.orders, funnel.views)} (${funnel.orders} / ${funnel.views} views)`}
            definition="Recorded order or pre-order intent events attributed to this experiment."
            dateRange={dateRangeLabel}
            tone="amber"
          />
        </div>
      </section>

      {/* Daily Events Chart + UTM Breakdown */}
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            icon={<BarChart3 className="size-4" />}
            title="Daily Observed Events"
            subtitle="Unique views, CTA clicks, and total conversions grouped by day"
            action={<EvidenceBadge value="observed" />}
          />
          {dailyChartData.length === 0 ? (
            <EmptyState
              icon={<Eye className="size-5" />}
              title="No landing page traffic yet"
              description="Once your experiment is running and visitors open the public link, daily views, CTA clicks, and conversions will plot here."
            />
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--line-strong)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "var(--fg)",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="views" name="Unique views" fill="var(--violet)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="cta_clicks" name="CTA clicks" fill="var(--blue)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="conversions" name="Conversions" fill="var(--teal)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            icon={<MousePointerClick className="size-4" />}
            title="UTM Source Breakdown"
            subtitle="Observed funnel performance by traffic attribution"
          />
          {utmBreakdown.length === 0 ? (
            <EmptyState
              title="No attributed traffic yet"
              description="Use the UTM Link Builder above to tag channels like WhatsApp, Instagram, or referrals."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Source</Th>
                  <Th>Medium / Campaign</Th>
                  <Th className="text-right">Views</Th>
                  <Th className="text-right">Conv.</Th>
                  <Th className="text-right">Rate</Th>
                </tr>
              </thead>
              <tbody>
                {utmBreakdown.map((row) => (
                  <tr key={`${row.source}-${row.medium}-${row.campaign}`}>
                    <Td className="font-medium text-fg">{row.source}</Td>
                    <Td className="text-xs text-muted">
                      {row.medium}
                      {row.campaign !== "—" ? ` · ${row.campaign}` : ""}
                    </Td>
                    <Td className="text-right">{formatNumber(row.views)}</Td>
                    <Td className="text-right">{formatNumber(row.conversions)}</Td>
                    <Td className="text-right">
                      <span className="font-medium text-teal">{pct(row.conversions, row.views)}</span>
                      <span className="block text-[10px] text-muted">
                        {row.conversions}/{row.views}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      {/* Paid Campaign Approval + Evidence-based Decision */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            icon={<ShieldCheck className="size-4" />}
            title="Paid Campaign Spend Approval"
            subtitle="Mandatory sign-off gate before spending paid advertising budget"
            action={
              exp.campaign_approved_at ? (
                <Badge tone="green">
                  <CheckCircle2 className="size-3" /> Approved
                </Badge>
              ) : (
                <Badge tone="amber">Pending approval</Badge>
              )
            }
          />

          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-bg-soft p-4">
              <p className="text-xs text-muted">Planned paid ad budget</p>
              <p className="mt-1 font-display text-2xl font-semibold text-fg">
                {exp.budget !== null ? formatMoney(exp.budget, currency) : "No paid budget set"}
              </p>
              {exp.budget === null && (
                <p className="mt-1 text-xs text-muted">
                  Edit the experiment to specify a planned paid budget before requesting approval.
                </p>
              )}
            </div>

            {exp.campaign_approved_at ? (
              <div className="rounded-xl border border-green/30 bg-green/10 p-4 text-xs">
                <p className="font-semibold text-fg">Paid ad spend authorized</p>
                <p className="mt-1 text-muted">
                  Approved on{" "}
                  <strong className="text-fg">
                    {formatDate(exp.campaign_approved_at, {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </strong>
                  {approver ? ` by ${approver.full_name || approver.email}` : ""}.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-bg-soft p-3.5 text-sm",
                    !canApproveCampaign && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={approveChecked}
                    disabled={!canApproveCampaign || approving}
                    onChange={(e) => setApproveChecked(e.target.checked)}
                    className="mt-1 size-4 accent-violet"
                  />
                  <span className="text-xs leading-relaxed text-fg">
                    I authorize paid ad spend for this campaign up to the planned budget
                    {exp.budget !== null ? ` (${formatMoney(exp.budget, currency)})` : ""}.
                  </span>
                </label>

                {!canApproveCampaign && (
                  <Notice tone="amber" title="Approval role required">
                    Only Workspace Owners, Admins, Marketing Managers, or Business Owners can approve paid campaign spend
                    (enforced server-side by workspace rules).
                  </Notice>
                )}

                <div className="flex justify-end">
                  <Button
                    onClick={handleApproveCampaign}
                    loading={approving}
                    disabled={!canApproveCampaign || !approveChecked}
                    icon={<ShieldCheck className="size-4" />}
                  >
                    Approve paid spend
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>

        <DecisionPanel
          key={`${exp.id}-${exp.decision ?? "none"}-${exp.decided_at ?? ""}`}
          exp={exp}
          views={funnel.views}
          conversions={funnel.conversions}
          metricConversions={metricConversions}
          canWrite={can.write}
          onSaved={() => reload(true)}
        />
      </div>

      {/* Captured Leads */}
      <Card>
        <CardHeader
          icon={<Users className="size-4" />}
          title={`Captured Leads (${formatNumber(leads.length)})`}
          subtitle="Real enquiries, waitlist signups, and booking requests submitted on this experiment"
          action={
            <Link href="/app/leads" className="text-xs font-medium text-violet hover:underline">
              Open Lead Intelligence →
            </Link>
          }
        />

        {leads.length === 0 ? (
          <EmptyState
            title="No leads captured for this experiment yet"
            description="When visitors submit the form on your public test page, they appear here automatically with explainable lead scores."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Lead</Th>
                <Th>Contact</Th>
                <Th>Score</Th>
                <Th>Status</Th>
                <Th>UTM</Th>
                <Th>Captured</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-surface-2/50">
                  <Td className="font-medium text-fg">{lead.full_name}</Td>
                  <Td className="text-xs text-muted">
                    {lead.email && <span className="block">{lead.email}</span>}
                    {lead.phone && <span className="block">{lead.phone}</span>}
                  </Td>
                  <Td>
                    <Badge tone={lead.score >= 70 ? "green" : lead.score >= 45 ? "teal" : "neutral"}>
                      {lead.score} / 100
                    </Badge>
                  </Td>
                  <Td>
                    <Badge tone={LEAD_STATUS_TONE[lead.status]}>{lead.status}</Badge>
                  </Td>
                  <Td className="text-xs text-muted">
                    {lead.utm_source || "direct"}
                    {lead.utm_campaign ? ` · ${lead.utm_campaign}` : ""}
                  </Td>
                  <Td className="text-xs text-muted">{timeAgo(lead.created_at)}</Td>
                  <Td className="text-right">
                    <Link
                      href={`/app/leads?lead=${lead.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-violet hover:underline"
                    >
                      Inspect <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <EditExperimentModal
        key={`${exp.id}-${exp.updated_at}-${String(editOpen)}`}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        exp={exp}
        currency={currency}
        canWrite={can.write}
        onSaved={() => reload(true)}
      />
    </div>
  );
}
