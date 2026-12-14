/** Explainable opportunity scoring. Weights are visible to the user. */
export type OpportunityInput = {
  demand_score: number | null;
  competition_score: number | null;
  skill_fit: number | null;
  risk_score: number | null;
  est_investment: number | string | null;
  est_monthly_revenue: number | string | null;
  est_monthly_cost: number | string | null;
};

export const SCORE_WEIGHTS = {
  demand: 0.3,
  competition: 0.15,
  skill: 0.2,
  risk: 0.15,
  economics: 0.2,
} as const;

export function scoreOpportunity(o: OpportunityInput, budgetMax?: number | null) {
  const factors: { label: string; value: number | null; weight: number; note: string }[] = [];
  const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

  factors.push({ label: "Demand evidence", value: n(o.demand_score), weight: SCORE_WEIGHTS.demand, note: "Higher = stronger observed demand" });
  const comp = n(o.competition_score);
  factors.push({ label: "Competitive room", value: comp === null ? null : 10 - comp, weight: SCORE_WEIGHTS.competition, note: "Inverse of competition intensity" });
  factors.push({ label: "Skill fit", value: n(o.skill_fit), weight: SCORE_WEIGHTS.skill, note: "Match with your skills and experience" });
  const risk = n(o.risk_score);
  factors.push({ label: "Risk (inverted)", value: risk === null ? null : 10 - risk, weight: SCORE_WEIGHTS.risk, note: "Lower risk scores higher" });

  const rev = n(o.est_monthly_revenue);
  const cost = n(o.est_monthly_cost);
  const inv = n(o.est_investment);
  let econ: number | null = null;
  let econNote = "Needs revenue, cost and investment estimates";
  if (rev !== null && cost !== null && inv !== null && inv > 0) {
    const profit = rev - cost;
    const paybackMonths = profit > 0 ? inv / profit : Infinity;
    econ = profit <= 0 ? 0 : Math.max(0, Math.min(10, 10 - (paybackMonths - 6) / 3));
    econNote = profit > 0 ? `Est. payback ≈ ${paybackMonths.toFixed(1)} months` : "Estimated monthly loss";
    if (budgetMax && inv > budgetMax) {
      econ = Math.max(0, econ - 3);
      econNote += " · exceeds your budget";
    }
  }
  factors.push({ label: "Unit economics", value: econ, weight: SCORE_WEIGHTS.economics, note: econNote });

  const known = factors.filter((f) => f.value !== null);
  const weightSum = known.reduce((s, f) => s + f.weight, 0);
  const score = weightSum ? (known.reduce((s, f) => s + (f.value as number) * f.weight, 0) / weightSum) * 10 : null;
  const completeness = known.length / factors.length;
  const confidence = completeness >= 0.99 ? "high" : completeness >= 0.6 ? "medium" : "low";
  return { score: score === null ? null : Math.round(score), factors, confidence, completeness };
}
