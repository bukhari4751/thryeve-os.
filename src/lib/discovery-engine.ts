import { z } from "zod";
import { AI_PROMPT_VERSION, AiGatewayError, getAiGatewayStatus, redactPii } from "@/lib/ai-gateway";
import { fetchGoogleTrends, type TrendsResult } from "@/lib/trends-provider";

export const CompetitorInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  pricePoint: z.string().trim().max(80).optional().default(""),
  rating: z.number().min(0).max(5).nullable().optional(),
  strengths: z.string().trim().max(300).optional().default(""),
  weaknesses: z.string().trim().max(300).optional().default(""),
});

export const SixStepDiscoveryInputSchema = z.object({
  tenantId: z.string().uuid(),
  businessId: z.string().uuid().nullable().optional(),
  locale: z.enum(["en", "hi"]).default("en"),
  // Step 1: Entrepreneur Profile & Background
  ideaTitle: z.string().trim().min(2, "Enter a business idea or sector title").max(160),
  category: z.string().trim().min(1, "Select a business category").max(80),
  skills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  experienceYears: z.number().min(0).max(60).nullable().optional(),
  commitmentType: z.enum(["full_time", "part_time", "weekend"]).default("full_time"),
  hoursPerWeek: z.number().min(1).max(112).nullable().optional(),
  riskTolerance: z.enum(["low", "medium", "high"]).default("medium"),
  incomeGoalMonthly: z.number().min(0).nullable().optional(),
  timelineMonths: z.number().min(1).max(60).nullable().optional(),
  businessGoal: z.string().trim().max(120).optional().default("Start a new business"),
  // Step 2: Location, Catchment & Live Trends Keywords
  cityLocality: z.string().trim().min(2, "Enter your target city or locality").max(160),
  geoCode: z
    .string()
    .trim()
    .max(10)
    .regex(/^[A-Za-z0-9-]*$/)
    .default("IN"),
  catchmentType: z.string().trim().max(80).optional().default("Urban Neighborhood"),
  audienceNotes: z.string().trim().max(600).optional().default(""),
  keywords: z
    .array(z.string().trim().min(1).max(60))
    .min(1, "Provide at least 1 keyword for live Google Trends check")
    .max(5, "Up to 5 keywords supported by Google Trends"),
  timeframe: z.enum(["now 7-d", "today 1-m", "today 3-m", "today 12-m", "today 5-y"]).default("today 12-m"),
  // Step 3: Investment Capacity & Unit Economics
  investmentMin: z.number().min(0).nullable().optional(),
  investmentMax: z.number().min(0).nullable().optional(),
  fundingSource: z.enum(["self_funded", "bank_loan", "govt_scheme", "mixed"]).default("mixed"),
  unitSellingPrice: z.number().min(0).nullable().optional(),
  unitProductCost: z.number().min(0).nullable().optional(),
  unitMarketingCost: z.number().min(0).nullable().optional(),
  unitOtherCost: z.number().min(0).nullable().optional(),
  estMonthlyRevenue: z.number().min(0).nullable().optional(),
  estMonthlyCost: z.number().min(0).nullable().optional(),
  assets: z.string().trim().max(400).optional().default(""),
  supplierRelationships: z.string().trim().max(400).optional().default(""),
  // Step 4: Competitors & Customer Pain Points
  competitors: z.array(CompetitorInputSchema).max(6).default([]),
  customerPainPoints: z.string().trim().max(700).optional().default(""),
  differentiation: z.string().trim().max(500).optional().default(""),
  // Step 5: Validation Offer & Pre-Launch Test Design
  targetSegment: z.string().trim().max(240).optional().default(""),
  offerSummary: z.string().trim().max(500).optional().default(""),
  testMethod: z.string().trim().max(120).optional().default("Pre-launch test landing page + waitlist"),
  targetConversionPct: z.number().min(0.1).max(100).default(5),
  minSampleVisitors: z.number().min(10).max(100000).default(100),
  pilotBudget: z.number().min(0).nullable().optional(),
});

export type SixStepDiscoveryInput = z.infer<typeof SixStepDiscoveryInputSchema>;

const RawDiscoveryReportSchema = z.object({
  verdict: z.enum(["proceed_to_validation", "refine_and_retest", "reconsider"]).default("proceed_to_validation"),
  verdict_headline: z.string().min(1),
  executive_summary: z.string().min(1),
  overall_readiness_score: z.number().min(0).max(100),
  confidence: z.enum(["low", "medium", "high"]).default("medium"),
  trends_interpretation: z.object({
    momentum: z.enum(["rising", "steady", "seasonal", "declining", "insufficient_data"]).default("steady"),
    summary: z.string().min(1),
    peak_insight: z.string().default(""),
    caveats: z.string().min(1),
  }),
  recommended_opportunities: z
    .array(
      z.object({
        title: z.string().min(1),
        category: z.string().default("General"),
        fit_reason: z.string().min(1),
        est_investment: z.number().min(0).nullable().optional(),
        est_monthly_revenue: z.number().min(0).nullable().optional(),
        est_monthly_cost: z.number().min(0).nullable().optional(),
        demand_score: z.number().min(0).max(10).default(6),
        competition_score: z.number().min(0).max(10).default(5),
        skill_fit: z.number().min(0).max(10).default(7),
        risk_score: z.number().min(0).max(10).default(5),
        key_differentiator: z.string().default(""),
      }),
    )
    .min(1)
    .max(4),
  validation_blueprint: z.object({
    experiment_name: z.string().min(1),
    hypothesis: z.string().min(1),
    offer: z.string().min(1),
    landing_headline: z.string().min(1),
    landing_subtext: z.string().min(1),
    cta_label: z.string().default("Join Early Access"),
    recommended_channels: z.array(z.string()).default([]),
    suggested_pilot_budget: z.string().default(""),
    success_threshold_pct: z.number().min(0.5).max(100).default(5),
    min_sample: z.number().min(20).max(50000).default(100),
    go_criteria: z.string().min(1),
    improve_criteria: z.string().min(1),
    stop_criteria: z.string().min(1),
  }),
  unit_economics_review: z.object({
    verdict: z.string().min(1),
    contribution_margin_notes: z.string().min(1),
    break_even_notes: z.string().min(1),
    capital_risk_flags: z.array(z.string()).default([]),
  }),
  loan_and_funding_guidance: z.object({
    readiness_summary: z.string().min(1),
    priority_documents: z.array(z.string()).default([]),
    scheme_categories_to_verify: z.array(z.string()).default([]),
    disclaimer: z.string().min(1),
  }),
  government_schemes_and_subsidies: z
    .object({
      summary: z.string().min(1),
      estimated_subsidy_impact: z.string().default(""),
      eligible_schemes: z
        .array(
          z.object({
            scheme_code: z.string().default(""),
            scheme_name: z.string().min(1),
            authority: z.string().default(""),
            level: z.enum(["central", "state", "bank_credit"]).default("central"),
            benefit_type: z
              .enum(["subsidy", "loan", "credit_guarantee", "grant", "tax_and_registration"])
              .default("subsidy"),
            subsidy_or_benefit: z.string().min(1),
            max_loan_or_grant: z.string().default(""),
            why_eligible: z.string().min(1),
            required_documents: z.array(z.string()).default([]),
            application_steps: z.array(z.string()).default([]),
            official_url: z.string().default(""),
          }),
        )
        .default([]),
      registration_benefits: z.array(z.string()).default([]),
      disclaimer: z
        .string()
        .default("Illustrative scheme matches based on official Indian MSME guidelines. Final eligibility, subsidy percentages & sanction depend on the respective government portal and lending bank."),
    })
    .optional(),
  idea_to_launch_benefits: z
    .array(
      z.object({
        stage: z.string().min(1),
        benefit_headline: z.string().min(1),
        action_to_take: z.string().min(1),
      }),
    )
    .default([]),
  roadmap_90d: z
    .array(
      z.object({
        phase: z.string().min(1),
        horizon_days: z.union([z.literal(30), z.literal(60), z.literal(90)]).default(30),
        focus: z.string().min(1),
        tasks: z.array(z.string().min(1)).default([]),
      }),
    )
    .default([]),
  evidence_used: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
  unknowns: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  next_actions: z.array(z.string()).default([]),
});

export type DiscoveryAnalysisReport = z.infer<typeof RawDiscoveryReportSchema> & {
  generated_at: string;
  model_provider: string;
  model_name: string;
  prompt_version: string;
  usage: { promptTokens: number; outputTokens: number; totalTokens: number };
  latency_ms: number;
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function buildDiscoverySystemPrompt(locale: "en" | "hi"): string {
  const langRule =
    locale === "hi"
      ? "Write all human-readable narrative values in clear Hindi (Devanagari script), while keeping JSON keys and enum literals strictly in English."
      : "Write all human-readable values in clear, actionable English suited to Indian MSMEs and entrepreneurs.";

  return [
    "You are the Thryeve OS Principal Business Strategist & Evidence-First Validation Architect.",
    "You are analyzing a founder's 6-STEP INTAKE combined with LIVE GOOGLE TRENDS (SerpApi) data.",
    "STRICT TRUTH & SAFETY RULES:",
    "1. Cite the EXACT Google Trends average, peak, peak date, and latest values provided in the live `google_trends` JSON. NEVER invent trend numbers. If `google_trends` is null or had 0 points, set `trends_interpretation.momentum` to `insufficient_data` and state that truthfully.",
    "2. Remember Google Trends values (0–100) are normalized RELATIVE search interest, NEVER absolute search volume, customer counts, or market size. State this caveat clearly.",
    "3. Evaluate the user's OWN investment range, unit economics, and listed competitors realistically. Flag thin margins, over-budget risk, or unverified pricing assumptions honestly.",
    "4. Never promise guaranteed profit, bank loan approval, or government scheme eligibility. Always label financial projections and subsidy estimates as indicative / subject to official bank & government verification.",
    "5. For `government_schemes_and_subsidies`, pick the 3–6 MOST relevant verified Indian Central/State schemes from `existing_workspace_context.available_govt_schemes_catalog` matching the founder's category, investment size, and geography/state (e.g. include J&K Mission Youth for IN-JK / Jammu / Kashmir, PMFME for food, PMEGP/Mudra/CGTMSE/Udyam/Stand-Up India where relevant). Use ONLY the authentic `code`, `official_url`, and subsidy/loan details from the provided catalog — NEVER invent URLs or fake subsidy percentages.",
    "6. Populate `idea_to_launch_benefits` with 5–6 crisp lifecycle stages showing the concrete founder benefit from Idea → Validation → Govt Schemes & Loan Subsidy → Build & Compliance → Launch & Growth → Faster Loan Repayment.",
    "7. Output ONLY valid raw JSON matching the exact schema below (no markdown fences).",
    langRule,
    `Required JSON schema:
{
  "verdict": "proceed_to_validation" | "refine_and_retest" | "reconsider",
  "verdict_headline": "short crisp headline",
  "executive_summary": "3-4 sentence evidence-backed assessment",
  "overall_readiness_score": 0-100,
  "confidence": "low" | "medium" | "high",
  "trends_interpretation": {
    "momentum": "rising" | "steady" | "seasonal" | "declining" | "insufficient_data",
    "summary": "interpretation referencing real average/peak/latest numbers",
    "peak_insight": "seasonality or peak timing observed",
    "caveats": "explicit reminder that 0-100 is relative search interest, not market size"
  },
  "recommended_opportunities": [
    {
      "title": "concrete business opportunity name (include user's core idea refined + 1-2 strong adjacent variations)",
      "category": "category string",
      "fit_reason": "why it fits their skills, budget, location and observed trend",
      "est_investment": number or null,
      "est_monthly_revenue": number or null,
      "est_monthly_cost": number or null,
      "demand_score": 0-10,
      "competition_score": 0-10,
      "skill_fit": 0-10,
      "risk_score": 0-10,
      "key_differentiator": "how to beat local competitors"
    }
  ],
  "validation_blueprint": {
    "experiment_name": "name for Validation Lab",
    "hypothesis": "clear testable hypothesis",
    "offer": "concrete pre-launch offer",
    "landing_headline": "compelling public test page headline",
    "landing_subtext": "supporting subtext",
    "cta_label": "short button label",
    "recommended_channels": ["channel 1", "channel 2"],
    "suggested_pilot_budget": "realistic small pilot budget note",
    "success_threshold_pct": number,
    "min_sample": number,
    "go_criteria": "clear Go condition",
    "improve_criteria": "clear Improve & Retest condition",
    "stop_criteria": "clear Stop / Pivot condition"
  },
  "unit_economics_review": {
    "verdict": "summary of unit margin & payback realism",
    "contribution_margin_notes": "assessment of selling price vs product/marketing/other costs",
    "break_even_notes": "realistic break-even order volume or months assessment",
    "capital_risk_flags": ["flag 1"]
  },
  "loan_and_funding_guidance": {
    "readiness_summary": "how funding source matches investment capacity",
    "priority_documents": ["doc 1", "doc 2"],
    "scheme_categories_to_verify": ["e.g. Mudra / PMEGP — verify current official eligibility"],
    "disclaimer": "explicit non-guarantee planning disclaimer"
  },
  "government_schemes_and_subsidies": {
    "summary": "clear explanation of how Central/State govt loans, subsidies & MSME registrations reduce capital cost for this specific idea & location",
    "estimated_subsidy_impact": "illustrative potential margin-money subsidy or interest-cost reduction estimate based on the user's budget (clearly marked indicative)",
    "eligible_schemes": [
      {
        "scheme_code": "exact code from catalog e.g. PMEGP, PMMY_MUDRA, CGTMSE, PMFME, JK_MISSION_YOUTH, UDYAM_MSME",
        "scheme_name": "official scheme name",
        "authority": "ministry / implementing agency",
        "level": "central" | "state" | "bank_credit",
        "benefit_type": "subsidy" | "loan" | "credit_guarantee" | "grant" | "tax_and_registration",
        "subsidy_or_benefit": "exact subsidy %, grant, or collateral-free benefit",
        "max_loan_or_grant": "e.g. Up to ₹20 Lakh / ₹50 Lakh",
        "why_eligible": "why this founder's sector, investment range & city match this scheme",
        "required_documents": ["doc 1", "doc 2"],
        "application_steps": ["step 1", "step 2"],
        "official_url": "exact official .gov.in/.in URL from catalog"
      }
    ],
    "registration_benefits": ["Udyam MSME Registration benefit", "FSSAI / GST / Shop Act guidance"],
    "disclaimer": "explicit non-guarantee verification disclaimer"
  },
  "idea_to_launch_benefits": [
    { "stage": "1. Idea & Trends", "benefit_headline": "concrete founder benefit", "action_to_take": "exact next step in Thryeve OS" },
    { "stage": "2. Demand Validation", "benefit_headline": "concrete founder benefit", "action_to_take": "exact next step" },
    { "stage": "3. Govt Schemes & Loan Subsidy", "benefit_headline": "concrete founder benefit", "action_to_take": "exact next step" },
    { "stage": "4. Setup & Launch", "benefit_headline": "concrete founder benefit", "action_to_take": "exact next step" },
    { "stage": "5. Grow & Repay Faster", "benefit_headline": "concrete founder benefit", "action_to_take": "exact next step" }
  ],
  "roadmap_90d": [
    { "phase": "Phase 1 (Days 1–15): Finalize & Validate", "horizon_days": 30, "focus": "string", "tasks": ["task 1", "task 2"] },
    { "phase": "Phase 2 (Days 16–30): Compliance & Setup", "horizon_days": 30, "focus": "string", "tasks": ["task 1", "task 2"] },
    { "phase": "Phase 3 (Days 31–60): Procurement & Launch", "horizon_days": 60, "focus": "string", "tasks": ["task 1", "task 2"] },
    { "phase": "Phase 4 (Days 61–90): Growth & Optimization", "horizon_days": 90, "focus": "string", "tasks": ["task 1", "task 2"] }
  ],
  "evidence_used": ["exact facts from user 6-step inputs and live Google Trends"],
  "assumptions": ["unverified financial/demand assumptions"],
  "unknowns": ["critical gaps to test in Validation Lab"],
  "risks": ["key operational/market/financial risks"],
  "next_actions": ["immediate step 1", "step 2", "step 3"]
}`,
  ].join("\n\n");
}

type GeminiResponse = {
  error?: { code?: number; message?: string };
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
};

export async function runSixStepDiscoveryAnalysis(
  input: SixStepDiscoveryInput,
  workspaceSnapshot: Record<string, unknown>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{
  trends: TrendsResult | null;
  trendsError: string | null;
  report: DiscoveryAnalysisReport;
}> {
  const aiStatus = getAiGatewayStatus(env);
  if (!aiStatus.configured || !env.AI_API_KEY?.trim()) {
    throw new AiGatewayError("Gemini AI Gateway is not configured on this server (missing AI_API_KEY).", 503, "NOT_CONFIGURED");
  }

  // 1. Live Google Trends (SerpApi) fetch for the user's keywords & geo
  let trends: TrendsResult | null = null;
  let trendsError: string | null = null;
  try {
    trends = await fetchGoogleTrends(
      {
        q: input.keywords.join(","),
        geo: input.geoCode,
        date: input.timeframe,
        gprop: "",
      },
      env,
    );
  } catch (err) {
    trendsError = err instanceof Error ? err.message : "Live Google Trends lookup unavailable";
  }

  // Compute deterministic unit-economics numbers to feed truthfully to Gemini
  const sell = input.unitSellingPrice ?? null;
  const variableCost =
    sell !== null
      ? (input.unitProductCost ?? 0) + (input.unitMarketingCost ?? 0) + (input.unitOtherCost ?? 0)
      : null;
  const contribution = sell !== null && variableCost !== null ? sell - variableCost : null;
  const contributionPct = sell && sell > 0 && contribution !== null ? Number(((contribution / sell) * 100).toFixed(1)) : null;

  const compactTrends = trends
    ? {
        provider: trends.providerName,
        geography: trends.geography,
        timeWindow: trends.timeWindow,
        retrievedAt: trends.retrievedAt,
        sourceUrl: trends.sourceUrl,
        summaries: trends.summaries,
        recentPoints: trends.points.slice(-12),
        limitations: trends.limitations,
      }
    : null;

  const userPayload = redactPii(
    JSON.stringify(
      {
        six_step_intake: input,
        computed_unit_economics: {
          selling_price: sell,
          total_variable_cost: variableCost,
          contribution_per_order: contribution,
          contribution_margin_pct: contributionPct,
        },
        live_google_trends: compactTrends,
        trends_error: trendsError,
        existing_workspace_context: workspaceSnapshot,
      },
      null,
      2,
    ),
  ).slice(0, 18000);

  const systemPrompt = buildDiscoverySystemPrompt(input.locale);
  const modelsToTry = Array.from(new Set([aiStatus.defaultModel, aiStatus.fallbackModel, "gemini-3.1-flash-lite"].filter(Boolean)));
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
          contents: [{ role: "user", parts: [{ text: userPayload }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.35,
            maxOutputTokens: 6144,
            thinkingConfig: { thinkingLevel: "MINIMAL" },
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as GeminiResponse;
      if (!res.ok || json.error) {
        const msg = json.error?.message || `Gemini returned HTTP ${res.status}`;
        const err = new AiGatewayError(msg, res.status, res.status === 503 ? "MODEL_UNAVAILABLE" : "UPSTREAM_ERROR");
        if ([503, 429, 404, 504].includes(res.status)) {
          lastErr = err;
          continue;
        }
        throw err;
      }

      const rawText = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
      if (!rawText) throw new AiGatewayError("Empty Gemini response", 502, "EMPTY_RESPONSE");

      const parsed = RawDiscoveryReportSchema.parse(JSON.parse(stripCodeFences(rawText)));
      return {
        trends,
        trendsError,
        report: {
          ...parsed,
          generated_at: new Date().toISOString(),
          model_provider: aiStatus.provider,
          model_name: model,
          prompt_version: `${AI_PROMPT_VERSION}-discover6`,
          usage: {
            promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
            outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
            totalTokens: json.usageMetadata?.totalTokenCount ?? 0,
          },
          latency_ms: Date.now() - started,
        },
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        lastErr = new AiGatewayError("Gemini analysis timed out.", 504, "TIMEOUT");
        continue;
      }
      if (err instanceof AiGatewayError && [503, 429, 404, 504].includes(err.status)) {
        lastErr = err;
        continue;
      }
      if (err instanceof SyntaxError || err instanceof z.ZodError) {
        throw new AiGatewayError("AI discovery report failed schema validation. Please retry.", 502, "INVALID_OUTPUT");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastErr instanceof AiGatewayError) throw lastErr;
  throw new AiGatewayError("All configured Gemini models failed to respond.", 503, "ALL_MODELS_FAILED");
}
