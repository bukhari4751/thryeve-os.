import fs from "node:fs";
import path from "node:path";
import module from "node:module";
import { pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

// Resolve Next.js "@/..." alias for direct Node.js test execution
module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(process.cwd(), "src", `${specifier.slice(2)}.ts`);
      if (fs.existsSync(target)) {
        return { url: pathToFileURL(target).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { calcEmi, expandRecurringLumpSums } = await import("../src/lib/finance.ts");
const { computeStrategyProjection, generateAiLoanStrategy, LoanStrategyRequestSchema } = await import(
  "../src/lib/loan-strategy-engine.ts"
);

function loadLocalEnv() {
  const envFile = path.join(process.cwd(), ".env.local");
  const env = { ...process.env };
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2];
    }
  }
  return env;
}

test("expandRecurringLumpSums expands one-time, quarterly, semi-annual, and annual schedules accurately", () => {
  assert.deepEqual(expandRecurringLumpSums(0, 3, "quarterly", 24), {});
  assert.deepEqual(expandRecurringLumpSums(50000, 4, "one_time", 24), { 4: 50000 });
  assert.deepEqual(expandRecurringLumpSums(25000, 3, "quarterly", 12), {
    3: 25000,
    6: 25000,
    9: 25000,
    12: 25000,
  });
  assert.deepEqual(expandRecurringLumpSums(50000, 6, "semi_annual", 18), {
    6: 50000,
    12: 50000,
    18: 50000,
  });
  assert.deepEqual(expandRecurringLumpSums(200000, 12, "annual", 36), {
    12: 200000,
    24: 200000,
    36: 200000,
  });
});

test("computeStrategyProjection accurately reproduces ₹10L @ 11% annual prepayment & penalty math", () => {
  const emi = calcEmi(1000000, 11, 60);
  assert.ok(emi > 21700 && emi < 21750, `Expected EMI ~₹21,742, got ${emi}`);

  const annualProj = computeStrategyProjection({
    outstanding: 1000000,
    annualRatePct: 11,
    tenureMonths: 60,
    startDate: "2026-01-05",
    emi,
    prepaymentPenaltyPct: 0,
    monthlyExtra: 0,
    lumpSumAmount: 200000,
    lumpSumMonth: 12,
    lumpSumFrequency: "annual",
  });

  assert.equal(annualProj.baselineMonths, 60);
  assert.ok(annualProj.acceleratedMonths <= 44, `Expected accelerated tenure <= 44 mo, got ${annualProj.acceleratedMonths}`);
  assert.ok(annualProj.monthsSaved >= 16, `Expected >= 16 months saved, got ${annualProj.monthsSaved}`);
  assert.ok(annualProj.interestSaved > 80000, `Expected > ₹80,000 interest saved, got ${annualProj.interestSaved}`);
  assert.equal(annualProj.estPenalty, 0);
  assert.equal(annualProj.netSavings, annualProj.interestSaved);

  const penaltyProj = computeStrategyProjection({
    outstanding: 1000000,
    annualRatePct: 11,
    tenureMonths: 60,
    startDate: "2026-01-05",
    emi,
    prepaymentPenaltyPct: 2,
    monthlyExtra: 5000,
    lumpSumAmount: 0,
    lumpSumMonth: 3,
    lumpSumFrequency: "one_time",
  });

  assert.ok(penaltyProj.estPenalty > 0, "Expected non-zero prepayment penalty when penalty_pct = 2%");
  assert.equal(Number((penaltyProj.interestSaved - penaltyProj.estPenalty).toFixed(2)), penaltyProj.netSavings);
});

test("LIVE Gemini AI Loan Repayment Strategy generates validated strategy with exact deterministic projection", async () => {
  const env = loadLocalEnv();
  assert.ok(env.AI_API_KEY, "AI_API_KEY must exist in .env.local");

  const loanId = "22222222-2222-4222-8222-222222222222";
  const tenantId = "11111111-1111-4111-8111-111111111111";

  const request = LoanStrategyRequestSchema.parse({
    tenantId,
    loanId,
    locale: "en",
    goal: "Close this Mudra loan at least 12 months early while keeping ₹1,50,000 working capital reserve intact.",
    preferredApproach: "hybrid",
    estimatedMonthlySurplus: 18000,
    seasonalSurplus: 75000,
  });

  const targetLoan = {
    id: loanId,
    lender_name: "SBI Mudra Tarun",
    loan_type: "term_loan",
    principal: 1000000,
    annual_rate: 11,
    tenure_months: 60,
    start_date: "2026-01-05",
    emi: calcEmi(1000000, 11, 60),
    prepayment_penalty_pct: 1,
    working_capital_reserve: 150000,
    profit_allocation_pct: 20,
    currency: "INR",
    status: "active",
    notes: "Floating rate MSME term loan",
  };

  const report = await generateAiLoanStrategy({
    targetLoan,
    allActiveLoans: [
      targetLoan,
      {
        ...targetLoan,
        id: "33333333-3333-4333-8333-333333333333",
        lender_name: "HDFC Working Capital OD",
        loan_type: "working_capital",
        principal: 300000,
        annual_rate: 13.5,
        tenure_months: 36,
      },
    ],
    loanTxns: [],
    cashflowSummary: {
      entryCount: 6,
      totalInflow: 1800000,
      totalOutflow: 1450000,
      netCashflow: 350000,
      avgMonthlyNet: 58333,
    },
    request,
    env,
  });

  assert.ok(report.strategy_name.length >= 2, "Expected strategy name");
  assert.ok(report.executive_summary.length > 20, "Expected executive summary");
  assert.ok(report.sources_of_extra_funds.length >= 1, "Expected extra fund sources");
  assert.ok(report.action_plan.length >= 1, "Expected action plan milestones");
  assert.ok(report.disclaimer.length > 10, "Expected planning-only disclaimer");
  assert.ok(report.projected.baselineMonths > 0, "Expected deterministic baseline projection");
  console.log(
    `  ↳ LIVE AI Loan Strategy OK: model=${report.model_name} (${report.usage.totalTokens} tokens) | "${report.strategy_name}" | verdict=${report.verdict} | extra=₹${report.recommended_monthly_extra}/mo + ₹${report.recommended_lump_sum} (${report.recommended_lump_sum_frequency}) | saves ${report.projected.monthsSaved}mo & ₹${report.projected.netSavings}`,
  );
});
