"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookmarkPlus,
  Calculator,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileText,
  FlaskConical,
  HelpCircle,
  History,
  Info,
  Landmark,
  MapPin,
  Plus,
  Printer,
  Rocket,
  ShieldAlert,
  Sparkles,
  Store,
  Target,
  Trash2,
  TrendingUp,
  User,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Notice,
  Progress,
  Select,
  Textarea,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { scoped, useWorkspace } from "@/components/workspace";
import { WhatsAppChatButton } from "@/components/whatsapp-button";
import { TRENDS_GEOS, type TrendsResult } from "@/lib/trends-provider";
import type { DiscoveryAnalysisReport, SixStepDiscoveryInput } from "@/lib/discovery-engine";
import { cn, errorMessage, formatDate, formatMoney, pct, slugify, toNum } from "@/lib/utils";

const CATEGORIES = [
  "Clothing & Apparel",
  "Food & Beverage / Cloud Kitchen",
  "Food & Agro Processing",
  "Retail & Lifestyle",
  "Salon, Beauty & Wellness",
  "Construction & Materials",
  "Manufacturing & Packaging",
  "Home & Local Services",
  "E-Commerce / D2C Brand",
  "Education & Training",
  "Healthcare & Pharmacy",
  "Other",
];

const CATCHMENTS = [
  "Residential Neighborhood",
  "High-Street Market",
  "Commercial / Office Hub",
  "Tier-2 / Tier-3 Town",
  "Industrial / B2B Zone",
  "Pan-India Online / D2C",
];

const STEPS = [
  { num: 1, label: "Profile", full: "1. Entrepreneur Profile & Goals", icon: User },
  { num: 2, label: "Location", full: "2. Location, Catchment & Trends Keywords", icon: MapPin },
  { num: 3, label: "Economics", full: "3. Investment & Unit Economics", icon: Calculator },
  { num: 4, label: "Competitors", full: "4. Competitors & Customer Pain Points", icon: Store },
  { num: 5, label: "Validation", full: "5. Validation Offer & Test Criteria", icon: FlaskConical },
  { num: 6, label: "AI + Trends", full: "6. Live Google Trends + Gemini AI Report", icon: Sparkles },
] as const;

const LINE_COLORS = ["var(--blue)", "var(--violet)", "var(--teal)", "var(--amber)", "var(--rose)"];

const VERDICT_META: Record<
  DiscoveryAnalysisReport["verdict"],
  { label: string; tone: Tone; banner: string }
> = {
  proceed_to_validation: {
    label: "PROCEED TO VALIDATION",
    tone: "green",
    banner: "border-green/35 bg-green/8",
  },
  refine_and_retest: {
    label: "REFINE & RETEST",
    tone: "amber",
    banner: "border-amber/35 bg-amber/8",
  },
  reconsider: {
    label: "RECONSIDER / PIVOT",
    tone: "rose",
    banner: "border-rose/35 bg-rose/8",
  },
};

type SavedAnalysis = {
  id: string;
  title: string;
  keywords: string[];
  geography: string | null;
  geo_code: string;
  inputs: Partial<SixStepDiscoveryInput>;
  trends_data: TrendsResult | null;
  ai_report: DiscoveryAnalysisReport | null;
  verdict: DiscoveryAnalysisReport["verdict"] | null;
  confidence: "low" | "medium" | "high" | null;
  created_at: string;
};

type CompetitorDraft = {
  name: string;
  pricePoint: string;
  rating: string;
  strengths: string;
  weaknesses: string;
};

type ProfilePrefill = {
  skills?: string[];
  experience_years?: number | null;
  interests?: string[];
  investment_min?: number | string | null;
  investment_max?: number | string | null;
  location?: string | null;
  target_state_geo?: string | null;
  catchment_type?: string | null;
  commitment_type?: "full_time" | "part_time" | "weekend" | null;
  hours_per_week?: number | null;
  income_goal_monthly?: number | string | null;
  risk_tolerance?: "low" | "medium" | "high" | null;
  timeline_months?: number | null;
  funding_source?: "self_funded" | "bank_loan" | "govt_scheme" | "mixed" | null;
  business_goal?: string | null;
  assets?: string | null;
  supplier_relationships?: string | null;
} | null;

export function SixStepDiscoveryWizard({
  initialProfile,
  onWorkspaceChanged,
}: {
  initialProfile: ProfilePrefill;
  onWorkspaceChanged: () => Promise<void>;
}) {
  const { supabase, tenant, businessId, business, profile, user, can } = useWorkspace();
  const toast = useToast();
  const router = useRouter();
  const currency = tenant.default_currency || "INR";

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [locale, setLocale] = useState<"en" | "hi">(profile.locale ?? "en");

  // Step 1
  const [ideaTitle, setIdeaTitle] = useState(
    initialProfile?.interests?.[0] || business?.name || "",
  );
  const [category, setCategory] = useState(business?.category || CATEGORIES[0]);
  const [skillsText, setSkillsText] = useState((initialProfile?.skills ?? []).join(", "));
  const [experienceYears, setExperienceYears] = useState(
    initialProfile?.experience_years !== null && initialProfile?.experience_years !== undefined
      ? String(initialProfile.experience_years)
      : "",
  );
  const [commitmentType, setCommitmentType] = useState<"full_time" | "part_time" | "weekend">(
    initialProfile?.commitment_type ?? "full_time",
  );
  const [hoursPerWeek, setHoursPerWeek] = useState(
    initialProfile?.hours_per_week ? String(initialProfile.hours_per_week) : "45",
  );
  const [riskTolerance, setRiskTolerance] = useState<"low" | "medium" | "high">(
    initialProfile?.risk_tolerance ?? "medium",
  );
  const [incomeGoalMonthly, setIncomeGoalMonthly] = useState(
    initialProfile?.income_goal_monthly ? String(initialProfile.income_goal_monthly) : "",
  );
  const [timelineMonths, setTimelineMonths] = useState(
    initialProfile?.timeline_months ? String(initialProfile.timeline_months) : "3",
  );
  const [businessGoal, setBusinessGoal] = useState(
    initialProfile?.business_goal || "Start a new business",
  );

  // Step 2
  const [cityLocality, setCityLocality] = useState(
    initialProfile?.location || [business?.city, business?.state].filter(Boolean).join(", ") || "",
  );
  const [geoCode, setGeoCode] = useState(initialProfile?.target_state_geo || "IN");
  const [catchmentType, setCatchmentType] = useState(
    initialProfile?.catchment_type || CATCHMENTS[0],
  );
  const [audienceNotes, setAudienceNotes] = useState("");
  const [keywordsText, setKeywordsText] = useState(
    initialProfile?.interests?.slice(0, 3).join(", ") || business?.category || "",
  );
  const [timeframe, setTimeframe] = useState<"today 3-m" | "today 12-m" | "today 5-y">("today 12-m");

  // Step 3
  const [investmentMin, setInvestmentMin] = useState(
    initialProfile?.investment_min ? String(initialProfile.investment_min) : "",
  );
  const [investmentMax, setInvestmentMax] = useState(
    initialProfile?.investment_max ? String(initialProfile.investment_max) : "",
  );
  const [fundingSource, setFundingSource] = useState<"self_funded" | "bank_loan" | "govt_scheme" | "mixed">(
    initialProfile?.funding_source ?? "mixed",
  );
  const [unitSellingPrice, setUnitSellingPrice] = useState("");
  const [unitProductCost, setUnitProductCost] = useState("");
  const [unitMarketingCost, setUnitMarketingCost] = useState("");
  const [unitOtherCost, setUnitOtherCost] = useState("");
  const [estMonthlyRevenue, setEstMonthlyRevenue] = useState("");
  const [estMonthlyCost, setEstMonthlyCost] = useState("");
  const [assets, setAssets] = useState(initialProfile?.assets || "");
  const [supplierRelationships, setSupplierRelationships] = useState(
    initialProfile?.supplier_relationships || "",
  );

  // Step 4
  const [competitors, setCompetitors] = useState<CompetitorDraft[]>([]);
  const [customerPainPoints, setCustomerPainPoints] = useState("");
  const [differentiation, setDifferentiation] = useState("");

  // Step 5
  const [targetSegment, setTargetSegment] = useState("");
  const [offerSummary, setOfferSummary] = useState("");
  const [testMethod, setTestMethod] = useState("Pre-launch test landing page (/e/[slug]) + waitlist");
  const [targetConversionPct, setTargetConversionPct] = useState("5");
  const [minSampleVisitors, setMinSampleVisitors] = useState("100");
  const [pilotBudget, setPilotBudget] = useState("");

  // Step 6 Live Output + Saved History
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<{
    id: string | null;
    trends: TrendsResult | null;
    trendsError: string | null;
    report: DiscoveryAnalysisReport;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const { data: history, reload: reloadHistory } = useAsync<SavedAnalysis[]>(async () => {
    const res = await scoped(supabase.from("discovery_analyses").select("*"), tenant.id, businessId)
      .order("created_at", { ascending: false })
      .limit(12);
    return (must(res) ?? []) as SavedAnalysis[];
  }, [tenant.id, businessId]);

  const unitEcon = useMemo(() => {
    const sell = toNum(unitSellingPrice);
    const prod = toNum(unitProductCost);
    const mkt = toNum(unitMarketingCost);
    const oth = toNum(unitOtherCost);
    const totalVar = prod + mkt + oth;
    const contrib = sell > 0 ? sell - totalVar : null;
    const rev = toNum(estMonthlyRevenue);
    const cost = toNum(estMonthlyCost);
    const inv = toNum(investmentMax) || toNum(investmentMin);
    const monthlyProfit = rev > 0 || cost > 0 ? rev - cost : null;
    const payback = monthlyProfit && monthlyProfit > 0 && inv > 0 ? inv / monthlyProfit : null;
    return { sell, totalVar, contrib, monthlyProfit, payback };
  }, [unitSellingPrice, unitProductCost, unitMarketingCost, unitOtherCost, estMonthlyRevenue, estMonthlyCost, investmentMax, investmentMin]);

  const optNum = (v: string) => {
    const t = v.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };

  function validateStep(current: number): string | null {
    if (current === 1) {
      if (ideaTitle.trim().length < 2) return "Enter your business idea or sector title in Step 1.";
    }
    if (current === 2) {
      if (cityLocality.trim().length < 2) return "Enter your target city or locality in Step 2.";
      const kws = (keywordsText.trim() || ideaTitle.trim())
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      if (kws.length === 0 || kws.length > 5) return "Enter 1 to 5 comma-separated keywords for live Google Trends.";
    }
    return null;
  }

  function nextStep() {
    const err = validateStep(step);
    if (err) {
      toast("error", err);
      return;
    }
    if (step === 1 && !keywordsText.trim() && ideaTitle.trim()) {
      setKeywordsText(ideaTitle.trim());
    }
    setStep((s) => (s < 6 ? ((s + 1) as 1 | 2 | 3 | 4 | 5 | 6) : s));
  }

  async function runAnalysis() {
    const err1 = validateStep(1) || validateStep(2);
    if (err1) {
      toast("error", err1);
      return;
    }

    const keywords = (keywordsText.trim() || ideaTitle.trim())
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);

    const payload: SixStepDiscoveryInput = {
      tenantId: tenant.id,
      businessId,
      locale,
      ideaTitle: ideaTitle.trim(),
      category,
      skills: skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      experienceYears: optNum(experienceYears),
      commitmentType,
      hoursPerWeek: optNum(hoursPerWeek),
      riskTolerance,
      incomeGoalMonthly: optNum(incomeGoalMonthly),
      timelineMonths: optNum(timelineMonths),
      businessGoal: businessGoal.trim() || "Start a new business",
      cityLocality: cityLocality.trim(),
      geoCode,
      catchmentType,
      audienceNotes: audienceNotes.trim(),
      keywords,
      timeframe,
      investmentMin: optNum(investmentMin),
      investmentMax: optNum(investmentMax),
      fundingSource,
      unitSellingPrice: optNum(unitSellingPrice),
      unitProductCost: optNum(unitProductCost),
      unitMarketingCost: optNum(unitMarketingCost),
      unitOtherCost: optNum(unitOtherCost),
      estMonthlyRevenue: optNum(estMonthlyRevenue),
      estMonthlyCost: optNum(estMonthlyCost),
      assets: assets.trim(),
      supplierRelationships: supplierRelationships.trim(),
      competitors: competitors
        .filter((c) => c.name.trim())
        .map((c) => ({
          name: c.name.trim(),
          pricePoint: c.pricePoint.trim(),
          rating: optNum(c.rating),
          strengths: c.strengths.trim(),
          weaknesses: c.weaknesses.trim(),
        })),
      customerPainPoints: customerPainPoints.trim(),
      differentiation: differentiation.trim(),
      targetSegment: targetSegment.trim(),
      offerSummary: offerSummary.trim(),
      testMethod: testMethod.trim(),
      targetConversionPct: toNum(targetConversionPct) || 5,
      minSampleVisitors: Math.max(10, Math.round(toNum(minSampleVisitors) || 100)),
      pilotBudget: optNum(pilotBudget),
    };

    setStep(6);
    setRunError(null);
    setRunning(true);
    try {
      const res = await fetch("/api/discover/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        analysisId?: string | null;
        trends?: TrendsResult | null;
        trendsError?: string | null;
        report?: DiscoveryAnalysisReport;
        error?: string;
      };
      if (!res.ok || !json.report) {
        throw new Error(json.error || `Analysis failed (${res.status})`);
      }
      setActiveResult({
        id: json.analysisId ?? null,
        trends: json.trends ?? null,
        trendsError: json.trendsError ?? null,
        report: json.report,
      });
      toast("success", `Live Google Trends + ${json.report.model_name} analysis saved!`);
      await Promise.all([reloadHistory(true), onWorkspaceChanged()]);
    } catch (err) {
      setRunError(errorMessage(err));
    } finally {
      setRunning(false);
    }
  }

  async function applyFullWorkspace() {
    if (!activeResult?.id || !can.write) return;
    setActionBusy("apply-all");
    try {
      const res = await fetch("/api/discover/apply-workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          businessId,
          analysisId: activeResult.id,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        created?: {
          opportunitiesCount: number;
          experimentId: string | null;
          tasksCount: number;
          checklistCount: number;
          planId: string | null;
        };
      };
      if (!res.ok) throw new Error(json.error || "Could not auto-build workspace");
      const c = json.created;
      toast(
        "success",
        `Workspace built! Added ${c?.opportunitiesCount ?? 0} ideas, ${c?.tasksCount ?? 0} launch tasks, ${c?.checklistCount ?? 0} loan docs, DPR & Validation Test.`,
      );
      await onWorkspaceChanged();
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setActionBusy(null);
    }
  }

  async function saveRecommendedOpp(opp: DiscoveryAnalysisReport["recommended_opportunities"][number]) {
    if (!can.write) return;
    setActionBusy(`opp-${opp.title}`);
    try {
      const { error } = await supabase.from("opportunities").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        title: opp.title,
        category: opp.category || category,
        description: `${opp.fit_reason}${opp.key_differentiator ? `\n\nDifferentiator: ${opp.key_differentiator}` : ""}`,
        est_investment: opp.est_investment ?? optNum(investmentMax),
        est_monthly_revenue: opp.est_monthly_revenue ?? optNum(estMonthlyRevenue),
        est_monthly_cost: opp.est_monthly_cost ?? optNum(estMonthlyCost),
        demand_score: Math.round(opp.demand_score),
        competition_score: Math.round(opp.competition_score),
        skill_fit: Math.round(opp.skill_fit),
        risk_score: Math.round(opp.risk_score),
        evidence_class: activeResult?.trends ? "platform_estimate" : "modelled",
        evidence_notes: `Generated from 6-Step Discovery (${activeResult?.report.model_name ?? "Gemini"} + Google Trends ${activeResult?.trends?.geography ?? geoCode}).`,
        status: "shortlisted",
      });
      if (error) throw error;
      toast("success", `Shortlisted "${opp.title}" in Opportunities.`);
      await onWorkspaceChanged();
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setActionBusy(null);
    }
  }

  async function createValidationExperiment() {
    if (!activeResult || !can.write) return;
    setActionBusy("experiment");
    try {
      const vb = activeResult.report.validation_blueprint;
      const slug = `${slugify(vb.experiment_name) || "test"}-${Math.random().toString(36).slice(2, 6)}`;
      const { data, error } = await supabase
        .from("validation_experiments")
        .insert({
          tenant_id: tenant.id,
          business_id: businessId,
          name: vb.experiment_name,
          hypothesis: vb.hypothesis,
          target_segment: targetSegment.trim() || null,
          geography: cityLocality.trim() || null,
          offer: vb.offer,
          price: optNum(unitSellingPrice),
          currency,
          success_metric: "enquiry_rate",
          success_threshold: vb.success_threshold_pct,
          min_sample: vb.min_sample,
          status: "draft",
          public_slug: slug,
          landing_headline: vb.landing_headline,
          landing_subtext: vb.landing_subtext,
          cta_label: vb.cta_label || "Join Early Access",
          budget: optNum(pilotBudget),
          unit_selling_price: optNum(unitSellingPrice),
          unit_product_cost: optNum(unitProductCost),
          unit_marketing_cost: optNum(unitMarketingCost),
          unit_other_cost: optNum(unitOtherCost),
        })
        .select("id")
        .single();
      if (error) throw error;
      toast("success", "Created Validation Experiment draft with your test page copy & unit economics!");
      if (data?.id) router.push(`/app/validate/${data.id}`);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setActionBusy(null);
    }
  }

  async function saveBusinessPlanDpr() {
    if (!activeResult || !can.write) return;
    setActionBusy("dpr");
    try {
      const r = activeResult.report;
      const { error } = await supabase.from("business_plans").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        title: `${ideaTitle.trim() || "Business"} — Discovery & Validation Plan`,
        business_model: r.executive_summary,
        market_analysis: `${r.trends_interpretation.summary}\n\n${r.trends_interpretation.peak_insight}\n\nCaveats: ${r.trends_interpretation.caveats}`,
        operations_plan: `${r.unit_economics_review.verdict}\n${r.unit_economics_review.contribution_margin_notes}\n${r.unit_economics_review.break_even_notes}`,
        funding_options: `${r.loan_and_funding_guidance.readiness_summary}\nPriority docs: ${r.loan_and_funding_guidance.priority_documents.join(", ")}\n${r.loan_and_funding_guidance.disclaimer}`,
        risk_mitigation: r.risks.join("\n• "),
        roadmap_90d: r.roadmap_90d.map((p) => `${p.phase} (${p.focus}): ${p.tasks.join("; ")}`).join("\n"),
        status: "draft",
        generated_by_ai: true,
      });
      if (error) throw error;
      toast("success", "Saved full Business Plan / DPR draft in the Business Plans tab!");
      await onWorkspaceChanged();
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setActionBusy(null);
    }
  }

  async function seedRoadmapTasks() {
    if (!activeResult || !can.write) return;
    setActionBusy("roadmap");
    try {
      const rows = activeResult.report.roadmap_90d.flatMap((phase) =>
        phase.tasks.slice(0, 3).map((task) => ({
          tenant_id: tenant.id,
          business_id: businessId,
          title: task.slice(0, 140),
          description: `${phase.phase} · ${phase.focus}`,
          journey_stage: phase.horizon_days === 30 ? "validate" : phase.horizon_days === 60 ? "launch" : "grow",
          horizon: phase.horizon_days,
          status: "todo",
        })),
      );
      if (!rows.length) return;
      const { error } = await supabase.from("roadmap_tasks").insert(rows);
      if (error) throw error;
      toast("success", `Added ${rows.length} milestones to your 30/60/90-day Prepare & Launch roadmap!`);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setActionBusy(null);
    }
  }

  async function deleteSavedReport(id: string) {
    if (!can.write) return;
    const { error } = await supabase.from("discovery_analyses").delete().eq("id", id).eq("tenant_id", tenant.id);
    if (error) toast("error", error.message);
    else {
      if (activeResult?.id === id) setActiveResult(null);
      toast("success", "Discovery report deleted.");
      await reloadHistory(true);
    }
  }

  const trendsChartData = useMemo(() => {
    if (!activeResult?.trends) return [];
    return activeResult.trends.points.map((pt) => ({
      dateLabel: pt.dateLabel,
      ...pt.values,
    }));
  }, [activeResult]);

  return (
    <div className="space-y-6">
      {/* 6-Step Progress Header */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue">
              6-Step Evidence-First Intake · Step {step} of 6
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-fg sm:text-xl">
              {STEPS[step - 1].full}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-line bg-bg-soft p-0.5 text-xs">
              {(["en", "hi"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLocale(l)}
                  className={cn("rounded-lg px-2.5 py-1 font-medium transition", locale === l ? "bg-violet text-white" : "text-muted hover:text-fg")}
                >
                  {l === "en" ? "English" : "हिन्दी"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Visual 6-step pill rail (scrollable on mobile, 6-col on desktop) */}
        <div className="scrollbar-thin mt-4 flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-6">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = s.num === step;
            const done = s.num < step || (s.num === 6 && Boolean(activeResult));
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={cn(
                  "flex min-w-[132px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition lg:min-w-0",
                  active
                    ? "border-blue bg-blue/10 text-blue shadow-xs"
                    : done
                      ? "border-teal/30 bg-teal/6 text-fg"
                      : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                    active ? "bg-blue text-white" : done ? "bg-teal text-white" : "bg-surface text-muted border border-line",
                  )}
                >
                  {done && !active ? <Check className="size-3.5" /> : s.num}
                </span>
                <span className="truncate">{s.label}</span>
                <Icon className="ml-auto hidden size-3.5 opacity-70 sm:block" />
              </button>
            );
          })}
        </div>

        <div className="mt-3">
          <Progress value={(step / 6) * 100} tone="blue" />
        </div>

        {/* -------------------------------------------- STEP 1 */}
        {step === 1 && (
          <div className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business Idea / Sector Title *" hint="What business do you want to evaluate?">
                <Input
                  value={ideaTitle}
                  onChange={(e) => setIdeaTitle(e.target.value)}
                  placeholder="e.g. Women's Ethnic Boutique, Cloud Kitchen, EV Wash"
                />
              </Field>
              <Field label="Category *">
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your Skills & Experience Tags (comma-separated)">
                <Input
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="e.g. retail sales, tailoring, social media, operations"
                />
              </Field>
              <Field label="Primary Business Goal">
                <Select value={businessGoal} onChange={(e) => setBusinessGoal(e.target.value)}>
                  <option value="Start a new business">Start a new business</option>
                  <option value="Expand existing business">Expand an existing business</option>
                  <option value="Build side income">Build a side / part-time income</option>
                  <option value="Replace full-time job">Replace my current job</option>
                </Select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Experience (yrs)">
                <Input type="number" min="0" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} placeholder="e.g. 3" />
              </Field>
              <Field label="Time Commitment">
                <Select value={commitmentType} onChange={(e) => setCommitmentType(e.target.value as "full_time" | "part_time" | "weekend")}>
                  <option value="full_time">Full-Time</option>
                  <option value="part_time">Part-Time</option>
                  <option value="weekend">Weekends Only</option>
                </Select>
              </Field>
              <Field label="Hours / Week">
                <Input type="number" min="1" max="112" value={hoursPerWeek} onChange={(e) => setHoursPerWeek(e.target.value)} placeholder="45" />
              </Field>
              <Field label="Risk Appetite">
                <Select value={riskTolerance} onChange={(e) => setRiskTolerance(e.target.value as "low" | "medium" | "high")}>
                  <option value="low">Low (Conservative)</option>
                  <option value="medium">Medium (Balanced)</option>
                  <option value="high">High (Growth)</option>
                </Select>
              </Field>
              <Field label="Launch Timeline (mo)">
                <Input type="number" min="1" max="60" value={timelineMonths} onChange={(e) => setTimelineMonths(e.target.value)} placeholder="3" />
              </Field>
            </div>
            <Field label={`Monthly Income Goal (${currency})`}>
              <Input type="number" min="0" value={incomeGoalMonthly} onChange={(e) => setIncomeGoalMonthly(e.target.value)} placeholder="e.g. 100000" />
            </Field>
          </div>
        )}

        {/* -------------------------------------------- STEP 2 */}
        {step === 2 && (
          <div className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Target City / Locality / Area *" hint="e.g. Bathindi, Jammu or Indiranagar, Bengaluru">
                <Input value={cityLocality} onChange={(e) => setCityLocality(e.target.value)} placeholder="Locality, City" />
              </Field>
              <Field label="Target Region" hint="Used for regional search trend lookup">
                <Select value={geoCode} onChange={(e) => setGeoCode(e.target.value)}>
                  {TRENDS_GEOS.map((g) => (
                    <option key={g.value || "world"} value={g.value}>{g.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Catchment & Footfall Type">
                <Select value={catchmentType} onChange={(e) => setCatchmentType(e.target.value)}>
                  {CATCHMENTS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Field
                  label="Search Keywords for Live Google Trends (1–5 comma-separated) *"
                  hint="Tip: compare 2–3 product keywords e.g. ethnic wear, boutique, ladies kurti"
                >
                  <Input
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="e.g. cloud kitchen, tiffin service, healthy meals"
                  />
                </Field>
              </div>
              <Field label="Trends Window">
                <Select value={timeframe} onChange={(e) => setTimeframe(e.target.value as "today 3-m" | "today 12-m" | "today 5-y")}>
                  <option value="today 3-m">Past 90 days</option>
                  <option value="today 12-m">Past 12 months (Recommended)</option>
                  <option value="today 5-y">Past 5 years</option>
                </Select>
              </Field>
            </div>

            <Field label="Local Audience, Spending Power & Accessibility Notes">
              <Textarea
                value={audienceNotes}
                onChange={(e) => setAudienceNotes(e.target.value)}
                placeholder="Describe nearby colleges/offices, parking/road access, household income profile, peak seasons or festivals…"
              />
            </Field>
          </div>
        )}

        {/* -------------------------------------------- STEP 3 */}
        {step === 3 && (
          <div className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={`Min Investment (${currency})`}>
                <Input type="number" min="0" value={investmentMin} onChange={(e) => setInvestmentMin(e.target.value)} placeholder="e.g. 500000" />
              </Field>
              <Field label={`Max Investment / Loan Capacity (${currency})`}>
                <Input type="number" min="0" value={investmentMax} onChange={(e) => setInvestmentMax(e.target.value)} placeholder="e.g. 1200000" />
              </Field>
              <Field label="Planned Funding Source">
                <Select value={fundingSource} onChange={(e) => setFundingSource(e.target.value as "self_funded" | "bank_loan" | "govt_scheme" | "mixed")}>
                  <option value="self_funded">Self-Funded / Bootstrapped</option>
                  <option value="bank_loan">Bank / NBFC Business Loan</option>
                  <option value="govt_scheme">Govt Scheme (Mudra / PMEGP / MSME)</option>
                  <option value="mixed">Own Capital + Loan Mix</option>
                </Select>
              </Field>
            </div>

            {/* Live Unit Economics Assumptions (Image 5!) */}
            <div className="rounded-2xl border border-line bg-bg-soft p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-fg">Unit Economics Assumptions (Per Order / Sale)</p>
                {unitEcon.contrib !== null && (
                  <Badge tone={unitEcon.contrib > 0 ? "green" : "rose"}>
                    Contribution: {formatMoney(unitEcon.contrib, currency)} ({pct(unitEcon.contrib, unitEcon.sell, 1)})
                  </Badge>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label={`Selling Price (${currency})`}>
                  <Input type="number" min="0" value={unitSellingPrice} onChange={(e) => setUnitSellingPrice(e.target.value)} placeholder="e.g. 1500" />
                </Field>
                <Field label={`Product / COGS Cost (${currency})`}>
                  <Input type="number" min="0" value={unitProductCost} onChange={(e) => setUnitProductCost(e.target.value)} placeholder="e.g. 800" />
                </Field>
                <Field label={`Marketing / Order (${currency})`}>
                  <Input type="number" min="0" value={unitMarketingCost} onChange={(e) => setUnitMarketingCost(e.target.value)} placeholder="e.g. 150" />
                </Field>
                <Field label={`Other Variable Cost (${currency})`}>
                  <Input type="number" min="0" value={unitOtherCost} onChange={(e) => setUnitOtherCost(e.target.value)} placeholder="e.g. 50" />
                </Field>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Expected Monthly Revenue (${currency})`} hint={unitEcon.monthlyProfit !== null ? `Est. monthly net: ${formatMoney(unitEcon.monthlyProfit, currency)}` : undefined}>
                <Input type="number" min="0" value={estMonthlyRevenue} onChange={(e) => setEstMonthlyRevenue(e.target.value)} placeholder="e.g. 350000" />
              </Field>
              <Field label={`Expected Monthly Operating Cost (${currency})`} hint={unitEcon.payback ? `Indicative payback ≈ ${unitEcon.payback.toFixed(1)} months` : undefined}>
                <Input type="number" min="0" value={estMonthlyCost} onChange={(e) => setEstMonthlyCost(e.target.value)} placeholder="e.g. 240000" />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Existing Assets (Shop, Vehicle, Equipment)">
                <Input value={assets} onChange={(e) => setAssets(e.target.value)} placeholder="e.g. Owned 400 sq ft shop on main road" />
              </Field>
              <Field label="Supplier / Manufacturer Relationships">
                <Input value={supplierRelationships} onChange={(e) => setSupplierRelationships(e.target.value)} placeholder="e.g. Direct Surat & Jaipur textile wholesalers" />
              </Field>
            </div>
          </div>
        )}

        {/* -------------------------------------------- STEP 4 */}
        {step === 4 && (
          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-fg">Observed Local or Online Competitors (Optional)</p>
                <p className="text-xs text-muted">Competitors entered here are also saved directly into your Competitor Explorer.</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                icon={<Plus className="size-3.5" />}
                disabled={competitors.length >= 6}
                onClick={() =>
                  setCompetitors((prev) => [...prev, { name: "", pricePoint: "", rating: "", strengths: "", weaknesses: "" }])
                }
              >
                Add Competitor
              </Button>
            </div>

            {competitors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong p-5 text-center text-xs text-muted">
                No competitors added yet — click <strong>Add Competitor</strong> above if you&apos;ve observed nearby shops or online rivals, or continue directly to Step 5.
              </div>
            ) : (
              <div className="space-y-3">
                {competitors.map((comp, idx) => (
                  <div key={idx} className="rounded-xl border border-line bg-bg-soft p-3.5 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <Input
                          value={comp.name}
                          onChange={(e) => setCompetitors((p) => p.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)))}
                          placeholder="Competitor name"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <Input
                          value={comp.pricePoint}
                          onChange={(e) => setCompetitors((p) => p.map((c, i) => (i === idx ? { ...c, pricePoint: e.target.value } : c)))}
                          placeholder="Price range (e.g. ₹800–₹2,500)"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          min="0"
                          max="5"
                          step="0.1"
                          value={comp.rating}
                          onChange={(e) => setCompetitors((p) => p.map((c, i) => (i === idx ? { ...c, rating: e.target.value } : c)))}
                          placeholder="Rating /5"
                        />
                      </div>
                      <div className="sm:col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => setCompetitors((p) => p.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-muted hover:text-rose"
                          aria-label="Remove competitor"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        value={comp.strengths}
                        onChange={(e) => setCompetitors((p) => p.map((c, i) => (i === idx ? { ...c, strengths: e.target.value } : c)))}
                        placeholder="Their strengths (e.g. prime location, big catalogue)"
                      />
                      <Input
                        value={comp.weaknesses}
                        onChange={(e) => setCompetitors((p) => p.map((c, i) => (i === idx ? { ...c, weaknesses: e.target.value } : c)))}
                        placeholder="Their weaknesses / gaps (e.g. poor fitting, no online ordering)"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Observed Customer Pain Points">
                <Textarea
                  value={customerPainPoints}
                  onChange={(e) => setCustomerPainPoints(e.target.value)}
                  placeholder="What do local buyers complain about? High prices, inconsistent quality, long delivery, poor styling?"
                />
              </Field>
              <Field label="Your Planned Differentiation">
                <Textarea
                  value={differentiation}
                  onChange={(e) => setDifferentiation(e.target.value)}
                  placeholder="How will your product, pricing, speed, or service stand out?"
                />
              </Field>
            </div>
          </div>
        )}

        {/* -------------------------------------------- STEP 5 */}
        {step === 5 && (
          <div className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Target Customer Segment">
                <Input
                  value={targetSegment}
                  onChange={(e) => setTargetSegment(e.target.value)}
                  placeholder="e.g. Working women aged 22–42 within 6 km"
                />
              </Field>
              <Field label="Preferred Pre-Launch Validation Method">
                <Select value={testMethod} onChange={(e) => setTestMethod(e.target.value)}>
                  <option value="Pre-launch test landing page (/e/[slug]) + waitlist">Pre-launch test landing page (/e/[slug]) + waitlist</option>
                  <option value="Pre-bookings / pilot orders before full setup">Pre-bookings / pilot orders before full setup</option>
                  <option value="Customer survey + WhatsApp interest list">Customer survey + WhatsApp interest list</option>
                  <option value="Small targeted ad pilot + enquiry form">Small targeted ad pilot + enquiry form</option>
                </Select>
              </Field>
            </div>

            <Field label="Pre-Launch Offer / Product Mix to Test">
              <Textarea
                value={offerSummary}
                onChange={(e) => setOfferSummary(e.target.value)}
                placeholder="e.g. Launch collection of 15 curated kurtis & Indo-western sets at ₹999–₹2,200 with free home trial for first 50 registrations"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Success Conversion Target (%)">
                <Input type="number" min="0.5" max="100" step="0.5" value={targetConversionPct} onChange={(e) => setTargetConversionPct(e.target.value)} />
              </Field>
              <Field label="Minimum Sample Size (Visitors)">
                <Input type="number" min="10" value={minSampleVisitors} onChange={(e) => setMinSampleVisitors(e.target.value)} />
              </Field>
              <Field label={`Planned Pilot Test Budget (${currency})`}>
                <Input type="number" min="0" value={pilotBudget} onChange={(e) => setPilotBudget(e.target.value)} placeholder="e.g. 5000" />
              </Field>
            </div>

            <Notice tone="teal" title="Ready for Step 6 — Demand Trends + AI Business Blueprint" icon={<Sparkles className="mt-0.5 size-4 shrink-0 text-teal" />}>
              Clicking <strong>Run Analysis</strong> below will analyze regional search trends for{" "}
              <strong className="text-fg">{keywordsText.trim() || ideaTitle.trim() || "your keywords"}</strong> ({geoCode || "Worldwide"}), evaluate all 5 steps with AI, save your profile &amp; insights, and produce an actionable validation &amp; 90-day execution blueprint.
            </Notice>
          </div>
        )}

        {/* -------------------------------------------- STEP 6 (Trigger & Live Report) */}
        {step === 6 && (
          <div className="mt-6 space-y-5">
            {running && (
              <div className="rounded-2xl border border-blue/25 bg-blue/6 p-6 text-center space-y-3">
                <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-blue to-violet text-white shadow-lg animate-pulse">
                  <Sparkles className="size-6" />
                </div>
                <p className="font-display text-base font-bold text-fg">Running Live Search Trends, Govt Scheme Match &amp; AI Blueprint…</p>
                <p className="mx-auto max-w-md text-xs text-muted">
                  1) Saving your 6-step business intake · 2) Fetching live search-interest demand curve ({geoCode || "Worldwide"}) · 3) Matching Central &amp; State government schemes, subsidies &amp; loans · 4) Generating your end-to-end validation &amp; 90-day launch plan.
                </p>
              </div>
            )}

            {runError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose/30 bg-rose/10 p-4 text-xs text-rose">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold">Could not complete analysis</p>
                  <p className="mt-0.5">{runError}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={runAnalysis}>Retry</Button>
              </div>
            )}

            {!running && !activeResult && !runError && (
              <div className="rounded-2xl border border-dashed border-line-strong p-8 text-center">
                <Sparkles className="mx-auto size-8 text-violet" />
                <h3 className="mt-3 font-display text-base font-bold text-fg">Launch Your Live AI + Google Trends Report</h3>
                <p className="mx-auto mt-1 max-w-lg text-xs text-muted">
                  Analyzes all 5 steps of your business details together with regional Google Trends demand data for{" "}
                  <strong>{cityLocality || "your market"}</strong>.
                </p>
                <Button className="mt-4" onClick={runAnalysis} icon={<Sparkles className="size-4" />}>
                  Run Live Google Trends + Gemini AI Analysis
                </Button>
              </div>
            )}

            {!running && activeResult && (
              <div className="space-y-6">
                {/* Verdict Banner */}
                <div className={cn("rounded-2xl border p-5", VERDICT_META[activeResult.report.verdict].banner)}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={VERDICT_META[activeResult.report.verdict].tone}>
                          {VERDICT_META[activeResult.report.verdict].label}
                        </Badge>
                        <Badge tone="blue">Readiness {Math.round(activeResult.report.overall_readiness_score)}/100</Badge>
                        <Badge tone="neutral">{activeResult.report.confidence} confidence</Badge>
                        <Badge tone="teal">{activeResult.report.model_name}</Badge>
                        <Badge tone="neutral">{activeResult.report.usage.totalTokens} tokens · {(activeResult.report.latency_ms / 1000).toFixed(1)}s</Badge>
                      </div>
                      <h3 className="font-display text-xl font-bold text-fg">{activeResult.report.verdict_headline}</h3>
                      <p className="text-sm leading-relaxed text-fg/90">{activeResult.report.executive_summary}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {can.write && activeResult.id && (
                        <Button
                          size="sm"
                          loading={actionBusy === "apply-all"}
                          onClick={applyFullWorkspace}
                          icon={<Rocket className="size-3.5" />}
                        >
                          Auto-Build Full Workspace
                        </Button>
                      )}
                      <WhatsAppChatButton
                        compact
                        stage="discovery_blueprint"
                        title={ideaTitle || "Business Discovery Blueprint"}
                        label="WhatsApp Advisor"
                        message={`Hi Thryeve Team! I just completed my 6-Step Discovery for "${ideaTitle || "my business"}" in ${cityLocality || "India"} (Readiness ${Math.round(activeResult.report.overall_readiness_score)}/100). Please help me with Government Schemes, Subsidies, Loan & Launch!`}
                        tenantId={tenant.id}
                        businessId={businessId}
                        userId={user.id}
                      />
                      <Button size="sm" variant="secondary" onClick={() => window.print()} icon={<Printer className="size-3.5" />}>
                        Print / PDF
                      </Button>
                      <Button size="sm" variant="secondary" onClick={runAnalysis} icon={<Sparkles className="size-3.5" />}>
                        Re-Run
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Live Google Trends Chart & Interpretation */}
                <Card>
                  <CardHeader
                    title="Regional Search Demand Signal"
                    subtitle={
                      activeResult.trends
                        ? `${activeResult.trends.providerName} · ${activeResult.trends.geography} · ${activeResult.trends.timeWindow} · Retrieved ${formatDate(activeResult.trends.retrievedAt)}`
                        : "Live Trends lookup note"
                    }
                    icon={<TrendingUp className="size-4" />}
                    action={
                      <div className="flex items-center gap-2">
                        <Badge tone="blue">Momentum: {activeResult.report.trends_interpretation.momentum.replace("_", " ")}</Badge>
                        {activeResult.trends?.sourceUrl && (
                          <a
                            href={activeResult.trends.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue hover:underline"
                          >
                            Source <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                    }
                  />

                  {activeResult.trendsError && (
                    <Notice tone="amber" title="Google Trends Lookup Caveat" icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />}>
                      {activeResult.trendsError}
                    </Notice>
                  )}

                  {activeResult.trends && (
                    <div className="space-y-4">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {activeResult.trends.summaries.map((s, idx) => (
                          <div key={s.query} className="rounded-xl border border-line bg-bg-soft p-3 text-xs">
                            <p className="flex items-center gap-2 font-display text-sm font-bold text-fg">
                              <span className="size-2.5 rounded-full" style={{ background: LINE_COLORS[idx % LINE_COLORS.length] }} />
                              {s.query}
                            </p>
                            <div className="mt-2 grid grid-cols-3 gap-2">
                              <div><p className="text-[10px] uppercase text-muted">Avg</p><p className="font-display text-base font-bold">{s.average}</p></div>
                              <div><p className="text-[10px] uppercase text-muted">Peak</p><p className="font-display text-base font-bold text-teal">{s.peak}</p><p className="truncate text-[10px] text-muted">{s.peakDate}</p></div>
                              <div><p className="text-[10px] uppercase text-muted">Latest</p><p className="font-display text-base font-bold text-blue">{s.latest}</p></div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {trendsChartData.length > 0 && (
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={trendsChartData} margin={{ top: 8, right: 14, left: 0, bottom: 8 }}>
                              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                              <XAxis dataKey="dateLabel" tick={{ fill: "var(--muted)", fontSize: 11 }} interval="preserveStartEnd" />
                              <YAxis domain={[0, 100]} tick={{ fill: "var(--muted)", fontSize: 11 }} width={32} />
                              <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line-strong)", borderRadius: 12, fontSize: 12 }} />
                              <Legend wrapperStyle={{ fontSize: 12 }} />
                              {activeResult.trends.queries.map((q, idx) => (
                                <Line key={q} type="monotone" dataKey={q} name={`${q} (0–100 index)`} stroke={LINE_COLORS[idx % LINE_COLORS.length]} strokeWidth={2.2} dot={false} />
                              ))}
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 space-y-2 text-xs">
                    <p className="text-sm text-fg">{activeResult.report.trends_interpretation.summary}</p>
                    {activeResult.report.trends_interpretation.peak_insight && (
                      <p className="text-muted"><strong className="text-fg">Seasonality / Peak:</strong> {activeResult.report.trends_interpretation.peak_insight}</p>
                    )}
                    <Notice tone="blue" icon={<Info className="mt-0.5 size-4 shrink-0 text-blue" />}>
                      {activeResult.report.trends_interpretation.caveats}
                    </Notice>
                  </div>
                </Card>

                {/* Recommended Business Opportunities */}
                <Card>
                  <CardHeader
                    title="AI-Evaluated Business Opportunities (Tailored to Your 6-Step Profile)"
                    subtitle="Save any option directly into your workspace shortlist for side-by-side comparison"
                    icon={<Compass className="size-4" />}
                  />
                  <div className="grid gap-4 lg:grid-cols-3">
                    {activeResult.report.recommended_opportunities.map((opp, i) => (
                      <div key={i} className="flex flex-col justify-between rounded-2xl border border-line bg-bg-soft p-4 space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Badge tone="blue">{opp.category}</Badge>
                            <Badge tone="violet">Demand {Math.round(opp.demand_score)}/10</Badge>
                          </div>
                          <h4 className="font-display text-base font-bold text-fg">{opp.title}</h4>
                          <p className="text-xs leading-relaxed text-muted">{opp.fit_reason}</p>
                          {opp.key_differentiator && (
                            <p className="rounded-lg border border-teal/25 bg-teal/6 px-2.5 py-1.5 text-[11px] text-fg">
                              <strong className="text-teal">Edge:</strong> {opp.key_differentiator}
                            </p>
                          )}
                          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                            <div className="rounded-lg bg-surface p-2 border border-line">
                              <span className="text-muted block">Est. Investment</span>
                              <strong className="text-fg">{opp.est_investment ? formatMoney(opp.est_investment, currency, true) : "—"}</strong>
                            </div>
                            <div className="rounded-lg bg-surface p-2 border border-line">
                              <span className="text-muted block">Est. Monthly Rev</span>
                              <strong className="text-fg">{opp.est_monthly_revenue ? formatMoney(opp.est_monthly_revenue, currency, true) : "—"}</strong>
                            </div>
                          </div>
                        </div>
                        {can.write && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={actionBusy === `opp-${opp.title}`}
                            onClick={() => saveRecommendedOpp(opp)}
                            icon={<BookmarkPlus className="size-3.5" />}
                          >
                            Save to Shortlist
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Validation Blueprint (Ready to Launch in Validation Lab!) */}
                <Card>
                  <CardHeader
                    title="Step 2 Ready: Validation Test Page & Decision Blueprint"
                    subtitle="Turn this analysis straight into a live public /e/[slug] test page with UTM tracking & lead capture"
                    icon={<FlaskConical className="size-4" />}
                    action={
                      can.write && (
                        <Button
                          size="sm"
                          loading={actionBusy === "experiment"}
                          onClick={createValidationExperiment}
                          icon={<FlaskConical className="size-3.5" />}
                        >
                          Create Experiment in Validation Lab
                        </Button>
                      )
                    }
                  />
                  <div className="grid gap-4 lg:grid-cols-12">
                    <div className="space-y-3 rounded-xl border border-line bg-bg-soft p-4 text-xs lg:col-span-7">
                      <p className="font-display text-base font-bold text-fg">{activeResult.report.validation_blueprint.experiment_name}</p>
                      <p><strong className="text-fg">Hypothesis:</strong> <span className="text-muted">{activeResult.report.validation_blueprint.hypothesis}</span></p>
                      <p><strong className="text-fg">Offer:</strong> <span className="text-muted">{activeResult.report.validation_blueprint.offer}</span></p>
                      <div className="rounded-xl border border-violet/25 bg-surface p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-violet">Suggested Test Page Copy</p>
                        <p className="mt-1 font-display text-sm font-bold text-fg">{activeResult.report.validation_blueprint.landing_headline}</p>
                        <p className="mt-0.5 text-muted">{activeResult.report.validation_blueprint.landing_subtext}</p>
                        <span className="mt-2 inline-block rounded-lg bg-violet px-3 py-1 text-[11px] font-semibold text-white">
                          {activeResult.report.validation_blueprint.cta_label}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge tone="blue">Target ≥ {activeResult.report.validation_blueprint.success_threshold_pct}%</Badge>
                        <Badge tone="neutral">Min {activeResult.report.validation_blueprint.min_sample} visitors</Badge>
                        {activeResult.report.validation_blueprint.suggested_pilot_budget && (
                          <Badge tone="amber">Pilot: {activeResult.report.validation_blueprint.suggested_pilot_budget}</Badge>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2.5 lg:col-span-5 text-xs">
                      <div className="rounded-xl border border-green/30 bg-green/8 p-3">
                        <p className="font-bold text-green">GO — Launch Criteria</p>
                        <p className="mt-0.5 text-fg/90">{activeResult.report.validation_blueprint.go_criteria}</p>
                      </div>
                      <div className="rounded-xl border border-amber/30 bg-amber/8 p-3">
                        <p className="font-bold text-amber">IMPROVE &amp; RETEST Criteria</p>
                        <p className="mt-0.5 text-fg/90">{activeResult.report.validation_blueprint.improve_criteria}</p>
                      </div>
                      <div className="rounded-xl border border-rose/30 bg-rose/8 p-3">
                        <p className="font-bold text-rose">STOP / PIVOT Criteria</p>
                        <p className="mt-0.5 text-fg/90">{activeResult.report.validation_blueprint.stop_criteria}</p>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Unit Economics & Loan/Funding Guidance */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <Card>
                    <CardHeader title="Unit Economics & Break-Even Assessment" icon={<Calculator className="size-4" />} />
                    <div className="space-y-2.5 text-xs">
                      <p className="text-sm font-semibold text-fg">{activeResult.report.unit_economics_review.verdict}</p>
                      <p className="text-muted"><strong className="text-fg">Margin review:</strong> {activeResult.report.unit_economics_review.contribution_margin_notes}</p>
                      <p className="text-muted"><strong className="text-fg">Break-even:</strong> {activeResult.report.unit_economics_review.break_even_notes}</p>
                      {activeResult.report.unit_economics_review.capital_risk_flags.length > 0 && (
                        <div className="rounded-xl border border-amber/25 bg-amber/8 p-3">
                          <p className="font-semibold text-amber">Capital &amp; Margin Risk Flags</p>
                          <ul className="mt-1 list-disc pl-4 text-muted space-y-0.5">
                            {activeResult.report.unit_economics_review.capital_risk_flags.map((f, i) => <li key={i}>{f}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  </Card>

                  <Card>
                    <CardHeader
                      title="Loan & Funding Readiness Guidance"
                      icon={<Landmark className="size-4" />}
                      action={
                        can.write && (
                          <Button size="sm" variant="secondary" loading={actionBusy === "dpr"} onClick={saveBusinessPlanDpr} icon={<FileText className="size-3.5" />}>
                            Save as DPR Draft
                          </Button>
                        )
                      }
                    />
                    <div className="space-y-2.5 text-xs">
                      <p className="text-sm text-fg">{activeResult.report.loan_and_funding_guidance.readiness_summary}</p>
                      <div>
                        <p className="font-semibold text-fg">Priority Documents</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {activeResult.report.loan_and_funding_guidance.priority_documents.map((d, i) => (
                            <Badge key={i} tone="blue">{d}</Badge>
                          ))}
                        </div>
                      </div>
                      {activeResult.report.loan_and_funding_guidance.scheme_categories_to_verify.length > 0 && (
                        <p className="text-muted">
                          <strong className="text-fg">Schemes to verify officially:</strong>{" "}
                          {activeResult.report.loan_and_funding_guidance.scheme_categories_to_verify.join(" · ")}
                        </p>
                      )}
                      <Notice tone="amber">{activeResult.report.loan_and_funding_guidance.disclaimer}</Notice>
                    </div>
                  </Card>
                </div>

                {/* Government Schemes, Loans & Subsidies Matched from Live Catalog */}
                {activeResult.report.government_schemes_and_subsidies && (
                  <Card className="border-green/30">
                    <CardHeader
                      title="Government Schemes, Loans & Subsidies for Your Business"
                      subtitle="Matched from verified Central & State MSME schemes — automatically saved to your Govt Schemes Tracker"
                      icon={<Award className="size-4 text-green" />}
                      action={
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" onClick={() => router.push("/app/schemes")} icon={<Landmark className="size-3.5" />}>
                            Open Schemes Tracker
                          </Button>
                          <WhatsAppChatButton
                            compact
                            stage="discovery_govt_schemes"
                            title={ideaTitle}
                            label="Subsidy Help on WhatsApp"
                            message={`Hi Thryeve Team! I want help applying for the matched Government Schemes & Subsidies for "${ideaTitle}" in ${cityLocality || "India"}: ${(activeResult.report.government_schemes_and_subsidies.eligible_schemes ?? []).map((s) => s.scheme_name).slice(0, 3).join(", ")}.`}
                            tenantId={tenant.id}
                            businessId={businessId}
                            userId={user.id}
                          />
                        </div>
                      }
                    />
                    <div className="space-y-4 text-xs">
                      <p className="text-sm leading-relaxed text-fg">
                        {activeResult.report.government_schemes_and_subsidies.summary}
                      </p>
                      {activeResult.report.government_schemes_and_subsidies.estimated_subsidy_impact && (
                        <div className="rounded-xl border border-green/30 bg-green/8 p-3 font-medium text-fg">
                          <strong className="text-green">Indicative Subsidy &amp; Cost-Saving Impact: </strong>
                          {activeResult.report.government_schemes_and_subsidies.estimated_subsidy_impact}
                        </div>
                      )}

                      <div className="grid gap-3 md:grid-cols-2">
                        {activeResult.report.government_schemes_and_subsidies.eligible_schemes.map((sc, idx) => (
                          <div key={idx} className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-bg-soft p-4">
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone={sc.benefit_type === "subsidy" || sc.benefit_type === "grant" ? "green" : "blue"}>
                                  {sc.benefit_type.replaceAll("_", " ").toUpperCase()}
                                </Badge>
                                <Badge tone={sc.level === "state" ? "violet" : "neutral"}>
                                  {sc.level === "state" ? "State Scheme" : "Central Govt"}
                                </Badge>
                                {sc.max_loan_or_grant && <Badge tone="teal">{sc.max_loan_or_grant}</Badge>}
                              </div>
                              <p className="font-display text-sm font-bold text-fg">{sc.scheme_name}</p>
                              {sc.authority && <p className="text-[11px] text-muted">{sc.authority}</p>}
                              <p className="font-semibold text-green">{sc.subsidy_or_benefit}</p>
                              <p className="text-muted"><strong className="text-fg">Why it fits:</strong> {sc.why_eligible}</p>
                              {sc.required_documents.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {sc.required_documents.slice(0, 5).map((d, di) => (
                                    <Badge key={di} tone="neutral">{d}</Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                              {sc.official_url && (
                                <a
                                  href={sc.official_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-blue hover:bg-bg"
                                >
                                  Official Portal <ExternalLink className="size-3" />
                                </a>
                              )}
                              <WhatsAppChatButton
                                compact
                                stage="discovery_scheme_item"
                                title={sc.scheme_name}
                                label="Ask on WhatsApp"
                                message={`Hi Thryeve Team! Please help me apply for "${sc.scheme_name}" for my "${ideaTitle}" business in ${cityLocality || "India"}.`}
                                tenantId={tenant.id}
                                businessId={businessId}
                                userId={user.id}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {activeResult.report.government_schemes_and_subsidies.registration_benefits.length > 0 && (
                        <div className="rounded-xl border border-blue/20 bg-blue/6 p-3">
                          <p className="font-semibold text-blue">Key Registrations &amp; Statutory Benefits</p>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                            {activeResult.report.government_schemes_and_subsidies.registration_benefits.map((rb, i) => (
                              <li key={i}>{rb}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <Notice tone="amber">{activeResult.report.government_schemes_and_subsidies.disclaimer}</Notice>
                    </div>
                  </Card>
                )}

                {/* End-to-End Idea -> Build -> Launch -> Repay Benefits */}
                {(activeResult.report.idea_to_launch_benefits?.length ?? 0) > 0 && (
                  <Card>
                    <CardHeader
                      title="Idea → Build → Launch → Repay Founder Benefits"
                      subtitle="Complete lifecycle advantage inside your Thryeve OS workspace"
                      icon={<Sparkles className="size-4 text-violet" />}
                    />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      {activeResult.report.idea_to_launch_benefits.map((b, i) => (
                        <div key={i} className="rounded-xl border border-line bg-bg-soft p-3 text-xs space-y-1.5">
                          <Badge tone={i % 2 === 0 ? "blue" : "teal"}>{b.stage}</Badge>
                          <p className="font-display text-sm font-bold text-fg">{b.benefit_headline}</p>
                          <p className="text-muted leading-relaxed">{b.action_to_take}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                {/* 4-Phase 90-Day Execution Roadmap (Image 10!) */}
                {activeResult.report.roadmap_90d.length > 0 && (
                  <Card>
                    <CardHeader
                      title="90-Day Execution Roadmap (Phase 1 to Phase 4)"
                      subtitle="Push these milestones directly into your Prepare & Launch 30/60/90 board"
                      icon={<Rocket className="size-4" />}
                      action={
                        can.write && (
                          <Button size="sm" variant="secondary" loading={actionBusy === "roadmap"} onClick={seedRoadmapTasks} icon={<Rocket className="size-3.5" />}>
                            Add Tasks to Launch Board
                          </Button>
                        )
                      }
                    />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {activeResult.report.roadmap_90d.map((ph, idx) => (
                        <div key={idx} className="rounded-xl border border-line bg-bg-soft p-3.5 text-xs">
                          <Badge tone={idx === 0 ? "blue" : idx === 1 ? "green" : idx === 2 ? "amber" : "violet"}>
                            {ph.horizon_days}-Day Horizon
                          </Badge>
                          <p className="mt-2 font-display text-sm font-bold text-fg">{ph.phase}</p>
                          <p className="mt-0.5 text-muted">{ph.focus}</p>
                          <ul className="mt-2.5 space-y-1.5">
                            {ph.tasks.map((t, j) => (
                              <li key={j} className="flex items-start gap-1.5 text-fg/90">
                                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-teal" />
                                <span>{t}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                {/* Explainable AI Transparency Grid */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-teal/25 bg-teal/6 p-4 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-teal"><CheckCircle2 className="size-3.5" /> Evidence Used</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
                      {activeResult.report.evidence_used.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-amber/25 bg-amber/6 p-4 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-amber"><Info className="size-3.5" /> Assumptions (To Verify)</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
                      {activeResult.report.assumptions.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-blue/25 bg-blue/6 p-4 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-blue"><HelpCircle className="size-3.5" /> Unknowns &amp; Data Gaps</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
                      {activeResult.report.unknowns.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-rose/25 bg-rose/6 p-4 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-rose"><ShieldAlert className="size-3.5" /> Key Risks</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
                      {activeResult.report.risks.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Wizard Footer Nav */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <Button
            type="button"
            variant="secondary"
            disabled={step === 1 || running}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5 | 6) : s))}
            icon={<ArrowLeft className="size-4" />}
          >
            Previous Step
          </Button>

          <div className="flex items-center gap-2">
            {step < 5 && (
              <Button type="button" onClick={nextStep} icon={<ArrowRight className="size-4" />}>
                Next: Step {step + 1}
              </Button>
            )}
            {step === 5 && (
              <Button type="button" loading={running} onClick={runAnalysis} icon={<Sparkles className="size-4" />}>
                Run Live Google Trends + Gemini AI Analysis
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Saved 6-Step Discovery Reports History */}
      {history && history.length > 0 && (
        <Card>
          <CardHeader
            title="Saved 6-Step Discovery Reports"
            subtitle="Re-open any previous live Google Trends + Gemini AI evaluation"
            icon={<History className="size-4" />}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {history.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col justify-between rounded-xl border p-3.5 text-xs transition",
                  activeResult?.id === item.id ? "border-blue bg-blue/6" : "border-line bg-bg-soft hover:border-line-strong",
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    {item.verdict && <Badge tone={VERDICT_META[item.verdict].tone}>{VERDICT_META[item.verdict].label}</Badge>}
                    <span className="text-[10px] text-muted">{formatDate(item.created_at)}</span>
                  </div>
                  <p className="font-display text-sm font-bold text-fg">{item.title}</p>
                  <p className="text-muted">
                    {item.geography || item.geo_code} · Keywords: {(item.keywords ?? []).join(", ")}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      if (item.ai_report) {
                        setActiveResult({
                          id: item.id,
                          trends: item.trends_data,
                          trendsError: null,
                          report: item.ai_report,
                        });
                        setStep(6);
                      }
                    }}
                    icon={<Target className="size-3.5" />}
                  >
                    Open Report
                  </Button>
                  {can.write && (
                    <button
                      type="button"
                      onClick={() => deleteSavedReport(item.id)}
                      className="rounded-lg p-1.5 text-muted hover:text-rose"
                      aria-label="Delete report"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
