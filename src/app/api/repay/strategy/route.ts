import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AiGatewayError, checkAiRateLimit } from "@/lib/ai-gateway";
import {
  generateAiLoanStrategy,
  LoanStrategyRequestSchema,
  type LoanSnapshot,
} from "@/lib/loan-strategy-engine";
import { calcEmi } from "@/lib/finance";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (!checkAiRateLimit(auth.user.id)) {
    return NextResponse.json(
      { error: "Rate limit reached (20 AI requests per 5 minutes). Please wait a moment and try again.", code: "RATE_LIMITED" },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  try {
    const parsed = LoanStrategyRequestSchema.parse(body);

    const { data: member } = await supabase
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", parsed.tenantId)
      .eq("user_id", auth.user.id)
      .eq("status", "active")
      .maybeSingle();

    if (!member) {
      return NextResponse.json({ error: "Forbidden: not an active member of this workspace" }, { status: 403 });
    }

    const [{ data: loanRow }, { data: allLoans }, { data: txRows }, { data: cfRows }] = await Promise.all([
      supabase.from("loans").select("*").eq("id", parsed.loanId).eq("tenant_id", parsed.tenantId).maybeSingle(),
      supabase.from("loans").select("*").eq("tenant_id", parsed.tenantId).eq("status", "active"),
      supabase.from("loan_transactions").select("paid_on,amount,kind").eq("loan_id", parsed.loanId).eq("tenant_id", parsed.tenantId),
      supabase.from("cashflow_entries").select("entry_date,kind,amount").eq("tenant_id", parsed.tenantId).order("entry_date", { ascending: false }).limit(120),
    ]);

    if (!loanRow) {
      return NextResponse.json({ error: "Loan not found in this workspace" }, { status: 404 });
    }

    const toSnapshot = (row: Record<string, unknown>): LoanSnapshot => {
      const principal = Number(row.principal ?? 0);
      const rate = Number(row.annual_rate ?? 0);
      const tenure = Number(row.tenure_months ?? 12);
      const emiVal = Number(row.emi ?? 0) || calcEmi(principal, rate, tenure);
      return {
        id: String(row.id),
        lender_name: String(row.lender_name),
        loan_type: row.loan_type ? String(row.loan_type) : null,
        principal,
        annual_rate: rate,
        tenure_months: tenure,
        start_date: String(row.start_date),
        emi: emiVal,
        prepayment_penalty_pct: Number(row.prepayment_penalty_pct ?? 0),
        working_capital_reserve: Number(row.working_capital_reserve ?? 0),
        profit_allocation_pct: Number(row.profit_allocation_pct ?? 0),
        currency: String(row.currency ?? "INR"),
        status: String(row.status ?? "active"),
        notes: row.notes ? String(row.notes) : null,
      };
    };

    const cashRows = (cfRows ?? []) as { entry_date: string; kind: "inflow" | "outflow"; amount: number | string }[];
    const totalInflow = cashRows.filter((c) => c.kind === "inflow").reduce((s, c) => s + Number(c.amount), 0);
    const totalOutflow = cashRows.filter((c) => c.kind === "outflow").reduce((s, c) => s + Number(c.amount), 0);
    const months = new Set(cashRows.map((c) => c.entry_date.slice(0, 7)));
    const avgMonthlyNet = months.size > 0 ? Number(((totalInflow - totalOutflow) / months.size).toFixed(2)) : null;

    const report = await generateAiLoanStrategy({
      targetLoan: toSnapshot(loanRow as Record<string, unknown>),
      allActiveLoans: ((allLoans ?? []) as Record<string, unknown>[]).map(toSnapshot),
      loanTxns: (txRows ?? []) as { paid_on: string; amount: number | string; kind: string }[],
      cashflowSummary: {
        entryCount: cashRows.length,
        totalInflow,
        totalOutflow,
        netCashflow: totalInflow - totalOutflow,
        avgMonthlyNet,
      },
      request: parsed,
    });

    // Log real AI telemetry to public.ai_requests (best-effort)
    await supabase
      .from("ai_requests")
      .insert({
        tenant_id: parsed.tenantId,
        business_id: loanRow.business_id ?? null,
        user_id: auth.user.id,
        workflow: "loan_repayment_strategy",
        model_provider: report.model_provider,
        model_name: report.model_name,
        prompt_version: report.prompt_version,
        locale: parsed.locale,
        prompt_tokens: report.usage.promptTokens,
        output_tokens: report.usage.outputTokens,
        total_tokens: report.usage.totalTokens,
        latency_ms: report.latency_ms,
        status: "success",
      })
      .then(() => undefined, () => undefined);

    return NextResponse.json(report);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid loan strategy request", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    if (err instanceof AiGatewayError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Unexpected error generating loan repayment strategy" }, { status: 500 });
  }
}
