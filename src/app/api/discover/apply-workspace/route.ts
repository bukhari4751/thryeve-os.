import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { DiscoveryAnalysisReport } from "@/lib/discovery-engine";

const ApplyWorkspaceSchema = z.object({
  tenantId: z.string().uuid(),
  businessId: z.string().uuid().nullable().optional(),
  analysisId: z.string().uuid(),
});

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
}

/**
 * 1-Tap Idea-to-Launch Auto-Workspace Builder.
 * Turns a saved 6-step discovery blueprint into real live records across:
 *   1. opportunities
 *   2. validation_experiments
 *   3. roadmap_tasks (30/60/90 launch roadmap)
 *   4. funding_checklist (MSME + Govt Scheme documents)
 *   5. business_plans (DPR / Project Report outline)
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  try {
    const parsed = ApplyWorkspaceSchema.parse(body);

    const { data: member } = await supabase
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", parsed.tenantId)
      .eq("user_id", auth.user.id)
      .eq("status", "active")
      .maybeSingle();

    if (!member || ["viewer", "partner"].includes(member.role)) {
      return NextResponse.json({ error: "Forbidden: write access required in this workspace" }, { status: 403 });
    }

    const { data: analysis } = await supabase
      .from("discovery_analyses")
      .select("id,title,geography,business_id,ai_report,govt_schemes_report")
      .eq("id", parsed.analysisId)
      .eq("tenant_id", parsed.tenantId)
      .maybeSingle();

    if (!analysis) {
      return NextResponse.json({ error: "Discovery blueprint not found" }, { status: 404 });
    }

    const report = (analysis.ai_report ?? {}) as Partial<DiscoveryAnalysisReport>;
    const bizId = parsed.businessId ?? analysis.business_id ?? null;

    let opportunitiesCount = 0;
    let experimentId: string | null = null;
    let tasksCount = 0;
    let checklistCount = 0;
    let planId: string | null = null;

    // 1. Recommended Opportunities (dedupe by title)
    const recOpps = report.recommended_opportunities ?? [];
    if (recOpps.length > 0) {
      const { data: existingOpps } = await supabase
        .from("opportunities")
        .select("title")
        .eq("tenant_id", parsed.tenantId);
      const existingTitles = new Set((existingOpps ?? []).map((o: { title?: unknown }) => String(o.title ?? "").toLowerCase()));
      const newOpps = recOpps
        .filter((o) => !existingTitles.has(o.title.toLowerCase()))
        .map((o) => ({
          tenant_id: parsed.tenantId,
          business_id: bizId,
          title: o.title,
          category: o.category || "General",
          description: `${o.fit_reason}${o.key_differentiator ? ` Edge: ${o.key_differentiator}` : ""}`,
          est_investment: o.est_investment ?? null,
          est_monthly_revenue: o.est_monthly_revenue ?? null,
          est_monthly_cost: o.est_monthly_cost ?? null,
          demand_score: Math.round(o.demand_score ?? 6),
          competition_score: Math.round(o.competition_score ?? 5),
          skill_fit: Math.round(o.skill_fit ?? 7),
          risk_score: Math.round(o.risk_score ?? 5),
          evidence_class: "modelled",
          status: "shortlisted",
        }));
      if (newOpps.length > 0) {
        const ins = await supabase.from("opportunities").insert(newOpps);
        if (!ins.error) opportunitiesCount = newOpps.length;
      }
    }

    // 2. Validation Experiment Draft
    const vb = report.validation_blueprint;
    if (vb && vb.experiment_name && vb.hypothesis) {
      const slug = `${slugify(vb.experiment_name) || "test"}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: exp } = await supabase
        .from("validation_experiments")
        .insert({
          tenant_id: parsed.tenantId,
          business_id: bizId,
          name: vb.experiment_name,
          hypothesis: vb.hypothesis,
          geography: analysis.geography || "India",
          offer: vb.offer || null,
          landing_headline: vb.landing_headline || vb.experiment_name,
          landing_subtext: vb.landing_subtext || null,
          cta_label: vb.cta_label || "Join Early Access",
          success_threshold: vb.success_threshold_pct ?? 5,
          min_sample: vb.min_sample ?? 100,
          status: "draft",
          public_slug: slug,
        })
        .select("id")
        .single();
      experimentId = exp?.id ?? null;
    }

    // 3. 30/60/90 Launch Roadmap Tasks (dedupe by title)
    const phases = report.roadmap_90d ?? [];
    if (phases.length > 0) {
      const { data: existingTasks } = await supabase
        .from("roadmap_tasks")
        .select("title")
        .eq("tenant_id", parsed.tenantId);
      const existingSet = new Set((existingTasks ?? []).map((t: { title?: unknown }) => String(t.title ?? "").toLowerCase()));
      const taskRows: Array<Record<string, unknown>> = [];
      for (const p of phases) {
        const horizon = [30, 60, 90].includes(Number(p.horizon_days)) ? Number(p.horizon_days) : 30;
        for (const taskTitle of p.tasks ?? []) {
          const clean = taskTitle.trim();
          if (!clean || existingSet.has(clean.toLowerCase())) continue;
          existingSet.add(clean.toLowerCase());
          taskRows.push({
            tenant_id: parsed.tenantId,
            business_id: bizId,
            title: clean.slice(0, 180),
            description: `${p.phase}: ${p.focus}`,
            journey_stage: horizon === 30 ? "validate" : horizon === 60 ? "launch" : "grow",
            horizon,
            status: "todo",
          });
        }
      }
      if (taskRows.length > 0) {
        const ins = await supabase.from("roadmap_tasks").insert(taskRows.slice(0, 24));
        if (!ins.error) tasksCount = Math.min(taskRows.length, 24);
      }
    }

    // 4. MSME Loan & Govt Scheme Document Checklist (dedupe by item)
    const rawDocs = [
      ...(report.loan_and_funding_guidance?.priority_documents ?? []),
      ...((report.government_schemes_and_subsidies?.eligible_schemes ?? []).flatMap((s) => s.required_documents ?? [])),
    ];
    const uniqueDocs = Array.from(new Set(rawDocs.map((d) => d.trim()).filter(Boolean))).slice(0, 15);
    if (uniqueDocs.length > 0) {
      const { data: existingChk } = await supabase
        .from("funding_checklist")
        .select("item")
        .eq("tenant_id", parsed.tenantId);
      const existingItems = new Set((existingChk ?? []).map((c: { item?: unknown }) => String(c.item ?? "").toLowerCase()));
      const chkRows = uniqueDocs
        .filter((d) => !existingItems.has(d.toLowerCase()))
        .map((d) => ({
          tenant_id: parsed.tenantId,
          business_id: bizId,
          item: d.slice(0, 160),
          category: d.toLowerCase().includes("pan") || d.toLowerCase().includes("aadhaar") || d.toLowerCase().includes("kyc")
            ? "kyc"
            : d.toLowerCase().includes("dpr") || d.toLowerCase().includes("project")
              ? "business_plan"
              : d.toLowerCase().includes("bank") || d.toLowerCase().includes("itr")
                ? "financial"
                : "document",
          status: "pending",
        }));
      if (chkRows.length > 0) {
        const ins = await supabase.from("funding_checklist").insert(chkRows);
        if (!ins.error) checklistCount = chkRows.length;
      }
    }

    // 5. Business Plan / DPR Outline
    const schemesText = (report.government_schemes_and_subsidies?.eligible_schemes ?? [])
      .map((s) => `- ${s.scheme_name} (${s.authority}): ${s.subsidy_or_benefit} | ${s.official_url}`)
      .join("\n");
    const roadmapText = phases
      .map((p) => `${p.phase} (${p.horizon_days}d): ${(p.tasks ?? []).join("; ")}`)
      .join("\n");
    const { data: bp } = await supabase
      .from("business_plans")
      .insert({
        tenant_id: parsed.tenantId,
        business_id: bizId,
        title: `DPR & Launch Plan · ${analysis.title}`,
        business_model: report.executive_summary || null,
        market_analysis: report.trends_interpretation?.summary || null,
        funding_options: [report.loan_and_funding_guidance?.readiness_summary, schemesText].filter(Boolean).join("\n\n") || null,
        risk_mitigation: (report.risks ?? []).map((r) => `- ${r}`).join("\n") || null,
        roadmap_90d: roadmapText || null,
        status: "draft",
        generated_by_ai: true,
        created_by: auth.user.id,
      })
      .select("id")
      .single();
    planId = bp?.id ?? null;

    await supabase
      .from("discovery_analyses")
      .update({ workspace_applied_at: new Date().toISOString() })
      .eq("id", analysis.id);

    return NextResponse.json({
      ok: true,
      created: {
        opportunitiesCount,
        experimentId,
        tasksCount,
        checklistCount,
        planId,
      },
    });
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    }
    return NextResponse.json({ error: "Could not apply blueprint to workspace" }, { status: 500 });
  }
}
