import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AiGatewayError, checkAiRateLimit } from "@/lib/ai-gateway";
import { runSixStepDiscoveryAnalysis, SixStepDiscoveryInputSchema } from "@/lib/discovery-engine";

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
    const input = SixStepDiscoveryInputSchema.parse(body);

    const { data: member } = await supabase
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", input.tenantId)
      .eq("user_id", auth.user.id)
      .eq("status", "active")
      .maybeSingle();

    if (!member) {
      return NextResponse.json({ error: "Forbidden: not an active member of this workspace" }, { status: 403 });
    }

    const canWrite = !["viewer", "partner"].includes(member.role);

    // Load real workspace context + verified Government Schemes & Subsidies catalog
    const [{ data: existingBiz }, { data: existingObs }, { data: govtSchemes }] = await Promise.all([
      supabase.from("businesses").select("name,category,stage,city,state").eq("tenant_id", input.tenantId).limit(5),
      supabase
        .from("market_observations")
        .select("provider,query,geography,metric,value,unit,observed_at")
        .eq("tenant_id", input.tenantId)
        .order("observed_at", { ascending: false })
        .limit(10),
      supabase
        .from("govt_schemes")
        .select("id,code,name,authority,level,state_scope,sectors,benefit_type,subsidy_pct_text,max_loan_inr,max_subsidy_inr,interest_benefit,eligibility_summary,required_documents,application_steps,official_url")
        .eq("is_active", true)
        .order("level", { ascending: true }),
    ]);

    const schemeCatalog = (govtSchemes ?? []) as Array<{
      id: string;
      code: string;
      name: string;
      authority: string;
      level: string;
      state_scope: string;
      sectors: string[];
      benefit_type: string;
      subsidy_pct_text: string | null;
      max_loan_inr: number | string | null;
      max_subsidy_inr: number | string | null;
      interest_benefit: string | null;
      eligibility_summary: string;
      required_documents: string[];
      application_steps: string[];
      official_url: string;
    }>;

    const { trends, trendsError, report } = await runSixStepDiscoveryAnalysis(input, {
      businesses: existingBiz ?? [],
      recent_observations: existingObs ?? [],
      available_govt_schemes_catalog: schemeCatalog.map((s) => ({
        code: s.code,
        name: s.name,
        authority: s.authority,
        level: s.level,
        state_scope: s.state_scope,
        sectors: s.sectors,
        benefit_type: s.benefit_type,
        subsidy_pct_text: s.subsidy_pct_text,
        max_loan_inr: s.max_loan_inr,
        max_subsidy_inr: s.max_subsidy_inr,
        interest_benefit: s.interest_benefit,
        eligibility_summary: s.eligibility_summary,
        required_documents: s.required_documents,
        application_steps: s.application_steps,
        official_url: s.official_url,
      })),
    });

    let analysisId: string | null = null;

    if (canWrite) {
      // 1. Upsert Entrepreneur Profile with all Step 1–3 details
      await supabase
        .from("entrepreneur_profiles")
        .upsert(
          {
            tenant_id: input.tenantId,
            user_id: auth.user.id,
            skills: input.skills,
            experience_years: input.experienceYears ?? null,
            interests: Array.from(new Set([input.ideaTitle, input.category, ...input.keywords])).slice(0, 12),
            investment_min: input.investmentMin ?? null,
            investment_max: input.investmentMax ?? null,
            location: input.cityLocality,
            target_state_geo: input.geoCode || "IN",
            catchment_type: input.catchmentType || null,
            commitment_type: input.commitmentType,
            hours_per_week: input.hoursPerWeek ?? null,
            income_goal_monthly: input.incomeGoalMonthly ?? null,
            risk_tolerance: input.riskTolerance,
            timeline_months: input.timelineMonths ?? null,
            funding_source: input.fundingSource,
            business_goal: input.businessGoal || null,
            assets: input.assets || null,
            supplier_relationships: input.supplierRelationships || null,
          },
          { onConflict: "tenant_id,user_id" },
        );

      // 2. Save full 6-step discovery analysis report (including Govt Schemes & Subsidies JSON)
      const { data: savedAnalysis } = await supabase
        .from("discovery_analyses")
        .insert({
          tenant_id: input.tenantId,
          business_id: input.businessId ?? null,
          user_id: auth.user.id,
          title: input.ideaTitle,
          keywords: input.keywords,
          geography: input.cityLocality,
          geo_code: input.geoCode || "IN",
          inputs: input,
          trends_data: trends,
          ai_report: report,
          govt_schemes_report: report.government_schemes_and_subsidies ?? null,
          verdict: report.verdict,
          confidence: report.confidence,
          status: "completed",
        })
        .select("id")
        .single();
      analysisId = savedAnalysis?.id ?? null;

      // 2b. Persist matched Government Schemes & Subsidies A-to-Z into tenant_scheme_bookmarks
      const matchedSchemes = report.government_schemes_and_subsidies?.eligible_schemes ?? [];
      if (matchedSchemes.length > 0) {
        const byCode = new Map(schemeCatalog.map((s) => [s.code.toUpperCase(), s]));
        const bookmarkRows = matchedSchemes.slice(0, 8).map((ms) => {
          const catRow = byCode.get((ms.scheme_code || "").toUpperCase());
          return {
            tenant_id: input.tenantId,
            business_id: input.businessId ?? null,
            discovery_analysis_id: analysisId,
            scheme_id: catRow?.id ?? null,
            scheme_code: catRow?.code ?? (ms.scheme_code || null),
            scheme_name: ms.scheme_name,
            authority: ms.authority || catRow?.authority || null,
            benefit_type: ms.benefit_type || catRow?.benefit_type || "subsidy",
            subsidy_summary: ms.subsidy_or_benefit,
            max_loan_inr: catRow?.max_loan_inr != null ? Number(catRow.max_loan_inr) : null,
            eligibility_fit: ms.why_eligible,
            status: "matched",
            official_url: ms.official_url || catRow?.official_url || null,
            notes: ms.max_loan_or_grant ? `Ceiling: ${ms.max_loan_or_grant}` : null,
            created_by: auth.user.id,
          };
        });
        await supabase.from("tenant_scheme_bookmarks").insert(bookmarkRows).then(() => undefined, () => undefined);
      }

      // 3. Persist real Google Trends observations into market_observations
      if (trends && trends.summaries.length > 0) {
        const obsRows = trends.summaries.map((s) => ({
          tenant_id: input.tenantId,
          business_id: input.businessId ?? null,
          provider: trends.providerName,
          query: s.query,
          geography: `${input.cityLocality} (${trends.geography})`,
          time_window: `${trends.timeWindow} (${trends.searchType})`,
          metric: "Relative search interest (period avg, 0–100)",
          value: s.average,
          unit: "index (0–100)",
          evidence_class: "platform_estimate",
          confidence: s.pointCount >= 12 ? "medium" : "low",
          source_url: trends.sourceUrl,
          limitations: `${trends.limitations} Peak: ${s.peak} (${s.peakDate}); Latest: ${s.latest} (${s.latestDate}).`,
          observed_at: trends.retrievedAt.slice(0, 10),
        }));
        await supabase.from("market_observations").insert(obsRows);
      }

      // 4. Persist any real competitors captured in Step 4
      if (input.competitors.length > 0) {
        const compRows = input.competitors.map((c) => ({
          tenant_id: input.tenantId,
          business_id: input.businessId ?? null,
          name: c.name,
          location: input.cityLocality,
          price_point: c.pricePoint || null,
          rating: c.rating ?? null,
          strengths: c.strengths || null,
          weaknesses: c.weaknesses || null,
          observed_at: new Date().toISOString().slice(0, 10),
        }));
        await supabase.from("competitors").insert(compRows);
      }
    }

    // 5. Log real telemetry for Platform Admin (best-effort)
    await Promise.all([
      supabase.from("ai_requests").insert({
        tenant_id: input.tenantId,
        business_id: input.businessId ?? null,
        user_id: auth.user.id,
        workflow: "discover_6step_analysis",
        model_provider: report.model_provider,
        model_name: report.model_name,
        prompt_version: report.prompt_version,
        locale: input.locale,
        prompt_tokens: report.usage.promptTokens,
        output_tokens: report.usage.outputTokens,
        total_tokens: report.usage.totalTokens,
        latency_ms: report.latency_ms,
        status: "success",
      }),
      trends
        ? supabase.from("trends_requests").insert({
            tenant_id: input.tenantId,
            user_id: auth.user.id,
            provider: trends.providerName,
            query: input.keywords.join(","),
            geography: trends.geography,
            time_window: trends.timeWindow,
            points_count: trends.points.length,
            status: "success",
          })
        : Promise.resolve(),
    ]).catch(() => undefined);

    return NextResponse.json({ analysisId, trends, trendsError, report });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Please complete required fields in the 6-step intake.", code: "VALIDATION_ERROR" },
        { status: 400 },
      );
    }
    if (err instanceof AiGatewayError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Unexpected error running 6-step discovery analysis." }, { status: 500 });
  }
}
