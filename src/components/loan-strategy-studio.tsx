"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Calculator,
  CheckCircle2,
  Coins,
  Info,
  Layers,
  Play,
  Plus,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  Modal,
  Notice,
  Select,
  Textarea,
  type Tone,
} from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { useToast } from "@/components/hooks";
import type { LumpSumFrequency } from "@/lib/finance";
import { computeStrategyProjection, type LoanStrategyAiReport } from "@/lib/loan-strategy-engine";
import { cn, errorMessage, formatDate, formatMoney, toNum } from "@/lib/utils";

export type RepaymentStrategyRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  loan_id: string;
  name: string;
  strategy_type: "monthly_surplus" | "quarterly_lump_sum" | "annual_bonus" | "avalanche" | "snowball" | "hybrid";
  monthly_extra: string | number;
  lump_sum_amount: string | number;
  lump_sum_month: number;
  lump_sum_frequency: LumpSumFrequency;
  profit_allocation_pct: string | number;
  working_capital_reserve: string | number;
  funding_sources: string[];
  est_months_saved: number;
  est_interest_saved: string | number;
  est_net_savings: string | number;
  projected_payoff_date: string | null;
  ai_analysis: LoanStrategyAiReport | null;
  generated_by_ai: boolean;
  is_active: boolean;
  notes: string | null;
  created_at: string;
};

const STRATEGY_TYPE_LABELS: Record<RepaymentStrategyRow["strategy_type"], string> = {
  monthly_surplus: "Monthly Profit Surplus",
  quarterly_lump_sum: "Quarterly Lump-Sum",
  annual_bonus: "Annual / Seasonal Bonus",
  avalanche: "Avalanche (Highest Rate First)",
  snowball: "Snowball (Smallest Balance First)",
  hybrid: "Hybrid (Monthly + Lump-Sum)",
};

const FUNDING_SOURCE_PRESETS = [
  "Higher monthly profit surplus",
  "Seasonal / festive peak revenue",
  "Supplier & procurement cost savings",
  "Better inventory turnover",
  "GST / tax refunds & incentives",
  "Additional short-term revenue streams",
];

const VERDICT_META: Record<LoanStrategyAiReport["verdict"], { label: string; tone: Tone; box: string }> = {
  safe_to_accelerate: { label: "SAFE TO ACCELERATE", tone: "green", box: "border-green/35 bg-green/8" },
  protect_reserve_first: { label: "PROTECT WORKING CAPITAL FIRST", tone: "amber", box: "border-amber/35 bg-amber/8" },
  optimize_cashflow_first: { label: "OPTIMIZE CASH FLOW FIRST", tone: "rose", box: "border-rose/35 bg-rose/8" },
};

const SAFETY_TONE: Record<LoanStrategyAiReport["working_capital_safety_status"], Tone> = {
  safe: "green",
  caution: "amber",
  insufficient_reserve: "rose",
};

export function LoanStrategyStudio({
  loan,
  outstanding,
  effectiveEmi,
  simStart,
  recordedNetCash,
  strategies,
  initialOpenCreate = false,
  onStrategiesChanged,
  onApplyToSimulator,
}: {
  loan: {
    id: string;
    business_id: string | null;
    lender_name: string;
    principal: string | number;
    annual_rate: string | number;
    tenure_months: number;
    prepayment_penalty_pct: string | number;
    working_capital_reserve: string | number;
    profit_allocation_pct?: string | number;
    currency: string;
  };
  outstanding: number;
  effectiveEmi: number;
  simStart: string;
  recordedNetCash: number | null;
  strategies: RepaymentStrategyRow[];
  initialOpenCreate?: boolean;
  onStrategiesChanged: () => Promise<void>;
  onApplyToSimulator: (cfg: {
    monthlyExtra: number;
    lumpSum: number;
    lumpMonth: number;
    lumpFrequency: LumpSumFrequency;
  }) => void;
}) {
  const { supabase, tenant, businessId, profile, can } = useWorkspace();
  const toast = useToast();

  // Manual Create Modal
  const [createOpen, setCreateOpen] = useState(initialOpenCreate);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    strategy_type: "hybrid" as RepaymentStrategyRow["strategy_type"],
    monthly_extra: "5000",
    lump_sum_amount: "0",
    lump_sum_month: "3",
    lump_sum_frequency: "quarterly" as LumpSumFrequency,
    profit_allocation_pct: String(toNum(loan.profit_allocation_pct) || 15),
    working_capital_reserve: String(toNum(loan.working_capital_reserve) || 0),
    funding_sources: ["Higher monthly profit surplus", "Seasonal / festive peak revenue"] as string[],
    is_active: true,
    notes: "",
  });

  // Live Gemini AI Strategy Modal / Panel
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLocale, setAiLocale] = useState<"en" | "hi">(profile.locale ?? "en");
  const [aiApproach, setAiApproach] = useState<
    "auto" | "monthly_surplus" | "quarterly_lump_sum" | "annual_bonus" | "avalanche" | "snowball" | "hybrid"
  >("auto");
  const [aiMonthlySurplus, setAiMonthlySurplus] = useState("");
  const [aiSeasonalSurplus, setAiSeasonalSurplus] = useState("");
  const [aiGoal, setAiGoal] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<LoanStrategyAiReport | null>(null);
  const [savingAi, setSavingAi] = useState(false);
  const [seedingTasks, setSeedingTasks] = useState(false);

  // Inspect saved AI report modal
  const [viewingReport, setViewingReport] = useState<{ title: string; report: LoanStrategyAiReport } | null>(null);

  const manualPreview = useMemo(() => {
    return computeStrategyProjection({
      outstanding: outstanding > 0 ? outstanding : toNum(loan.principal),
      annualRatePct: toNum(loan.annual_rate),
      tenureMonths: loan.tenure_months,
      startDate: simStart,
      emi: effectiveEmi,
      prepaymentPenaltyPct: toNum(loan.prepayment_penalty_pct),
      monthlyExtra: Math.max(0, toNum(form.monthly_extra)),
      lumpSumAmount: Math.max(0, toNum(form.lump_sum_amount)),
      lumpSumMonth: Math.max(1, Math.round(toNum(form.lump_sum_month) || 3)),
      lumpSumFrequency: form.lump_sum_frequency,
    });
  }, [loan, outstanding, effectiveEmi, simStart, form.monthly_extra, form.lump_sum_amount, form.lump_sum_month, form.lump_sum_frequency]);

  const manualReserveWarning = useMemo(() => {
    const reserve = toNum(form.working_capital_reserve);
    const lump = toNum(form.lump_sum_amount);
    if (lump <= 0 && toNum(form.monthly_extra) <= 0) return false;
    return (recordedNetCash !== null && recordedNetCash - lump < reserve) || (reserve > 0 && lump >= reserve);
  }, [form.working_capital_reserve, form.lump_sum_amount, form.monthly_extra, recordedNetCash]);

  function toggleFundingSource(src: string) {
    setForm((f) => ({
      ...f,
      funding_sources: f.funding_sources.includes(src)
        ? f.funding_sources.filter((x) => x !== src)
        : [...f.funding_sources, src],
    }));
  }

  async function handleSaveManual(e: FormEvent) {
    e.preventDefault();
    if (!can.finance) return toast("error", "Finance role is required to create loan repayment strategies.");
    if (form.name.trim().length < 2) return toast("error", "Enter a strategy name (at least 2 characters).");

    setSaving(true);
    try {
      const monthlyExtra = Math.max(0, toNum(form.monthly_extra));
      const lumpSum = Math.max(0, toNum(form.lump_sum_amount));
      const lumpMonth = Math.max(1, Math.round(toNum(form.lump_sum_month) || 3));

      const { error } = await supabase.from("repayment_strategies").insert({
        tenant_id: tenant.id,
        business_id: loan.business_id ?? businessId,
        loan_id: loan.id,
        name: form.name.trim(),
        strategy_type: form.strategy_type,
        monthly_extra: monthlyExtra,
        lump_sum_amount: lumpSum,
        lump_sum_month: lumpMonth,
        lump_sum_frequency: form.lump_sum_frequency,
        profit_allocation_pct: Math.max(0, Math.min(100, toNum(form.profit_allocation_pct))),
        working_capital_reserve: Math.max(0, toNum(form.working_capital_reserve)),
        funding_sources: form.funding_sources,
        est_months_saved: manualPreview.monthsSaved,
        est_interest_saved: manualPreview.interestSaved,
        est_net_savings: manualPreview.netSavings,
        projected_payoff_date: manualPreview.payoffDate,
        generated_by_ai: false,
        is_active: form.is_active,
        notes: form.notes.trim() || null,
      });
      if (error) throw error;

      onApplyToSimulator({
        monthlyExtra,
        lumpSum,
        lumpMonth,
        lumpFrequency: form.lump_sum_frequency,
      });

      setCreateOpen(false);
      setForm((f) => ({ ...f, name: "", notes: "" }));
      toast("success", "Loan payment strategy created & applied to simulator!");
      await onStrategiesChanged();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleRunAiStrategy(e: FormEvent) {
    e.preventDefault();
    setAiError(null);
    setAiLoading(true);
    try {
      const optNum = (v: string) => {
        const t = v.trim();
        if (!t) return null;
        const n = Number(t);
        return Number.isFinite(n) && n >= 0 ? n : null;
      };
      const res = await fetch("/api/repay/strategy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          loanId: loan.id,
          locale: aiLocale,
          goal: aiGoal.trim(),
          preferredApproach: aiApproach,
          estimatedMonthlySurplus: optNum(aiMonthlySurplus),
          seasonalSurplus: optNum(aiSeasonalSurplus),
        }),
      });
      const json = (await res.json()) as LoanStrategyAiReport & { error?: string };
      if (!res.ok) throw new Error(json.error || `AI analysis failed (${res.status})`);
      setAiReport(json);
      toast("success", `AI Loan Repayment Strategy generated via ${json.model_name}`);
    } catch (err) {
      setAiError(errorMessage(err));
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSaveAiStrategy(activate: boolean) {
    if (!aiReport || !can.finance) return;
    setSavingAi(true);
    try {
      const { error } = await supabase.from("repayment_strategies").insert({
        tenant_id: tenant.id,
        business_id: loan.business_id ?? businessId,
        loan_id: loan.id,
        name: aiReport.strategy_name.slice(0, 140),
        strategy_type: aiReport.strategy_type,
        monthly_extra: aiReport.recommended_monthly_extra,
        lump_sum_amount: aiReport.recommended_lump_sum,
        lump_sum_month: aiReport.recommended_lump_sum_month,
        lump_sum_frequency: aiReport.recommended_lump_sum_frequency,
        profit_allocation_pct: aiReport.recommended_profit_allocation_pct,
        working_capital_reserve: toNum(loan.working_capital_reserve),
        funding_sources: aiReport.sources_of_extra_funds.map((s) => s.source).slice(0, 6),
        est_months_saved: aiReport.projected.monthsSaved,
        est_interest_saved: aiReport.projected.interestSaved,
        est_net_savings: aiReport.projected.netSavings,
        projected_payoff_date: aiReport.projected.payoffDate,
        ai_analysis: aiReport,
        generated_by_ai: true,
        is_active: activate,
        notes: aiReport.executive_summary,
      });
      if (error) throw error;

      onApplyToSimulator({
        monthlyExtra: aiReport.recommended_monthly_extra,
        lumpSum: aiReport.recommended_lump_sum,
        lumpMonth: aiReport.recommended_lump_sum_month,
        lumpFrequency: aiReport.recommended_lump_sum_frequency,
      });

      toast("success", activate ? "AI strategy saved, activated & applied!" : "AI strategy saved to your strategies!");
      setAiOpen(false);
      await onStrategiesChanged();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSavingAi(false);
    }
  }

  async function handleAddMilestonesToRoadmap(report: LoanStrategyAiReport) {
    if (!can.write || !report.action_plan.length) return;
    setSeedingTasks(true);
    try {
      const rows = report.action_plan.slice(0, 6).map((step, i) => ({
        tenant_id: tenant.id,
        business_id: loan.business_id ?? businessId,
        title: `[Loan Strategy] ${step.milestone}`.slice(0, 140),
        description: `${step.timeline} — ${step.detail}`,
        journey_stage: "repay",
        horizon: i < 2 ? 30 : i < 4 ? 60 : 90,
        status: "todo",
      }));
      const { error } = await supabase.from("roadmap_tasks").insert(rows);
      if (error) throw error;
      toast("success", `Added ${rows.length} loan repayment milestones to Prepare & Launch roadmap!`);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSeedingTasks(false);
    }
  }

  async function activateStrategy(s: RepaymentStrategyRow) {
    if (!can.finance) return;
    try {
      const { error } = await supabase.from("repayment_strategies").update({ is_active: true }).eq("id", s.id);
      if (error) throw error;
      onApplyToSimulator({
        monthlyExtra: toNum(s.monthly_extra),
        lumpSum: toNum(s.lump_sum_amount),
        lumpMonth: s.lump_sum_month,
        lumpFrequency: s.lump_sum_frequency,
      });
      toast("success", `"${s.name}" is now your active repayment strategy!`);
      await onStrategiesChanged();
    } catch (err) {
      toast("error", errorMessage(err));
    }
  }

  async function deleteStrategy(s: RepaymentStrategyRow) {
    if (!can.finance) return;
    if (!window.confirm(`Delete repayment strategy "${s.name}"?`)) return;
    const { error } = await supabase.from("repayment_strategies").delete().eq("id", s.id);
    if (error) toast("error", error.message);
    else {
      toast("success", "Strategy deleted.");
      await onStrategiesChanged();
    }
  }

  return (
    <Card className="border-violet/25">
      <CardHeader
        title="Post-Loan Payment Strategy & Live Gemini AI Optimizer"
        subtitle={`Create custom repayment plans or run live AI analysis on ${loan.lender_name} using your real balance, payments & cash-flow surplus`}
        icon={<Target className="size-4" />}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => setAiOpen(true)}
              icon={<Sparkles className="size-4" />}
            >
              AI Loan Strategy Analysis
            </Button>
            {can.finance && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCreateOpen(true)}
                icon={<Plus className="size-4" />}
              >
                Create Loan Strategy
              </Button>
            )}
          </div>
        }
      />

      {/* Saved Repayment Strategies List */}
      {strategies.length === 0 ? (
        <EmptyState
          icon={<TrendingDown className="size-5" />}
          title="No loan payment strategy created for this loan yet"
          description="Click 'AI Loan Strategy Analysis' to let Gemini analyze your real balance, interest rate & cash flow — or create a custom monthly/quarterly prepayment plan."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={() => setAiOpen(true)} icon={<Sparkles className="size-4" />}>
                Generate Strategy with Gemini AI
              </Button>
              {can.finance && (
                <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)} icon={<Plus className="size-4" />}>
                  Create Custom Strategy
                </Button>
              )}
            </div>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {strategies.map((s) => (
            <div
              key={s.id}
              className={cn(
                "flex flex-col justify-between rounded-2xl border p-4 transition",
                s.is_active ? "border-green/45 bg-green/6 shadow-xs" : "border-line bg-bg-soft hover:border-line-strong",
              )}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {s.is_active && <Badge tone="green"><CheckCircle2 className="size-3" /> Active Plan</Badge>}
                      <Badge tone="blue">{STRATEGY_TYPE_LABELS[s.strategy_type]}</Badge>
                      {s.generated_by_ai && <Badge tone="violet"><Sparkles className="size-3" /> Gemini AI</Badge>}
                    </div>
                    <h4 className="mt-2 font-display text-base font-bold text-fg">{s.name}</h4>
                  </div>
                  {can.finance && (
                    <button
                      type="button"
                      onClick={() => deleteStrategy(s)}
                      className="rounded-lg p-1.5 text-muted hover:text-rose"
                      aria-label={`Delete ${s.name}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl border border-line bg-surface p-2.5">
                    <p className="text-[10px] uppercase text-muted">Monthly Extra</p>
                    <p className="font-display text-sm font-bold text-fg">{formatMoney(s.monthly_extra, loan.currency)}</p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-2.5">
                    <p className="text-[10px] uppercase text-muted">Lump Sum ({s.lump_sum_frequency.replace("_", " ")})</p>
                    <p className="font-display text-sm font-bold text-fg">
                      {toNum(s.lump_sum_amount) > 0 ? formatMoney(s.lump_sum_amount, loan.currency) : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-2.5">
                    <p className="text-[10px] uppercase text-muted">Tenure Cut</p>
                    <p className="font-display text-sm font-bold text-teal">{s.est_months_saved} mo faster</p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-2.5">
                    <p className="text-[10px] uppercase text-muted">Est. Net Saved</p>
                    <p className="font-display text-sm font-bold text-green">{formatMoney(s.est_net_savings, loan.currency)}</p>
                  </div>
                </div>

                {s.funding_sources?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.funding_sources.map((src, i) => (
                      <span key={i} className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] text-muted">
                        {src}
                      </span>
                    ))}
                  </div>
                )}

                {s.notes && <p className="text-xs leading-relaxed text-muted line-clamp-3">{s.notes}</p>}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[11px] text-muted">
                  Payoff: <strong className="text-fg">{s.projected_payoff_date ? formatDate(s.projected_payoff_date) : "—"}</strong>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onApplyToSimulator({
                        monthlyExtra: toNum(s.monthly_extra),
                        lumpSum: toNum(s.lump_sum_amount),
                        lumpMonth: s.lump_sum_month,
                        lumpFrequency: s.lump_sum_frequency,
                      });
                      toast("info", `Loaded "${s.name}" into the prepayment curve & schedule.`);
                    }}
                    icon={<Play className="size-3.5" />}
                  >
                    Apply Plan
                  </Button>
                  {s.ai_analysis && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setViewingReport({ title: s.name, report: s.ai_analysis! })}
                      icon={<Sparkles className="size-3.5 text-violet" />}
                    >
                      AI Report
                    </Button>
                  )}
                  {!s.is_active && can.finance && (
                    <Button size="sm" onClick={() => activateStrategy(s)} icon={<CheckCircle2 className="size-3.5" />}>
                      Activate
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* -------------------------------------------------- CREATE MANUAL STRATEGY MODAL */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={`Create Loan Payment Strategy — ${loan.lender_name}`} size="lg">
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Strategy Name *">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Q3 Festive Profit Prepayment Plan"
                required
              />
            </Field>
            <Field label="Strategy Method">
              <Select
                value={form.strategy_type}
                onChange={(e) => setForm({ ...form, strategy_type: e.target.value as RepaymentStrategyRow["strategy_type"] })}
              >
                {Object.entries(STRATEGY_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={`Monthly Extra (${loan.currency})`}>
              <Input type="number" min="0" step="500" value={form.monthly_extra} onChange={(e) => setForm({ ...form, monthly_extra: e.target.value })} />
            </Field>
            <Field label={`Lump Sum (${loan.currency})`}>
              <Input type="number" min="0" step="1000" value={form.lump_sum_amount} onChange={(e) => setForm({ ...form, lump_sum_amount: e.target.value })} />
            </Field>
            <Field label="Lump-Sum Frequency">
              <Select
                value={form.lump_sum_frequency}
                onChange={(e) => setForm({ ...form, lump_sum_frequency: e.target.value as LumpSumFrequency })}
              >
                <option value="one_time">One-Time</option>
                <option value="quarterly">Quarterly (Every 3 mo)</option>
                <option value="semi_annual">Semi-Annual (Every 6 mo)</option>
                <option value="annual">Annual (Every 12 mo)</option>
              </Select>
            </Field>
            <Field label="Starting Month #">
              <Input type="number" min="1" max={loan.tenure_months} value={form.lump_sum_month} onChange={(e) => setForm({ ...form, lump_sum_month: e.target.value })} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Profit Allocation Toward Prepayment (%)">
              <Input type="number" min="0" max="100" value={form.profit_allocation_pct} onChange={(e) => setForm({ ...form, profit_allocation_pct: e.target.value })} />
            </Field>
            <Field label={`Protected Working-Capital Reserve (${loan.currency})`}>
              <Input type="number" min="0" value={form.working_capital_reserve} onChange={(e) => setForm({ ...form, working_capital_reserve: e.target.value })} />
            </Field>
          </div>

          {/* Sources of Extra Funds (Image 9) */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted">Sources of Extra Funds (select all applicable)</p>
            <div className="flex flex-wrap gap-2">
              {FUNDING_SOURCE_PRESETS.map((src) => {
                const picked = form.funding_sources.includes(src);
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => toggleFundingSource(src)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition",
                      picked ? "border-blue bg-blue/12 text-blue" : "border-line bg-bg-soft text-muted hover:text-fg",
                    )}
                  >
                    {picked ? "✓ " : "+ "}
                    {src}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live deterministic preview */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-green/30 bg-green/8 p-4 sm:grid-cols-4 text-xs">
            <div>
              <p className="text-muted">Months Saved</p>
              <p className="font-display text-base font-bold text-teal">{manualPreview.monthsSaved} mo</p>
            </div>
            <div>
              <p className="text-muted">Gross Interest Saved</p>
              <p className="font-display text-base font-bold text-green">{formatMoney(manualPreview.interestSaved, loan.currency)}</p>
            </div>
            <div>
              <p className="text-muted">Est. Net Savings</p>
              <p className="font-display text-base font-bold text-fg">{formatMoney(manualPreview.netSavings, loan.currency)}</p>
            </div>
            <div>
              <p className="text-muted">Projected Payoff</p>
              <p className="font-display text-sm font-bold text-fg">{manualPreview.payoffDate ? formatDate(manualPreview.payoffDate) : "—"}</p>
            </div>
          </div>

          {manualReserveWarning && (
            <Notice tone="amber" title="Working-Capital Safety Warning" icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />}>
              The planned lump-sum prepayment may dip into your protected working-capital reserve ({formatMoney(form.working_capital_reserve, loan.currency)}). Consider scaling down or staggering quarterly.
            </Notice>
          )}

          <Field label="Execution Notes / Bank Lock-In Rules">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Submit part-prepayment instruction before the 5th of every quarter after verifying bank reserve…" />
          </Field>

          <label className="flex items-center gap-2 text-xs font-medium text-fg">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="size-4 accent-violet"
            />
            <span>Set as my active repayment plan for {loan.lender_name} and apply to simulator</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={<BookmarkPlus className="size-4" />}>
              Save Loan Strategy
            </Button>
          </div>
        </form>
      </Modal>

      {/* -------------------------------------------------- LIVE GEMINI AI STRATEGY MODAL */}
      <Modal open={aiOpen} onClose={() => setAiOpen(false)} title={`Live Gemini AI Loan Repayment Strategy — ${loan.lender_name}`} size="xl">
        <div className="space-y-5">
          <form onSubmit={handleRunAiStrategy} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">
                Reads your real balance ({formatMoney(outstanding, loan.currency)}), interest rate ({toNum(loan.annual_rate)}%), payment ledger &amp; recorded cash flow — then computes exact paise-safe savings.
              </p>
              <div className="flex rounded-lg border border-line bg-bg-soft p-0.5 text-xs">
                {(["en", "hi"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setAiLocale(l)}
                    className={cn("rounded-md px-2.5 py-1 font-medium", aiLocale === l ? "bg-violet text-white" : "text-muted")}
                  >
                    {l === "en" ? "English" : "हिन्दी"}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Preferred Strategy Style">
                <Select value={aiApproach} onChange={(e) => setAiApproach(e.target.value as typeof aiApproach)}>
                  <option value="auto">Auto (Let Gemini Recommend Best Fit)</option>
                  <option value="monthly_surplus">Monthly Profit Surplus</option>
                  <option value="quarterly_lump_sum">Quarterly Lump-Sum</option>
                  <option value="annual_bonus">Annual / Festive Lump-Sum</option>
                  <option value="avalanche">Avalanche (Highest Rate First)</option>
                  <option value="snowball">Snowball (Smallest Balance First)</option>
                  <option value="hybrid">Hybrid (Monthly + Quarterly)</option>
                </Select>
              </Field>
              <Field label={`Expected Monthly Cash Surplus (${loan.currency})`} hint="Optional — helps tune safe extra payment">
                <Input type="number" min="0" value={aiMonthlySurplus} onChange={(e) => setAiMonthlySurplus(e.target.value)} placeholder="e.g. 25000" />
              </Field>
              <Field label={`Expected Seasonal / Festive Surplus (${loan.currency})`}>
                <Input type="number" min="0" value={aiSeasonalSurplus} onChange={(e) => setAiSeasonalSurplus(e.target.value)} placeholder="e.g. 60000" />
              </Field>
            </div>

            <Field label="Your Repayment Goal / Constraints (optional)">
              <Input
                value={aiGoal}
                onChange={(e) => setAiGoal(e.target.value)}
                placeholder="e.g. Close this loan 18 months early without touching our ₹1.5L inventory buffer"
              />
            </Field>

            {aiError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-3 text-xs text-rose">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{aiError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setAiOpen(false)}>Close</Button>
              <Button type="submit" size="sm" loading={aiLoading} icon={<Sparkles className="size-4" />}>
                {aiLoading ? "Analyzing Loan & Cash Flow…" : "Run Live Gemini AI Analysis"}
              </Button>
            </div>
          </form>

          {aiReport && (
            <AiStrategyReportView
              report={aiReport}
              currency={loan.currency}
              canFinance={can.finance}
              canWrite={can.write}
              savingAi={savingAi}
              seedingTasks={seedingTasks}
              onApplyOnly={() => {
                onApplyToSimulator({
                  monthlyExtra: aiReport.recommended_monthly_extra,
                  lumpSum: aiReport.recommended_lump_sum,
                  lumpMonth: aiReport.recommended_lump_sum_month,
                  lumpFrequency: aiReport.recommended_lump_sum_frequency,
                });
                toast("info", "Applied AI recommendation to the prepayment simulator!");
                setAiOpen(false);
              }}
              onSaveActivate={() => handleSaveAiStrategy(true)}
              onAddRoadmap={() => handleAddMilestonesToRoadmap(aiReport)}
            />
          )}
        </div>
      </Modal>

      {/* -------------------------------------------------- VIEW SAVED AI REPORT MODAL */}
      <Modal
        open={Boolean(viewingReport)}
        onClose={() => setViewingReport(null)}
        title={viewingReport ? `Saved AI Strategy Report — ${viewingReport.title}` : "AI Report"}
        size="xl"
      >
        {viewingReport && (
          <AiStrategyReportView
            report={viewingReport.report}
            currency={loan.currency}
            canFinance={false}
            canWrite={can.write}
            savingAi={false}
            seedingTasks={seedingTasks}
            onApplyOnly={() => {
              onApplyToSimulator({
                monthlyExtra: viewingReport.report.recommended_monthly_extra,
                lumpSum: viewingReport.report.recommended_lump_sum,
                lumpMonth: viewingReport.report.recommended_lump_sum_month,
                lumpFrequency: viewingReport.report.recommended_lump_sum_frequency,
              });
              toast("info", "Loaded saved AI strategy into simulator!");
              setViewingReport(null);
            }}
            onAddRoadmap={() => handleAddMilestonesToRoadmap(viewingReport.report)}
          />
        )}
      </Modal>
    </Card>
  );
}

function AiStrategyReportView({
  report,
  currency,
  canFinance,
  canWrite,
  savingAi,
  seedingTasks,
  onApplyOnly,
  onSaveActivate,
  onAddRoadmap,
}: {
  report: LoanStrategyAiReport;
  currency: string;
  canFinance: boolean;
  canWrite: boolean;
  savingAi: boolean;
  seedingTasks: boolean;
  onApplyOnly: () => void;
  onSaveActivate?: () => void;
  onAddRoadmap: () => void;
}) {
  const vm = VERDICT_META[report.verdict];
  return (
    <div className="space-y-4 border-t border-line pt-4">
      {/* Verdict + Action Buttons */}
      <div className={cn("rounded-2xl border p-4 space-y-3", vm.box)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={vm.tone}>{vm.label}</Badge>
            <Badge tone={SAFETY_TONE[report.working_capital_safety_status]}>
              <ShieldCheck className="size-3" /> Reserve: {report.working_capital_safety_status.replace("_", " ")}
            </Badge>
            <Badge tone="teal">{report.model_name}</Badge>
            <Badge tone="neutral">{report.usage.totalTokens} tokens · {(report.latency_ms / 1000).toFixed(1)}s</Badge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={onApplyOnly} icon={<Play className="size-3.5" />}>
              Apply to Simulator
            </Button>
            {canWrite && report.action_plan.length > 0 && (
              <Button size="sm" variant="secondary" loading={seedingTasks} onClick={onAddRoadmap} icon={<Rocket className="size-3.5" />}>
                Add to Roadmap
              </Button>
            )}
            {canFinance && onSaveActivate && (
              <Button size="sm" loading={savingAi} onClick={onSaveActivate} icon={<BookmarkPlus className="size-3.5" />}>
                Save &amp; Activate Strategy
              </Button>
            )}
          </div>
        </div>
        <h3 className="font-display text-lg font-bold text-fg">{report.strategy_name}</h3>
        <p className="text-sm leading-relaxed text-fg/95">{report.executive_summary}</p>
      </div>

      {/* Deterministic Paise-Safe Savings Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
        <div className="rounded-xl border border-line bg-bg-soft p-3">
          <p className="text-muted">Monthly Extra</p>
          <p className="font-display text-base font-bold text-blue">{formatMoney(report.recommended_monthly_extra, currency)}</p>
        </div>
        <div className="rounded-xl border border-line bg-bg-soft p-3">
          <p className="text-muted">Lump Sum ({report.recommended_lump_sum_frequency.replace("_", " ")})</p>
          <p className="font-display text-base font-bold text-violet">
            {report.recommended_lump_sum > 0 ? formatMoney(report.recommended_lump_sum, currency) : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-bg-soft p-3">
          <p className="text-muted">Tenure Saved</p>
          <p className="font-display text-base font-bold text-teal">{report.projected.monthsSaved} mo</p>
          <p className="text-[10px] text-muted">{report.projected.baselineMonths} → {report.projected.acceleratedMonths} mo</p>
        </div>
        <div className="rounded-xl border border-line bg-bg-soft p-3">
          <p className="text-muted">Est. Net Saved</p>
          <p className="font-display text-base font-bold text-green">{formatMoney(report.projected.netSavings, currency)}</p>
          {report.projected.estPenalty > 0 && <p className="text-[10px] text-rose">After {formatMoney(report.projected.estPenalty, currency)} penalty</p>}
        </div>
        <div className="rounded-xl border border-line bg-bg-soft p-3">
          <p className="text-muted">New Payoff Date</p>
          <p className="font-display text-sm font-bold text-fg">{report.projected.payoffDate ? formatDate(report.projected.payoffDate) : "—"}</p>
          <p className="text-[10px] text-muted">Alloc: {report.recommended_profit_allocation_pct}% profit</p>
        </div>
      </div>

      {/* Sources of Extra Funds (Image 9!) + Timing Advice */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-bg-soft p-4 space-y-2.5 lg:col-span-7">
          <p className="flex items-center gap-1.5 font-display text-sm font-bold text-fg">
            <Coins className="size-4 text-teal" /> Cash Flow to Prepay — Sources of Extra Funds
          </p>
          <div className="space-y-2">
            {report.sources_of_extra_funds.map((s, i) => (
              <div key={i} className="rounded-xl border border-line bg-surface p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-fg">{s.source}</p>
                  <Badge tone="teal">{s.estimated_impact}</Badge>
                </div>
                <p className="mt-1 text-muted">{s.how_to_execute}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5 text-xs">
          <div className="rounded-2xl border border-line bg-bg-soft p-4">
            <p className="flex items-center gap-1.5 font-display text-sm font-bold text-fg">
              <Calculator className="size-4 text-violet" /> Prepayment Timing &amp; Reserve Guard
            </p>
            <p className="mt-2 leading-relaxed text-muted">{report.prepayment_timing_advice}</p>
            <p className="mt-2 rounded-xl border border-teal/25 bg-teal/6 p-2.5 text-fg">
              <strong className="text-teal">Working Capital:</strong> {report.working_capital_note}
            </p>
          </div>

          {report.multi_loan_priority.length > 0 && (
            <div className="rounded-2xl border border-line bg-bg-soft p-4">
              <p className="flex items-center gap-1.5 font-display text-sm font-bold text-fg">
                <Layers className="size-4 text-blue" /> Multi-Loan Priority Order
              </p>
              <ol className="mt-2 space-y-1.5">
                {report.multi_loan_priority.map((m, i) => (
                  <li key={i} className="rounded-lg border border-line bg-surface px-2.5 py-2">
                    <span className="font-bold text-blue">#{m.priority_rank} {m.lender_name}</span>
                    <p className="text-muted">{m.reason}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* Step-by-Step Action Plan */}
      {report.action_plan.length > 0 && (
        <div className="rounded-2xl border border-line bg-bg-soft p-4">
          <p className="font-display text-sm font-bold text-fg">Step-by-Step Repayment Execution Plan</p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {report.action_plan.map((st, idx) => (
              <div key={idx} className="rounded-xl border border-line bg-surface p-3 text-xs">
                <Badge tone="violet">{st.timeline}</Badge>
                <p className="mt-1.5 font-semibold text-fg">{st.milestone}</p>
                <p className="mt-0.5 text-muted">{st.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Evidence, Assumptions, Unknowns, Risks */}
      <div className="grid gap-3 sm:grid-cols-2 text-xs">
        <div className="rounded-xl border border-teal/25 bg-teal/6 p-3">
          <p className="flex items-center gap-1 font-semibold text-teal"><CheckCircle2 className="size-3.5" /> Evidence Used</p>
          <ul className="mt-1.5 list-disc pl-4 text-muted space-y-0.5">
            {report.evidence_used.map((x, i) => <li key={i}>{x}</li>)}
          </ul>
        </div>
        <div className="rounded-xl border border-amber/25 bg-amber/6 p-3">
          <p className="flex items-center gap-1 font-semibold text-amber"><Info className="size-3.5" /> Assumptions &amp; Unknowns</p>
          <ul className="mt-1.5 list-disc pl-4 text-muted space-y-0.5">
            {[...report.assumptions, ...report.unknowns].slice(0, 6).map((x, i) => <li key={i}>{x}</li>)}
          </ul>
        </div>
      </div>

      {report.risks.length > 0 && (
        <Notice tone="amber" title="Risks & Disclaimer" icon={<ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber" />}>
          <p>{report.risks.join(" · ")}</p>
          <p className="mt-1 font-medium text-fg">{report.disclaimer}</p>
        </Notice>
      )}
    </div>
  );
}
