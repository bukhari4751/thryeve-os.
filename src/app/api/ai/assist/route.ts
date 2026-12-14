import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  AiGatewayError,
  AiRequestSchema,
  checkAiRateLimit,
  getAiGatewayStatus,
  runAiWorkflow,
  type AiWorkflowId,
} from "@/lib/ai-gateway";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  return NextResponse.json(getAiGatewayStatus());
}

async function loadWorkspaceContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  businessId: string | null,
  userId: string,
  workflow: AiWorkflowId,
): Promise<Record<string, unknown>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scopeBiz = (q: any) => {
    const filtered = q.eq("tenant_id", tenantId);
    return businessId ? filtered.eq("business_id", businessId) : filtered;
  };

  const [{ data: tenant }, { data: businesses }] = await Promise.all([
    supabase.from("tenants").select("name,default_currency").eq("id", tenantId).maybeSingle(),
    businessId
      ? supabase.from("businesses").select("name,category,stage,city,state,description,goals").eq("tenant_id", tenantId).eq("id", businessId)
      : supabase.from("businesses").select("name,category,stage,city,state,description,goals").eq("tenant_id", tenantId).limit(10),
  ]);

  const ctx: Record<string, unknown> = {
    organization: tenant ?? null,
    businesses: businesses ?? [],
  };

  if (workflow === "discover_opportunities" || workflow === "business_plan" || workflow === "validation_hypothesis") {
    const [{ data: profile }, { data: opportunities }] = await Promise.all([
      supabase
        .from("entrepreneur_profiles")
        .select("skills,experience_years,interests,investment_min,investment_max,currency,location,hours_per_week,income_goal_monthly,risk_tolerance,timeline_months,assets,supplier_relationships")
        .eq("tenant_id", tenantId)
        .eq("user_id", userId)
        .maybeSingle(),
      scopeBiz(
        supabase
          .from("opportunities")
          .select("title,category,description,est_investment,est_monthly_revenue,est_monthly_cost,demand_score,competition_score,skill_fit,risk_score,evidence_class,status"),
      ).limit(15),
    ]);
    ctx.entrepreneur_profile = profile ?? null;
    ctx.opportunities = opportunities ?? [];
  }

  if (workflow === "evidence_summary" || workflow === "validation_hypothesis" || workflow === "business_plan") {
    const [{ data: observations }, { data: competitors }] = await Promise.all([
      scopeBiz(
        supabase
          .from("market_observations")
          .select("provider,query,geography,time_window,metric,value,unit,evidence_class,confidence,limitations,observed_at"),
      )
        .order("observed_at", { ascending: false })
        .limit(25),
      scopeBiz(
        supabase
          .from("competitors")
          .select("name,location,price_point,rating,strengths,weaknesses,observed_at"),
      ).limit(20),
    ]);
    ctx.market_observations = observations ?? [];
    ctx.competitors = competitors ?? [];
  }

  if (workflow === "validation_hypothesis") {
    const { data: experiments } = await scopeBiz(
      supabase.from("validation_experiments").select("name,hypothesis,target_segment,geography,offer,price,status,decision"),
    ).limit(10);
    ctx.existing_experiments = experiments ?? [];
  }

  if (workflow === "content_draft") {
    const { data: recentContent } = await scopeBiz(
      supabase.from("content_items").select("title,channel,format,language,audience,status,cta"),
    )
      .order("created_at", { ascending: false })
      .limit(10);
    ctx.recent_content = recentContent ?? [];
  }

  if (workflow === "lead_summary") {
    const { data: leads } = await scopeBiz(
      supabase.from("leads").select("status,source,utm_source,city,interest,score,deal_value,created_at"),
    )
      .order("created_at", { ascending: false })
      .limit(50);
    ctx.leads_summary_rows = leads ?? [];
  }

  if (workflow === "loan_insight" || workflow === "business_plan") {
    const [{ data: loans }, { data: cashflow }, { data: checklist }] = await Promise.all([
      scopeBiz(
        supabase
          .from("loans")
          .select("lender_name,loan_type,principal,annual_rate,tenure_months,start_date,emi,prepayment_penalty_pct,working_capital_reserve,currency,status"),
      ).limit(10),
      scopeBiz(supabase.from("cashflow_entries").select("entry_date,kind,category,amount"))
        .order("entry_date", { ascending: false })
        .limit(60),
      scopeBiz(supabase.from("funding_checklist").select("item,category,status")).limit(25),
    ]);
    ctx.loans = loans ?? [];
    ctx.cashflow_entries = cashflow ?? [];
    ctx.funding_checklist = checklist ?? [];
  }

  return ctx;
}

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
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const parsed = AiRequestSchema.parse(body);

    // Verify authenticated tenant membership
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

    const workspaceContext = await loadWorkspaceContext(
      supabase,
      parsed.tenantId,
      parsed.businessId ?? null,
      auth.user.id,
      parsed.workflow,
    );

    const output = await runAiWorkflow({
      workflow: parsed.workflow,
      locale: parsed.locale,
      userPrompt: parsed.prompt,
      workspaceContext,
      options: parsed.options,
    });

    // Log real AI telemetry for Platform Admin (best-effort)
    await supabase
      .from("ai_requests")
      .insert({
        tenant_id: parsed.tenantId,
        business_id: parsed.businessId ?? null,
        user_id: auth.user.id,
        workflow: parsed.workflow,
        model_provider: output.model_provider,
        model_name: output.model_name,
        prompt_version: output.prompt_version,
        locale: parsed.locale,
        prompt_tokens: output.usage.promptTokens,
        output_tokens: output.usage.outputTokens,
        total_tokens: output.usage.totalTokens,
        latency_ms: output.latency_ms,
        status: "success",
      })
      .then(() => undefined, () => undefined);

    return NextResponse.json(output);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid AI request", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    if (err instanceof AiGatewayError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Unexpected AI gateway error" }, { status: 500 });
  }
}
