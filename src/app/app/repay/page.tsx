"use client";

import { Suspense, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle, Calculator, Download, Info, Lock, PiggyBank, Plus, ShieldAlert, Trash2, CheckCircle2, Calendar, TrendingDown,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { scoped, useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import {
  Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, LoadingBlock, Modal, Notice, PageHeader,
  Select, Stat, Table, Td, Textarea, Th,
} from "@/components/ui";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { LoanStrategyStudio, type RepaymentStrategyRow } from "@/components/loan-strategy-studio";
import {
  buildSchedule,
  calcEmi,
  expandRecurringLumpSums,
  outstandingFromPayments,
  summarise,
  type LumpSumFrequency,
} from "@/lib/finance";
import { errorMessage, formatDate, formatMoney, pct, toNum } from "@/lib/utils";

type LoanRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  lender_name: string;
  loan_type: string | null;
  principal: string | number;
  annual_rate: string | number;
  tenure_months: number;
  start_date: string;
  emi: string | number | null;
  processing_fee: string | number;
  prepayment_penalty_pct: string | number;
  working_capital_reserve: string | number;
  profit_allocation_pct?: string | number;
  currency: string;
  status: "active" | "closed";
  notes: string | null;
};

type TxRow = {
  id: string;
  loan_id: string;
  paid_on: string;
  amount: string | number;
  kind: "emi" | "prepayment" | "fee" | "penalty";
  reference: string | null;
  notes: string | null;
};

const FIVE_STEPS = [
  { n: 1, title: "Add Loan Details", sub: "Principal, rate, tenure & EMI", color: "bg-blue-600" },
  { n: 2, title: "Analyze & Plan", sub: "Replay real payments & balance", color: "bg-violet-600" },
  { n: 3, title: "Create AI Strategy", sub: "Gemini + reserve-safe extra funds", color: "bg-emerald-600" },
  { n: 4, title: "Apply & Track EMIs", sub: "Log part-payments & cut tenure", color: "bg-amber-600" },
  { n: 5, title: "Repay & Close Early", sub: "Save interest & boost credit", color: "bg-pink-600" },
];

function RepayLoanContent() {
  const searchParams = useSearchParams();
  const initialLoanParam = searchParams.get("loan");
  const openCreateStrategy = searchParams.get("createStrategy") === "1";

  const { supabase, tenant, businessId, can } = useWorkspace();
  const toast = useToast();
  const defaultCurrency = tenant.default_currency || "INR";

  const { data, error, loading, reload } = useAsync(async () => {
    const [loansRes, txRes, cfRes, stratRes] = await Promise.all([
      scoped(supabase.from("loans").select("*"), tenant.id, businessId).order("created_at", { ascending: false }),
      supabase.from("loan_transactions").select("*").eq("tenant_id", tenant.id).order("paid_on", { ascending: false }),
      scoped(supabase.from("cashflow_entries").select("kind,amount"), tenant.id, businessId),
      supabase.from("repayment_strategies").select("*").eq("tenant_id", tenant.id).order("is_active", { ascending: false }).order("created_at", { ascending: false }),
    ]);
    return {
      loans: (must(loansRes) ?? []) as LoanRow[],
      txns: (must(txRes) ?? []) as TxRow[],
      cashflow: (must(cfRes) ?? []) as { kind: "inflow" | "outflow"; amount: string | number }[],
      strategies: (must(stratRes) ?? []) as RepaymentStrategyRow[],
    };
  }, [tenant.id, businessId]);

  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(initialLoanParam);
  const [monthlyExtra, setMonthlyExtra] = useState("0");
  const [lumpSum, setLumpSum] = useState("0");
  const [lumpMonth, setLumpMonth] = useState("3");
  const [lumpFrequency, setLumpFrequency] = useState<LumpSumFrequency>("one_time");
  const [showSchedule, setShowSchedule] = useState(false);

  const [loanModal, setLoanModal] = useState(false);
  const [savingLoan, setSavingLoan] = useState(false);
  const [lForm, setLForm] = useState({
    lender_name: "",
    loan_type: "MSME Term Loan",
    principal: "",
    annual_rate: "",
    tenure_months: "36",
    start_date: new Date().toISOString().slice(0, 10),
    emi: "",
    processing_fee: "0",
    prepayment_penalty_pct: "0",
    working_capital_reserve: "0",
    profit_allocation_pct: "15",
    notes: "",
  });

  const [txModal, setTxModal] = useState(false);
  const [savingTx, setSavingTx] = useState(false);
  const [txForm, setTxForm] = useState({
    paid_on: new Date().toISOString().slice(0, 10),
    amount: "",
    kind: "emi" as TxRow["kind"],
    reference: "",
    notes: "",
  });

  const activeLoan = useMemo(() => {
    if (!data?.loans.length) return null;
    return data.loans.find((l) => l.id === selectedLoanId) ?? data.loans[0];
  }, [data, selectedLoanId]);

  const loanTxns = useMemo(
    () => (data && activeLoan ? data.txns.filter((t) => t.loan_id === activeLoan.id) : []),
    [data, activeLoan],
  );

  const loanStrategies = useMemo(
    () => (data && activeLoan ? data.strategies.filter((s) => s.loan_id === activeLoan.id) : []),
    [data, activeLoan],
  );

  const recordedNetCash = useMemo(() => {
    if (!data || !data.cashflow.length) return null;
    const inflow = data.cashflow.filter((c) => c.kind === "inflow").reduce((s, c) => s + toNum(c.amount), 0);
    const outflow = data.cashflow.filter((c) => c.kind === "outflow").reduce((s, c) => s + toNum(c.amount), 0);
    return inflow - outflow;
  }, [data]);

  const previewEmi = useMemo(() => {
    const p = toNum(lForm.principal);
    const r = toNum(lForm.annual_rate);
    const n = Math.round(toNum(lForm.tenure_months));
    if (p > 0 && n > 0 && r >= 0) return calcEmi(p, r, n);
    return null;
  }, [lForm.principal, lForm.annual_rate, lForm.tenure_months]);

  const analysis = useMemo(() => {
    if (!activeLoan) return null;
    const principal = toNum(activeLoan.principal);
    const rate = toNum(activeLoan.annual_rate);
    const tenure = activeLoan.tenure_months;
    const emi = toNum(activeLoan.emi) || calcEmi(principal, rate, tenure);

    const replay = outstandingFromPayments(principal, rate, activeLoan.start_date, loanTxns);
    const simPrincipal = replay.outstanding > 0 ? replay.outstanding : principal;
    const todayIso = new Date().toISOString().slice(0, 10);
    const simStart = loanTxns.length > 0 ? todayIso : activeLoan.start_date;

    const baselineRows = buildSchedule({ principal: simPrincipal, annualRatePct: rate, tenureMonths: tenure, startDate: simStart, emi });
    const extraM = Math.max(0, toNum(monthlyExtra));
    const lumpAmt = Math.max(0, toNum(lumpSum));
    const lumpIdx = Math.max(1, Math.round(toNum(lumpMonth)));
    const lumpMap = expandRecurringLumpSums(lumpAmt, lumpIdx, lumpFrequency, Math.max(tenure * 2, 120));

    const accelRows = buildSchedule({
      principal: simPrincipal,
      annualRatePct: rate,
      tenureMonths: tenure,
      startDate: simStart,
      emi,
      monthlyExtra: extraM,
      lumpSums: lumpMap,
    });

    const baseSum = summarise(baselineRows);
    const accelSum = summarise(accelRows);
    const interestSaved = Math.max(0, baseSum.totalInterest - accelSum.totalInterest);
    const monthsSaved = Math.max(0, baseSum.months - accelSum.months);

    const totalExtraPrepaid = accelRows.reduce((s, r) => s + r.extra, 0);
    const penaltyPct = toNum(activeLoan.prepayment_penalty_pct);
    const estPenalty = (totalExtraPrepaid * penaltyPct) / 100;
    const netSavings = interestSaved - estPenalty;

    const maxLen = Math.max(baselineRows.length, accelRows.length);
    const chartData = Array.from({ length: maxLen }, (_, idx) => ({
      month: `M${idx + 1}`,
      date: baselineRows[idx]?.date ?? accelRows[idx]?.date ?? "",
      baseline: baselineRows[idx]?.closing ?? 0,
      accelerated: accelRows[idx]?.closing ?? 0,
    }));

    const scenarios = [0, 0.05, 0.1, 0.2].map((annualPct) => {
      const annualAmt = Math.round((simPrincipal * annualPct) / 1000) * 1000;
      const mExtra = annualAmt / 12;
      const rows =
        annualPct === 0
          ? baselineRows
          : buildSchedule({ principal: simPrincipal, annualRatePct: rate, tenureMonths: tenure, startDate: simStart, emi, monthlyExtra: mExtra });
      const sum = summarise(rows);
      return {
        label: annualPct === 0 ? "As per Bank (Regular)" : `Prepay ${formatMoney(annualAmt, activeLoan.currency)} / yr`,
        monthlyExtra: Math.round(mExtra),
        months: sum.months,
        emi,
        totalInterest: sum.totalInterest,
        saved: Math.max(0, baseSum.totalInterest - sum.totalInterest),
        monthsSaved: Math.max(0, baseSum.months - sum.months),
      };
    });

    const repaidPct = principal > 0 ? Math.min(100, Math.max(0, Math.round((replay.principalPaid / principal) * 100))) : 0;
    const reserve = toNum(activeLoan.working_capital_reserve);
    const reserveWarning =
      (lumpAmt > 0 || extraM > 0) &&
      ((recordedNetCash !== null && recordedNetCash - lumpAmt < reserve) || (reserve > 0 && lumpAmt >= reserve));

    return {
      emi,
      replay,
      simStart,
      simPrincipal,
      repaidPct,
      baselineRows,
      accelRows,
      baseSum,
      accelSum,
      interestSaved,
      monthsSaved,
      estPenalty,
      netSavings,
      chartData,
      scenarios,
      reserve,
      reserveWarning,
    };
  }, [activeLoan, loanTxns, monthlyExtra, lumpSum, lumpMonth, lumpFrequency, recordedNetCash]);

  const createLoan = async (e: FormEvent) => {
    e.preventDefault();
    const principal = toNum(lForm.principal);
    const rate = toNum(lForm.annual_rate);
    const tenure = Math.round(toNum(lForm.tenure_months));
    if (!lForm.lender_name.trim() || principal <= 0 || tenure <= 0) {
      return toast("error", "Enter lender name, positive principal, and tenure.");
    }
    setSavingLoan(true);
    try {
      const computedEmi = toNum(lForm.emi) > 0 ? toNum(lForm.emi) : calcEmi(principal, rate, tenure);
      const { data: inserted, error: err } = await supabase
        .from("loans")
        .insert({
          tenant_id: tenant.id,
          business_id: businessId,
          lender_name: lForm.lender_name.trim(),
          loan_type: lForm.loan_type.trim() || null,
          principal,
          annual_rate: rate,
          tenure_months: tenure,
          start_date: lForm.start_date,
          emi: computedEmi,
          processing_fee: Math.max(0, toNum(lForm.processing_fee)),
          prepayment_penalty_pct: Math.max(0, toNum(lForm.prepayment_penalty_pct)),
          working_capital_reserve: Math.max(0, toNum(lForm.working_capital_reserve)),
          profit_allocation_pct: Math.max(0, Math.min(100, toNum(lForm.profit_allocation_pct))),
          currency: defaultCurrency,
          notes: lForm.notes.trim() || null,
        })
        .select("id")
        .single();
      if (err) throw err;
      setLoanModal(false);
      setLForm({
        lender_name: "",
        loan_type: "MSME Term Loan",
        principal: "",
        annual_rate: "",
        tenure_months: "36",
        start_date: new Date().toISOString().slice(0, 10),
        emi: "",
        processing_fee: "0",
        prepayment_penalty_pct: "0",
        working_capital_reserve: "0",
        profit_allocation_pct: "15",
        notes: "",
      });
      if (inserted?.id) setSelectedLoanId(inserted.id);
      toast("success", "Loan added! Now create or AI-generate your loan repayment strategy below.");
      reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSavingLoan(false);
    }
  };

  const addPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeLoan) return;
    const amt = toNum(txForm.amount);
    if (amt <= 0) return toast("error", "Payment amount must be greater than zero.");
    setSavingTx(true);
    try {
      const { error: err } = await supabase.from("loan_transactions").insert({
        tenant_id: tenant.id,
        loan_id: activeLoan.id,
        paid_on: txForm.paid_on,
        amount: amt,
        kind: txForm.kind,
        reference: txForm.reference.trim() || null,
        notes: txForm.notes.trim() || null,
      });
      if (err) throw err;
      setTxModal(false);
      setTxForm({ paid_on: new Date().toISOString().slice(0, 10), amount: "", kind: "emi", reference: "", notes: "" });
      toast("success", "Payment recorded");
      reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSavingTx(false);
    }
  };

  const deletePayment = async (id: string) => {
    const { error: err } = await supabase.from("loan_transactions").delete().eq("id", id);
    if (err) toast("error", err.message);
    else {
      toast("success", "Payment deleted");
      reload(true);
    }
  };

  const toggleLoanStatus = async (loan: LoanRow) => {
    const next = loan.status === "active" ? "closed" : "active";
    const { error: err } = await supabase.from("loans").update({ status: next }).eq("id", loan.id);
    if (err) toast("error", err.message);
    else {
      toast("success", `Loan marked as ${next}`);
      reload(true);
    }
  };

  const deleteLoan = async (loan: LoanRow) => {
    if (!window.confirm(`Delete loan from ${loan.lender_name} and all its payments & strategies?`)) return;
    const { error: err } = await supabase.from("loans").delete().eq("id", loan.id);
    if (err) toast("error", err.message);
    else {
      setSelectedLoanId(null);
      toast("success", "Loan deleted");
      reload(true);
    }
  };

  const exportCsv = () => {
    if (!analysis || !activeLoan) return;
    const header = "Month,Date,Opening,EMI,Interest,Principal,Extra Prepayment,Closing\n";
    const body = analysis.accelRows
      .map((r) => `${r.month},${r.date},${r.opening.toFixed(2)},${r.emi.toFixed(2)},${r.interest.toFixed(2)},${r.principal.toFixed(2)},${r.extra.toFixed(2)},${r.closing.toFixed(2)}`)
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeLoan.lender_name.replace(/\s+/g, "-").toLowerCase()}-repayment-schedule.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 6 · Repay Loan Faster"
        title="Post-Loan Payment Strategy & Faster Repayment"
        description="After receiving your loan, create a reserve-safe payment strategy using live Gemini AI + paise-accurate schedules, track EMIs, and close debt years earlier."
        actions={
          <>
            <InlineAiAssist
              workflow="loan_insight"
              buttonLabel="Quick AI Cash Check"
              title="Gemini AI Loan & Cash-Flow Check"
              defaultPrompt="Review my overall workspace loans and cash-flow ledger for debt-reduction priorities."
            />
            {can.finance ? (
              <Button onClick={() => setLoanModal(true)} icon={<Plus className="size-4" />}>
                Add Loan
              </Button>
            ) : (
              <Badge tone="amber"><Lock className="size-3" /> Finance role required to add loans</Badge>
            )}
          </>
        }
      />

      {/* 5-Step Post-Loan Visual Flow Strip (Image 9!) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {FIVE_STEPS.map((st) => (
          <div key={st.n} className="card flex items-center gap-3 p-3">
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${st.color}`}>
              {st.n}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-xs font-bold text-fg">{st.title}</p>
              <p className="truncate text-[11px] text-muted">{st.sub}</p>
            </div>
          </div>
        ))}
      </div>

      <Notice tone="blue" title="Planning & Math Assumptions" icon={<Info className="mt-0.5 size-4 shrink-0 text-blue" />}>
        Schedules assume monthly-compounded reducing-balance interest rounded to integer minor units (paise). Actual lender statements may vary due to
        day-count rules, floating-rate resets, lock-in periods, or minimum prepayment clauses. Planning support only — not regulated financial advice.
      </Notice>

      <div>
        {error && <ErrorState message={error} onRetry={() => reload()} />}
        {loading && <LoadingBlock rows={5} />}

        {!loading && data && data.loans.length === 0 && (
          <EmptyState
            icon={<PiggyBank className="size-5" />}
            title="No loans tracked yet"
            description="Add an active business loan (or convert a sanctioned/disbursed loan from Loan Support) to build your live AI-backed repayment strategy."
            action={
              can.finance ? (
                <Button onClick={() => setLoanModal(true)} icon={<Plus className="size-4" />}>
                  Add your first loan
                </Button>
              ) : null
            }
          />
        )}

        {!loading && data && data.loans.length > 0 && activeLoan && analysis && (
          <div className="space-y-6">
            {/* Loan Selector Strip */}
            <div className="flex flex-wrap gap-2">
              {data.loans.map((l) => (
                <button
                  key={l.id}
                  onClick={() => setSelectedLoanId(l.id)}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-left text-sm transition ${
                    l.id === activeLoan.id ? "border-violet bg-violet/12 text-fg" : "border-line bg-surface hover:border-line-strong text-muted"
                  }`}
                >
                  <PiggyBank className="size-4 text-violet" />
                  <div>
                    <p className="font-semibold text-fg">{l.lender_name}</p>
                    <p className="text-[11px] text-muted">{formatMoney(l.principal, l.currency)} · {toNum(l.annual_rate)}% p.a.</p>
                  </div>
                  <Badge tone={l.status === "active" ? "teal" : "neutral"}>{l.status}</Badge>
                </button>
              ))}
            </div>

            {/* POST-LOAN PAYMENT STRATEGY & LIVE GEMINI AI STUDIO */}
            <LoanStrategyStudio
              key={activeLoan.id}
              loan={activeLoan}
              outstanding={analysis.simPrincipal}
              effectiveEmi={analysis.emi}
              simStart={analysis.simStart}
              recordedNetCash={recordedNetCash}
              strategies={loanStrategies}
              initialOpenCreate={openCreateStrategy}
              onStrategiesChanged={async () => {
                await reload(true);
              }}
              onApplyToSimulator={({ monthlyExtra: me, lumpSum: ls, lumpMonth: lm, lumpFrequency: lf }) => {
                setMonthlyExtra(String(me));
                setLumpSum(String(ls));
                setLumpMonth(String(lm));
                setLumpFrequency(lf);
              }}
            />

            {/* Visual Loan Summary Ring + Faster Repayment Side-by-Side Comparison */}
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-6">
                <CardHeader
                  title={`My Loan Summary — ${activeLoan.lender_name}`}
                  subtitle={`${activeLoan.loan_type || "Business Loan"} · Started ${formatDate(activeLoan.start_date)}`}
                  action={<Badge tone={activeLoan.status === "active" ? "green" : "neutral"}>{activeLoan.status}</Badge>}
                />
                <div className="grid items-center gap-4 sm:grid-cols-3">
                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="text-muted">Loan Amount</p>
                      <p className="font-display text-sm font-bold text-fg">{formatMoney(activeLoan.principal, activeLoan.currency)}</p>
                    </div>
                    <div>
                      <p className="text-muted">Interest Rate</p>
                      <p className="font-semibold text-fg">{toNum(activeLoan.annual_rate)}% p.a.</p>
                    </div>
                    <div>
                      <p className="text-muted">Tenure / EMI</p>
                      <p className="font-semibold text-fg">{activeLoan.tenure_months} mo · {formatMoney(analysis.emi, activeLoan.currency)}</p>
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <div className="relative grid size-28 place-items-center">
                      <svg className="size-28 -rotate-90" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface-2)" strokeWidth="10" />
                        <circle
                          cx="50"
                          cy="50"
                          r="40"
                          fill="none"
                          stroke="var(--green)"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={251.2}
                          strokeDashoffset={251.2 - (251.2 * analysis.repaidPct) / 100}
                        />
                      </svg>
                      <div className="absolute text-center">
                        <p className="font-display text-xl font-extrabold text-fg">{analysis.repaidPct}%</p>
                        <p className="text-[10px] font-semibold uppercase text-muted">Repaid</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="text-muted">Principal Repaid</p>
                      <p className="font-display text-sm font-bold text-green">{formatMoney(analysis.replay.principalPaid, activeLoan.currency)}</p>
                    </div>
                    <div>
                      <p className="text-muted">Outstanding Balance</p>
                      <p className="font-display text-sm font-bold text-violet">{formatMoney(analysis.replay.outstanding, activeLoan.currency)}</p>
                    </div>
                    <div>
                      <p className="text-muted">Working-Capital Reserve</p>
                      <p className="font-semibold text-fg">{formatMoney(activeLoan.working_capital_reserve, activeLoan.currency)}</p>
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="lg:col-span-6">
                <CardHeader
                  title="Current Bank Plan vs. Faster Plan"
                  subtitle="Updates live when you apply any AI strategy, custom strategy, or simulator input"
                  icon={<TrendingDown className="size-4" />}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-bg-soft p-4 text-xs space-y-2">
                    <p className="font-display text-sm font-bold text-fg">Current Plan (As per Bank)</p>
                    <div className="flex justify-between"><span className="text-muted">Remaining Tenure</span><strong>{analysis.baseSum.months} months</strong></div>
                    <div className="flex justify-between"><span className="text-muted">Remaining Interest</span><strong>{formatMoney(analysis.baseSum.totalInterest, activeLoan.currency)}</strong></div>
                    <div className="flex justify-between"><span className="text-muted">Projected Payoff</span><strong>{analysis.baseSum.payoffDate ? formatDate(analysis.baseSum.payoffDate) : "—"}</strong></div>
                  </div>
                  <div className="rounded-xl border border-green/35 bg-green/8 p-4 text-xs space-y-2">
                    <p className="font-display text-sm font-bold text-green">Thryeve Accelerated Plan</p>
                    <div className="flex justify-between"><span className="text-muted">New Tenure</span><strong className="text-fg">{analysis.accelSum.months} mo ({analysis.monthsSaved} mo faster)</strong></div>
                    <div className="flex justify-between"><span className="text-muted">New Interest</span><strong className="text-fg">{formatMoney(analysis.accelSum.totalInterest, activeLoan.currency)}</strong></div>
                    <div className="flex justify-between"><span className="text-muted">Est. Net Saved</span><strong className="text-green">{formatMoney(analysis.netSavings, activeLoan.currency)}</strong></div>
                    {analysis.interestSaved > 0 && (
                      <div className="mt-1 rounded-lg bg-green px-2.5 py-1 text-center text-[11px] font-bold text-white">
                        Save {pct(analysis.interestSaved, analysis.baseSum.totalInterest, 0)} Interest
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </div>

            {/* Multi-Scenario Prepayment Comparison Table */}
            <Card>
              <CardHeader
                title="Repayment Scenarios (Click any scenario to apply)"
                subtitle={`Computed from your real outstanding balance (${formatMoney(analysis.simPrincipal, activeLoan.currency)}) at ${toNum(activeLoan.annual_rate)}% p.a.`}
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Option</Th>
                    <Th>Extra / Month</Th>
                    <Th>Remaining Tenure</Th>
                    <Th>Regular EMI</Th>
                    <Th>Total Interest</Th>
                    <Th>Est. You Save</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {analysis.scenarios.map((sc) => (
                    <tr key={sc.label}>
                      <Td className="font-semibold text-fg">{sc.label}</Td>
                      <Td>{sc.monthlyExtra > 0 ? formatMoney(sc.monthlyExtra, activeLoan.currency) : "—"}</Td>
                      <Td>{sc.months} mo {sc.monthsSaved > 0 && <Badge tone="teal">-{sc.monthsSaved} mo</Badge>}</Td>
                      <Td>{formatMoney(sc.emi, activeLoan.currency)}</Td>
                      <Td>{formatMoney(sc.totalInterest, activeLoan.currency)}</Td>
                      <Td className={sc.saved > 0 ? "font-bold text-green" : "text-muted"}>{sc.saved > 0 ? formatMoney(sc.saved, activeLoan.currency) : "—"}</Td>
                      <Td className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setMonthlyExtra(String(sc.monthlyExtra));
                            setLumpSum("0");
                            setLumpFrequency("one_time");
                          }}
                        >
                          Simulate
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>

            {/* Key Stats */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat
                label="Monthly EMI"
                value={formatMoney(analysis.emi, activeLoan.currency)}
                hint={`Baseline payoff: ${analysis.baseSum.payoffDate ? formatDate(analysis.baseSum.payoffDate) : "—"}`}
                icon={<Calendar className="size-4" />}
                tone="teal"
              />
              <Stat
                label="Saved Strategies"
                value={String(loanStrategies.length)}
                hint={loanStrategies.find((s) => s.is_active)?.name || "No active strategy yet"}
                icon={<Calculator className="size-4" />}
                tone="blue"
              />
              <Stat
                label="Payments Logged"
                value={String(loanTxns.length)}
                hint={`Interest paid so far: ${formatMoney(analysis.replay.interestPaid, activeLoan.currency)}`}
                icon={<PiggyBank className="size-4" />}
                tone="violet"
              />
              <Stat
                label="Recorded Net Cash Flow"
                value={recordedNetCash !== null ? formatMoney(recordedNetCash, activeLoan.currency) : "—"}
                hint={`Safety reserve: ${formatMoney(activeLoan.working_capital_reserve, activeLoan.currency)}`}
                icon={<ShieldAlert className="size-4" />}
                tone={analysis.reserveWarning ? "amber" : "green"}
              />
            </div>

            {/* Custom Prepayment Simulator + Chart */}
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-4">
                <CardHeader
                  title="Custom Prepayment Simulator"
                  subtitle="Fine-tune monthly & recurring lump-sum prepayments"
                  icon={<Calculator className="size-4" />}
                />
                <div className="space-y-4">
                  <Field label={`Extra Monthly Prepayment (${activeLoan.currency})`}>
                    <Input type="number" min="0" step="500" value={monthlyExtra} onChange={(e) => setMonthlyExtra(e.target.value)} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={`Lump Sum (${activeLoan.currency})`}>
                      <Input type="number" min="0" step="1000" value={lumpSum} onChange={(e) => setLumpSum(e.target.value)} />
                    </Field>
                    <Field label="Start Month #">
                      <Input type="number" min="1" max={activeLoan.tenure_months} value={lumpMonth} onChange={(e) => setLumpMonth(e.target.value)} />
                    </Field>
                  </div>
                  <Field label="Lump-Sum Cadence">
                    <Select value={lumpFrequency} onChange={(e) => setLumpFrequency(e.target.value as LumpSumFrequency)}>
                      <option value="one_time">One-Time</option>
                      <option value="quarterly">Quarterly (Every 3 mo)</option>
                      <option value="semi_annual">Semi-Annual (Every 6 mo)</option>
                      <option value="annual">Annual (Every 12 mo)</option>
                    </Select>
                  </Field>

                  {analysis.reserveWarning && (
                    <Notice tone="amber" title="Working-capital safety warning" icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />}>
                      This prepayment could reduce liquidity below your {formatMoney(analysis.reserve, activeLoan.currency)} working-capital reserve. Keep an adequate operating buffer before prepaying.
                    </Notice>
                  )}

                  <div className="space-y-2 rounded-xl border border-line bg-bg-soft p-4 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted">Est. gross interest saved</span>
                      <span className="font-semibold text-green">{formatMoney(analysis.interestSaved, activeLoan.currency)}</span>
                    </div>
                    {toNum(activeLoan.prepayment_penalty_pct) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted">Est. penalty ({toNum(activeLoan.prepayment_penalty_pct)}%)</span>
                        <span className="text-rose">-{formatMoney(analysis.estPenalty, activeLoan.currency)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-line pt-2 text-sm">
                      <span className="font-semibold text-fg">Est. net savings</span>
                      <span className={`font-display font-bold ${analysis.netSavings >= 0 ? "text-green" : "text-rose"}`}>
                        {formatMoney(analysis.netSavings, activeLoan.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="lg:col-span-8">
                <CardHeader
                  title="Baseline vs. Accelerated Principal Curve"
                  subtitle="Estimated closing balance over remaining months"
                  action={
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download className="size-3.5" />}>
                        CSV
                      </Button>
                      {can.finance && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => toggleLoanStatus(activeLoan)} icon={<CheckCircle2 className="size-3.5" />}>
                            {activeLoan.status === "active" ? "Mark Closed" : "Reopen"}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => deleteLoan(activeLoan)} aria-label="Delete loan">
                            <Trash2 className="size-4 text-rose" />
                          </Button>
                        </>
                      )}
                    </div>
                  }
                />
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analysis.chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="baseLoan" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--violet)" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="var(--violet)" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="accelLoan" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--teal)" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="var(--teal)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                      <XAxis dataKey="month" tick={{ fill: "var(--muted)", fontSize: 11 }} stroke="var(--line)" interval="preserveStartEnd" />
                      <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} stroke="var(--line)" tickFormatter={(v) => formatMoney(v, activeLoan.currency, true)} />
                      <Tooltip
                        contentStyle={{ background: "var(--surface)", border: "1px solid var(--line-strong)", borderRadius: 12, fontSize: 12 }}
                        formatter={(value) => formatMoney(Number(value ?? 0), activeLoan.currency)}
                      />
                      <Area type="monotone" dataKey="baseline" name="Baseline Balance" stroke="var(--violet)" fill="url(#baseLoan)" strokeWidth={2} />
                      <Area type="monotone" dataKey="accelerated" name="With Prepayment" stroke="var(--teal)" fill="url(#accelLoan)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            {/* Recorded Actual Payments */}
            <Card>
              <CardHeader
                title="Actual Payment Ledger"
                subtitle={`Principal repaid: ${formatMoney(analysis.replay.principalPaid, activeLoan.currency)} · Interest paid: ${formatMoney(analysis.replay.interestPaid, activeLoan.currency)}`}
                action={
                  can.write && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setTxForm((f) => ({ ...f, amount: String(analysis.emi) }));
                        setTxModal(true);
                      }}
                      icon={<Plus className="size-4" />}
                    >
                      Log Payment
                    </Button>
                  )
                }
              />
              {loanTxns.length === 0 ? (
                <EmptyState
                  title="No payments logged for this loan yet"
                  description="Record real EMI or prepayment transactions so your % repaid gauge and outstanding balance update live."
                  action={can.write ? <Button size="sm" variant="secondary" onClick={() => setTxModal(true)}>Log First Payment</Button> : null}
                />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Type</Th>
                      <Th>Amount</Th>
                      <Th>Reference</Th>
                      <Th>Notes</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {loanTxns.map((tx) => (
                      <tr key={tx.id}>
                        <Td>{formatDate(tx.paid_on)}</Td>
                        <Td><Badge tone={tx.kind === "prepayment" ? "teal" : tx.kind === "emi" ? "violet" : "amber"}>{tx.kind}</Badge></Td>
                        <Td className="font-medium">{formatMoney(tx.amount, activeLoan.currency)}</Td>
                        <Td className="text-muted">{tx.reference || "—"}</Td>
                        <Td className="text-muted">{tx.notes || "—"}</Td>
                        <Td className="text-right">
                          {can.write && (
                            <button onClick={() => deletePayment(tx.id)} className="rounded-lg p-1 text-muted hover:text-rose" aria-label="Delete payment">
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>

            {/* Amortization Schedule Toggle */}
            <Card>
              <CardHeader
                title="Projected Amortization Schedule"
                subtitle={`${analysis.accelRows.length} month(s) under current simulator inputs`}
                action={
                  <Button size="sm" variant="secondary" onClick={() => setShowSchedule((s) => !s)}>
                    {showSchedule ? "Hide Schedule" : "Show Month-by-Month Schedule"}
                  </Button>
                }
              />
              {showSchedule && (
                <Table>
                  <thead>
                    <tr>
                      <Th>#</Th>
                      <Th>Date</Th>
                      <Th>Opening</Th>
                      <Th>EMI</Th>
                      <Th>Interest</Th>
                      <Th>Principal</Th>
                      <Th>Extra</Th>
                      <Th>Closing</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.accelRows.map((r) => (
                      <tr key={r.month}>
                        <Td className="text-muted">{r.month}</Td>
                        <Td>{formatDate(r.date)}</Td>
                        <Td>{formatMoney(r.opening, activeLoan.currency)}</Td>
                        <Td>{formatMoney(r.emi, activeLoan.currency)}</Td>
                        <Td className="text-rose">{formatMoney(r.interest, activeLoan.currency)}</Td>
                        <Td className="text-teal">{formatMoney(r.principal, activeLoan.currency)}</Td>
                        <Td className="text-violet">{r.extra > 0 ? formatMoney(r.extra, activeLoan.currency) : "—"}</Td>
                        <Td className="font-medium">{formatMoney(r.closing, activeLoan.currency)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>
        )}
      </div>

      {/* Add Loan Modal */}
      <Modal open={loanModal} onClose={() => setLoanModal(false)} title="Add Business Loan" size="lg">
        <form onSubmit={createLoan} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Lender Name *">
              <Input value={lForm.lender_name} onChange={(e) => setLForm({ ...lForm, lender_name: e.target.value })} placeholder="e.g. SBI SME Branch, HDFC" required />
            </Field>
            <Field label="Loan Type">
              <Input value={lForm.loan_type} onChange={(e) => setLForm({ ...lForm, loan_type: e.target.value })} placeholder="e.g. Mudra Tarun, Term Loan" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={`Principal (${defaultCurrency}) *`}>
              <Input type="number" min="1" step="any" value={lForm.principal} onChange={(e) => setLForm({ ...lForm, principal: e.target.value })} required />
            </Field>
            <Field label="Annual Interest Rate (%) *">
              <Input type="number" min="0" max="99" step="0.01" value={lForm.annual_rate} onChange={(e) => setLForm({ ...lForm, annual_rate: e.target.value })} required />
            </Field>
            <Field label="Tenure (Months) *">
              <Input type="number" min="1" max="600" value={lForm.tenure_months} onChange={(e) => setLForm({ ...lForm, tenure_months: e.target.value })} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Start Date *">
              <Input type="date" value={lForm.start_date} onChange={(e) => setLForm({ ...lForm, start_date: e.target.value })} required />
            </Field>
            <Field label="Monthly EMI (optional)" hint={previewEmi ? `Calculated: ${formatMoney(previewEmi, defaultCurrency)}` : "Auto-computed if blank"}>
              <Input type="number" min="0" step="any" value={lForm.emi} onChange={(e) => setLForm({ ...lForm, emi: e.target.value })} placeholder={previewEmi ? String(previewEmi) : "Auto"} />
            </Field>
            <Field label="Prepayment Penalty (%)">
              <Input type="number" min="0" max="20" step="0.1" value={lForm.prepayment_penalty_pct} onChange={(e) => setLForm({ ...lForm, prepayment_penalty_pct: e.target.value })} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={`Processing Fee (${defaultCurrency})`}>
              <Input type="number" min="0" step="any" value={lForm.processing_fee} onChange={(e) => setLForm({ ...lForm, processing_fee: e.target.value })} />
            </Field>
            <Field label={`Working-Capital Reserve (${defaultCurrency})`}>
              <Input type="number" min="0" step="any" value={lForm.working_capital_reserve} onChange={(e) => setLForm({ ...lForm, working_capital_reserve: e.target.value })} />
            </Field>
            <Field label="Profit Allocation (%)">
              <Input type="number" min="0" max="100" step="1" value={lForm.profit_allocation_pct} onChange={(e) => setLForm({ ...lForm, profit_allocation_pct: e.target.value })} />
            </Field>
          </div>
          <Field label="Lender Conditions / Notes">
            <Textarea value={lForm.notes} onChange={(e) => setLForm({ ...lForm, notes: e.target.value })} placeholder="Lock-in period, floating rate benchmark, prepayment terms…" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLoanModal(false)}>Cancel</Button>
            <Button type="submit" loading={savingLoan}>Save Loan</Button>
          </div>
        </form>
      </Modal>

      {/* Add Payment Modal */}
      <Modal open={txModal} onClose={() => setTxModal(false)} title="Record Loan Payment" size="sm">
        <form onSubmit={addPayment} className="space-y-4">
          <Field label="Payment Date *">
            <Input type="date" value={txForm.paid_on} onChange={(e) => setTxForm({ ...txForm, paid_on: e.target.value })} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kind">
              <Select value={txForm.kind} onChange={(e) => setTxForm({ ...txForm, kind: e.target.value as TxRow["kind"] })}>
                <option value="emi">Regular EMI</option>
                <option value="prepayment">Prepayment</option>
                <option value="fee">Fee</option>
                <option value="penalty">Penalty</option>
              </Select>
            </Field>
            <Field label={`Amount (${activeLoan?.currency ?? defaultCurrency}) *`}>
              <Input type="number" min="1" step="any" value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} required />
            </Field>
          </div>
          <Field label="UTR / Bank Reference">
            <Input value={txForm.reference} onChange={(e) => setTxForm({ ...txForm, reference: e.target.value })} placeholder="Optional receipt or UTR number" />
          </Field>
          <Field label="Notes">
            <Input value={txForm.notes} onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })} placeholder="Optional note" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTxModal(false)}>Cancel</Button>
            <Button type="submit" loading={savingTx}>Save Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function RepayLoanPage() {
  return (
    <Suspense fallback={<LoadingBlock rows={5} />}>
      <RepayLoanContent />
    </Suspense>
  );
}
