import test from "node:test";
import assert from "node:assert/strict";
import { buildSchedule, calcEmi, outstandingFromPayments, summarise } from "../src/lib/finance.ts";
import { scoreOpportunity } from "../src/lib/scoring.ts";

test("calcEmi handles standard reducing balance and 0% interest", () => {
  const emi = calcEmi(500000, 12, 36);
  assert.equal(emi, 16607.15);

  const zeroInterest = calcEmi(120000, 0, 12);
  assert.equal(zeroInterest, 10000);
});

test("buildSchedule amortizes to zero and prepayment saves interest and months", () => {
  const base = buildSchedule({
    principal: 500000,
    annualRatePct: 12,
    tenureMonths: 36,
    startDate: "2026-01-01",
  });
  assert.equal(base.at(-1)?.closing, 0);
  const baseSum = summarise(base);
  assert.equal(baseSum.months, 36);

  const accel = buildSchedule({
    principal: 500000,
    annualRatePct: 12,
    tenureMonths: 36,
    startDate: "2026-01-01",
    monthlyExtra: 5000,
    lumpSums: { 6: 50000 },
  });
  assert.equal(accel.at(-1)?.closing, 0);
  const accelSum = summarise(accel);
  assert.ok(accelSum.months < baseSum.months, "Prepayment must shorten tenure");
  assert.ok(accelSum.totalInterest < baseSum.totalInterest, "Prepayment must save interest");
});

test("outstandingFromPayments replays actual irregular payments accurately", () => {
  const res = outstandingFromPayments(
    100000,
    12,
    "2026-01-01",
    [
      { paid_on: "2026-02-05", amount: 10000, kind: "emi" },
      { paid_on: "2026-03-05", amount: 25000, kind: "prepayment" },
    ],
    new Date("2026-04-01T00:00:00Z"),
  );
  assert.ok(res.principalPaid > 30000);
  assert.ok(res.outstanding < 70000);
  assert.ok(res.interestPaid > 0);
});

test("scoreOpportunity computes explainable score, confidence and budget penalty", () => {
  const full = scoreOpportunity(
    {
      demand_score: 8,
      competition_score: 3,
      skill_fit: 9,
      risk_score: 3,
      est_investment: 300000,
      est_monthly_revenue: 150000,
      est_monthly_cost: 90000,
    },
    500000,
  );
  assert.equal(full.confidence, "high");
  assert.ok(full.score !== null && full.score >= 70);

  const overBudget = scoreOpportunity(
    {
      demand_score: 8,
      competition_score: 3,
      skill_fit: 9,
      risk_score: 3,
      est_investment: 900000,
      est_monthly_revenue: 150000,
      est_monthly_cost: 90000,
    },
    500000,
  );
  assert.ok((overBudget.score ?? 0) < (full.score ?? 0), "Exceeding budget max must lower unit economics factor");

  const partial = scoreOpportunity({
    demand_score: 7,
    competition_score: null,
    skill_fit: null,
    risk_score: null,
    est_investment: null,
    est_monthly_revenue: null,
    est_monthly_cost: null,
  });
  assert.equal(partial.confidence, "low");
  assert.equal(partial.score, 70);
});
