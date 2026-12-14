import { z } from "zod";
import { AI_PROMPT_VERSION, AiGatewayError, getAiGatewayStatus, redactPii } from "@/lib/ai-gateway";
import {
  buildSchedule,
  calcEmi,
  expandRecurringLumpSums,
  outstandingFromPayments,
  summarise,
  type LumpSumFrequency,
  type Txn,
} from "@/lib/finance";

export const LoanStrategyRequestSchema = z.object({
  tenantId: z.string().uuid(),
  loanId: z.string().uuid(),
  locale: z.enum(["en", "hi"]).default("en"),
  goal: z.string().trim().max(800).optional().default(""),
  preferredApproach: z
    .enum(["auto", "monthly_surplus", "quarterly_lump_sum", "annual_bonus", "avalanche", "snowball", "hybrid"])
    .default("auto"),
  estimatedMonthlySurplus: z.number().min(0).nullable().optional(),
  seasonalSurplus: z.number().min(0).nullable().optional(),
});

export type LoanStrategyRequestInput = z.infer<typeof LoanStrategyRequestSchema>;

const RawLoanStrategyReportSchema = z.object({
  strategy_name: z.string().min(2),
  strategy_type: z
    .enum(["monthly_surplus", "quarterly_lump_sum", "annual_bonus", "avalanche", "snowball", "hybrid"])
    .default("hybrid"),
  verdict: z.enum(["safe_to_accelerate", "protect_reserve_first", "optimize_cashflow_first"]).default("safe_to_accelerate"),
  executive_summary: z.string().min(1),
  recommended_monthly_extra: z.number().min(0).default(0),
  recommended_lump_sum: z.number().min(0).default(0),
  recommended_lump_sum_month: z.number().int().min(1).max(60).default(3),
  recommended_lump_sum_frequency: z.enum(["one_time", "quarterly", "semi_annual", "annual"]).default("quarterly"),
  recommended_profit_allocation_pct: z.number().min(0).max(60).default(15),
  working_capital_safety_status: z.enum(["safe", "caution", "insufficient_reserve"]).default("safe"),
  working_capital_note: z.string().min(1),
  sources_of_extra_funds: z
    .array(
      z.object({
        source: z.string().min(1),
        estimated_impact: z.string().min(1),
        how_to_execute: z.string().min(1),
      }),
    )
    .default([]),
  prepayment_timing_advice: z.string().min(1),
  multi_loan_priority: z
    .array(
      z.object({
        lender_name: z.string().min(1),
        priority_rank: z.number().int().min(1),
        reason: z.string().min(1),
      }),
    )
    .default([]),
  action_plan: z
    .array(
      z.object({
        milestone: z.string().min(1),
        timeline: z.string().min(1),
        detail: z.string().min(1),
      }),
    )
    .default([]),
  evidence_used: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
  unknowns: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  disclaimer: z.string().min(1),
});

export type DeterministicProjection = {
  baselineMonths: number;
  acceleratedMonths: number;
  monthsSaved: number;
  baselineInterest: number;
  acceleratedInterest: number;
  interestSaved: number;
  estPenalty: number;
  netSavings: number;
  payoffDate: string | null;
  baselinePayoffDate: string | null;
};

export type LoanStrategyAiReport = z.infer<typeof RawLoanStrategyReportSchema> & {
  projected: DeterministicProjection;
  generated_at: string;
  model_provider: string;
  model_name: string;
  prompt_version: string;
  usage: { promptTokens: number; outputTokens: number; totalTokens: number };
  latency_ms: number;
};

export type LoanSnapshot = {
  id: string;
  lender_name: string;
  loan_type: string | null;
  principal: number;
  annual_rate: number;
  tenure_months: number;
  start_date: string;
  emi: number;
  prepayment_penalty_pct: number;
  working_capital_reserve: number;
  profit_allocation_pct: number;
  currency: string;
  status: string;
  notes: string | null;
};

function stripCodeFences(raw: string): string {
  const t = raw.trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1].trim() : t;
}

export function computeStrategyProjection(params: {
  outstanding: number;
  annualRatePct: number;
  tenureMonths: number;
  startDate: string;
  emi: number;
  prepaymentPenaltyPct: number;
  monthlyExtra: number;
  lumpSumAmount: number;
  lumpSumMonth: number;
  lumpSumFrequency: LumpSumFrequency;
}): DeterministicProjection {
  const baseRows = buildSchedule({
    principal: params.outstanding,
    annualRatePct: params.annualRatePct,
    tenureMonths: params.tenureMonths,
    startDate: params.startDate,
    emi: params.emi,
  });
  const lumpSums = expandRecurringLumpSums(
    params.lumpSumAmount,
    params.lumpSumMonth,
    params.lumpSumFrequency,
    Math.max(params.tenureMonths * 2, 120),
  );
  const accelRows = buildSchedule({
    principal: params.outstanding,
    annualRatePct: params.annualRatePct,
    tenureMonths: params.tenureMonths,
    startDate: params.startDate,
    emi: params.emi,
    monthlyExtra: params.monthlyExtra,
    lumpSums,
  });
  const baseSum = summarise(baseRows);
  const accelSum = summarise(accelRows);
  const interestSaved = Math.max(0, baseSum.totalInterest - accelSum.totalInterest);
  const totalExtra = accelRows.reduce((s, r) => s + r.extra, 0);
  const estPenalty = Number(((totalExtra * params.prepaymentPenaltyPct) / 100).toFixed(2));
  const netSavings = Number((interestSaved - estPenalty).toFixed(2));

  return {
    baselineMonths: baseSum.months,
    acceleratedMonths: accelSum.months,
    monthsSaved: Math.max(0, baseSum.months - accelSum.months),
    baselineInterest: baseSum.totalInterest,
    acceleratedInterest: accelSum.totalInterest,
    interestSaved: Number(interestSaved.toFixed(2)),
    estPenalty,
    netSavings,
    payoffDate: accelSum.payoffDate,
    baselinePayoffDate: baseSum.payoffDate,
  };
}

function buildLoanStrategySystemPrompt(locale: "en" | "hi"): string {
  const langRule =
    locale === "hi"
      ? "Write all human-readable explanations, titles, sources, milestones, notes, and disclaimer in clear Hindi (Devanagari script), while keeping JSON keys and enum literals strictly in English."
      : "Write all human-readable values in clear, practical English for Indian MSME founders.";

  return [
    "You are the Thryeve OS Loan Repayment & Working-Capital Strategy Architect.",
    "STRICT TRUTH & SAFETY RULES:",
    "1. NEVER recommend a prepayment amount that drains liquidity below the borrower's `working_capital_reserve`. If recorded cash flow is negative, missing, or below the reserve, set `verdict` to `protect_reserve_first` or `optimize_cashflow_first` and keep `recommended_monthly_extra` conservative (or 0 until reserve is rebuilt).",
    "2. Ground `evidence_used` strictly in the real loan, payment transactions, and cash-flow numbers provided. If cash flow entries are empty, note that clearly in `unknowns`.",
    "3. Account for `prepayment_penalty_pct` and lender notes (lock-in periods, floating vs fixed rate). Never promise bank acceptance or give regulated financial/tax advice.",
    "4. Round recommended rupee amounts cleanly (e.g. nearest 500 or 1000) and keep `recommended_monthly_extra` realistic relative to EMI and surplus.",
    "5. Output ONLY valid raw JSON matching the exact schema below (no markdown fences).",
    langRule,
    `Required JSON schema:
{
  "strategy_name": "short actionable plan name",
  "strategy_type": "monthly_surplus" | "quarterly_lump_sum" | "annual_bonus" | "avalanche" | "snowball" | "hybrid",
  "verdict": "safe_to_accelerate" | "protect_reserve_first" | "optimize_cashflow_first",
  "executive_summary": "2-4 sentence clear strategy summary citing real balance, rate & reserve",
  "recommended_monthly_extra": number (>= 0),
  "recommended_lump_sum": number (>= 0),
  "recommended_lump_sum_month": integer 1..24,
  "recommended_lump_sum_frequency": "one_time" | "quarterly" | "semi_annual" | "annual",
  "recommended_profit_allocation_pct": number 0..60,
  "working_capital_safety_status": "safe" | "caution" | "insufficient_reserve",
  "working_capital_note": "how this plan protects working capital reserve",
  "sources_of_extra_funds": [
    { "source": "e.g. Monthly profit surplus / Seasonal peak / Supplier savings / Inventory turnover", "estimated_impact": "qualitative or grounded estimate", "how_to_execute": "practical step" }
  ],
  "prepayment_timing_advice": "specific timing guidance considering penalty %, EMI cycle & cash-flow cushion",
  "multi_loan_priority": [
    { "lender_name": "string", "priority_rank": 1, "reason": "avalanche / rate / balance rationale" }
  ],
  "action_plan": [
    { "milestone": "action title", "timeline": "e.g. Month 1 / Quarterly / Before Festive Peak", "detail": "concrete execution step" }
  ],
  "evidence_used": ["exact real facts from provided loan, payment history & cash flow"],
  "assumptions": ["assumptions made"],
  "unknowns": ["missing data such as unlogged expenses or bank lock-in terms"],
  "risks": ["liquidity, penalty, or rate-reset risks"],
  "disclaimer": "explicit planning-only non-advisory disclaimer"
}`,
  ].join("\n\n");
}

type GeminiRes = {
  error?: { code?: number; message?: string };
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
};

export async function generateAiLoanStrategy(params: {
  targetLoan: LoanSnapshot;
  allActiveLoans: LoanSnapshot[];
  loanTxns: Txn[];
  cashflowSummary: {
    entryCount: number;
    totalInflow: number;
    totalOutflow: number;
    netCashflow: number;
    avgMonthlyNet: number | null;
  };
  request: LoanStrategyRequestInput;
  env?: NodeJS.ProcessEnv;
}): Promise<LoanStrategyAiReport> {
  const env = params.env ?? process.env;
  const status = getAiGatewayStatus(env);
  if (!status.configured || !env.AI_API_KEY?.trim()) {
    throw new AiGatewayError("Gemini AI Gateway is not configured on this server (missing AI_API_KEY).", 503, "NOT_CONFIGURED");
  }

  const loan = params.targetLoan;
  const emi = loan.emi > 0 ? loan.emi : calcEmi(loan.principal, loan.annual_rate, loan.tenure_months);
  const replay = outstandingFromPayments(loan.principal, loan.annual_rate, loan.start_date, params.loanTxns);
  const simPrincipal = replay.outstanding > 0 ? replay.outstanding : loan.principal;
  const simStart = params.loanTxns.length > 0 ? new Date().toISOString().slice(0, 10) : loan.start_date;

  // Compute reference baseline so Gemini has exact numbers
  const baselineProj = computeStrategyProjection({
    outstanding: simPrincipal,
    annualRatePct: loan.annual_rate,
    tenureMonths: loan.tenure_months,
    startDate: simStart,
    emi,
    prepaymentPenaltyPct: loan.prepayment_penalty_pct,
    monthlyExtra: 0,
    lumpSumAmount: 0,
    lumpSumMonth: 3,
    lumpSumFrequency: "one_time",
  });

  const payload = redactPii(
    JSON.stringify(
      {
        target_loan: {
          ...loan,
          effective_emi: emi,
          replayed_outstanding: simPrincipal,
          principal_repaid_so_far: replay.principalPaid,
          interest_paid_so_far: replay.interestPaid,
          payments_logged: params.loanTxns.length,
          baseline_remaining_months: baselineProj.baselineMonths,
          baseline_remaining_interest: baselineProj.baselineInterest,
        },
        all_active_loans_in_workspace: params.allActiveLoans.map((l) => ({
          lender_name: l.lender_name,
          loan_type: l.loan_type,
          principal: l.principal,
          annual_rate: l.annual_rate,
          tenure_months: l.tenure_months,
          prepayment_penalty_pct: l.prepayment_penalty_pct,
        })),
        recorded_cashflow: params.cashflowSummary,
        user_preferences: {
          goal: params.request.goal || "Repay this business loan faster while keeping working capital safe.",
          preferred_approach: params.request.preferredApproach,
          user_estimated_monthly_surplus: params.request.estimatedMonthlySurplus ?? null,
          user_seasonal_surplus: params.request.seasonalSurplus ?? null,
        },
      },
      null,
      2,
    ),
  ).slice(0, 16000);

  const systemPrompt = buildLoanStrategySystemPrompt(params.request.locale);
  const modelsToTry = Array.from(new Set([status.defaultModel, status.fallbackModel, "gemini-3.1-flash-lite"].filter(Boolean)));
  const started = Date.now();
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.AI_API_KEY.trim())}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: payload }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.3,
            maxOutputTokens: 3072,
            thinkingConfig: { thinkingLevel: "MINIMAL" },
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as GeminiRes;
      if (!res.ok || json.error) {
        const msg = json.error?.message || `Gemini API returned HTTP ${res.status}`;
        const err = new AiGatewayError(msg, res.status, res.status === 503 ? "MODEL_UNAVAILABLE" : "UPSTREAM_ERROR");
        if ([503, 429, 404, 504].includes(res.status)) {
          lastErr = err;
          continue;
        }
        throw err;
      }

      const rawText = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
      if (!rawText) throw new AiGatewayError("Empty Gemini response", 502, "EMPTY_RESPONSE");

      const parsed = RawLoanStrategyReportSchema.parse(JSON.parse(stripCodeFences(rawText)));

      // Always recompute exact paise-safe schedule from Gemini's recommended amounts!
      const projected = computeStrategyProjection({
        outstanding: simPrincipal,
        annualRatePct: loan.annual_rate,
        tenureMonths: loan.tenure_months,
        startDate: simStart,
        emi,
        prepaymentPenaltyPct: loan.prepayment_penalty_pct,
        monthlyExtra: parsed.recommended_monthly_extra,
        lumpSumAmount: parsed.recommended_lump_sum,
        lumpSumMonth: parsed.recommended_lump_sum_month,
        lumpSumFrequency: parsed.recommended_lump_sum_frequency,
      });

      return {
        ...parsed,
        projected,
        generated_at: new Date().toISOString(),
        model_provider: status.provider,
        model_name: model,
        prompt_version: `${AI_PROMPT_VERSION}-repay-strategy`,
        usage: {
          promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
          totalTokens: json.usageMetadata?.totalTokenCount ?? 0,
        },
        latency_ms: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        lastErr = new AiGatewayError("Gemini strategy analysis timed out.", 504, "TIMEOUT");
        continue;
      }
      if (err instanceof AiGatewayError && [503, 429, 404, 504].includes(err.status)) {
        lastErr = err;
        continue;
      }
      if (err instanceof SyntaxError || err instanceof z.ZodError) {
        throw new AiGatewayError("AI strategy output failed validation. Please retry.", 502, "INVALID_OUTPUT");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastErr instanceof AiGatewayError) throw lastErr;
  throw new AiGatewayError("All configured Gemini models failed to respond.", 503, "ALL_MODELS_FAILED");
}
