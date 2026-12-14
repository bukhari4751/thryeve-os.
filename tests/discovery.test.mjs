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

const { runSixStepDiscoveryAnalysis, SixStepDiscoveryInputSchema } = await import("../src/lib/discovery-engine.ts");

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

test("SixStepDiscoveryInputSchema validates full 6-step intake", () => {
  const parsed = SixStepDiscoveryInputSchema.parse({
    tenantId: "11111111-1111-4111-8111-111111111111",
    ideaTitle: "Women's Ethnic Boutique",
    category: "Clothing & Apparel",
    skills: ["retail sales", "styling"],
    experienceYears: 3,
    commitmentType: "full_time",
    hoursPerWeek: 48,
    riskTolerance: "medium",
    incomeGoalMonthly: 100000,
    timelineMonths: 3,
    cityLocality: "Bathindi, Jammu",
    geoCode: "IN",
    catchmentType: "Residential Neighborhood",
    keywords: ["ethnic wear", "ladies kurti"],
    timeframe: "today 12-m",
    investmentMin: 600000,
    investmentMax: 1000000,
    fundingSource: "mixed",
    unitSellingPrice: 1500,
    unitProductCost: 800,
    unitMarketingCost: 150,
    unitOtherCost: 50,
    estMonthlyRevenue: 350000,
    estMonthlyCost: 240000,
    competitors: [{ name: "Local Fashion Store", pricePoint: "₹900-₹2500", rating: 4.1, strengths: "Good stock", weaknesses: "No online trial" }],
    customerPainPoints: "Limited modern fits and no local WhatsApp catalogue",
    differentiation: "Curated boutique sizing with local trial and WhatsApp pre-orders",
    targetSegment: "Women 22-42 in Jammu",
    offerSummary: "First 50 waitlist members get free styling session",
    targetConversionPct: 5,
    minSampleVisitors: 100,
    pilotBudget: 5000,
    locale: "en",
  });
  assert.equal(parsed.keywords.length, 2);
});

test("LIVE 6-Step Discovery runs real SerpApi Google Trends + real Gemini AI end-to-end", async () => {
  const env = loadLocalEnv();
  assert.ok(env.SERPAPI_API_KEY, "SERPAPI_API_KEY must exist in .env.local");
  assert.ok(env.AI_API_KEY, "AI_API_KEY must exist in .env.local");

  const input = SixStepDiscoveryInputSchema.parse({
    tenantId: "11111111-1111-4111-8111-111111111111",
    ideaTitle: "Women's Ethnic Boutique",
    category: "Clothing & Apparel",
    skills: ["retail", "fashion curation"],
    experienceYears: 3,
    commitmentType: "full_time",
    hoursPerWeek: 48,
    riskTolerance: "medium",
    incomeGoalMonthly: 100000,
    timelineMonths: 3,
    cityLocality: "Bathindi, Jammu",
    geoCode: "IN",
    catchmentType: "Residential Neighborhood",
    keywords: ["ethnic wear", "ladies kurti"],
    timeframe: "today 12-m",
    investmentMin: 600000,
    investmentMax: 1000000,
    fundingSource: "mixed",
    unitSellingPrice: 1500,
    unitProductCost: 800,
    unitMarketingCost: 150,
    unitOtherCost: 50,
    estMonthlyRevenue: 350000,
    estMonthlyCost: 240000,
    competitors: [{ name: "Jammu Style Plaza", pricePoint: "₹900-₹2500", rating: 4.1, strengths: "Location", weaknesses: "No online pre-booking" }],
    customerPainPoints: "Hard to find curated modern ethnic wear locally",
    differentiation: "Curated sizing + WhatsApp catalogue + local trial",
    targetSegment: "Women 22-42 in Jammu",
    offerSummary: "Launch collection pre-order waitlist",
    targetConversionPct: 5,
    minSampleVisitors: 100,
    pilotBudget: 5000,
    locale: "en",
  });

  const { trends, report } = await runSixStepDiscoveryAnalysis(input, {}, env);
  assert.ok(trends && trends.points.length > 10, "Live SerpApi Trends should return timeline points");
  assert.ok(report.recommended_opportunities.length >= 1, "Gemini should return tailored opportunities");
  assert.ok(report.validation_blueprint.hypothesis.length > 10, "Gemini should return validation hypothesis");
  assert.ok(report.roadmap_90d.length >= 2, "Gemini should return phased 90-day roadmap");
  console.log(
    `  ↳ LIVE 6-Step OK: trends=${trends.points.length}pts (${trends.summaries.map((s) => `${s.query}:avg=${s.average}`).join(", ")}) | ai=${report.model_name} (${report.usage.totalTokens} tokens, verdict=${report.verdict}, score=${report.overall_readiness_score})`,
  );
});
