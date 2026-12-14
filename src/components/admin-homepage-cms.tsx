"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ExternalLink, LayoutTemplate, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import { Badge, Button, Card, CardHeader, ErrorState, Field, Input, LoadingBlock, Select, Textarea } from "@/components/ui";
import type {
  CaseStudyMilestone,
  HomepageCaseStudy,
  HomepageImpactMetric,
  HomepageJourneyStep,
  HomepageSettings,
  HomepageTool,
} from "@/lib/homepage";
import { errorMessage } from "@/lib/utils";

type CmsSection = "hero" | "steps" | "tools" | "cases" | "impact";

export function AdminHomepageCms() {
  const { supabase, user } = useWorkspace();
  const toast = useToast();
  const [section, setSection] = useState<CmsSection>("hero");
  const [savingId, setSavingId] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    const [setRes, stepRes, toolRes, caseRes, impRes] = await Promise.all([
      supabase.from("homepage_settings").select("*").eq("id", "default").maybeSingle(),
      supabase.from("homepage_journey_steps").select("*").order("sort_order", { ascending: true }),
      supabase.from("homepage_tools").select("*").order("sort_order", { ascending: true }),
      supabase.from("homepage_case_studies").select("*").order("sort_order", { ascending: true }),
      supabase.from("homepage_impact_metrics").select("*").order("sort_order", { ascending: true }),
    ]);
    return {
      settings: must(setRes) as HomepageSettings | null,
      steps: (must(stepRes) ?? []) as HomepageJourneyStep[],
      tools: (must(toolRes) ?? []) as HomepageTool[],
      cases: (must(caseRes) ?? []) as HomepageCaseStudy[],
      metrics: (must(impRes) ?? []) as HomepageImpactMetric[],
    };
  }, []);

  // Controlled draft edits keyed by table row id
  const [heroDraft, setHeroDraft] = useState<Partial<HomepageSettings> & { popularText?: string }>({});
  const [stepDrafts, setStepDrafts] = useState<Record<string, Partial<HomepageJourneyStep> & { bulletsText?: string }>>({});
  const [toolDrafts, setToolDrafts] = useState<Record<string, Partial<HomepageTool>>>({});
  const [metricDrafts, setMetricDrafts] = useState<Record<string, Partial<HomepageImpactMetric>>>({});
  const [caseDrafts, setCaseDrafts] = useState<Record<string, Partial<HomepageCaseStudy> & { milestonesJson?: string }>>({});

  // Quick-add new case study
  const [addingCase, setAddingCase] = useState(false);
  const [newCaseTitle, setNewCaseTitle] = useState("");
  const [newCaseCity, setNewCaseCity] = useState("");
  const [newCaseLoan, setNewCaseLoan] = useState("₹5–8 lakh business loan approved");

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading && !data) return <LoadingBlock rows={5} />;
  if (!data?.settings) return <ErrorState message="Homepage settings row not found. Run migration 0006_homepage_cms.sql." onRetry={() => reload()} />;

  const settings = { ...data.settings, ...heroDraft };
  const popularText =
    heroDraft.popularText !== undefined
      ? heroDraft.popularText
      : (data.settings.hero_popular_categories ?? []).join(", ");

  async function saveHero() {
    setSavingId("hero");
    try {
      const categories = popularText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const { error: err } = await supabase
        .from("homepage_settings")
        .update({
          brand_name: settings.brand_name,
          brand_tagline: settings.brand_tagline,
          hero_callout: settings.hero_callout,
          hero_headline: settings.hero_headline,
          hero_subtitle: settings.hero_subtitle,
          hero_card_title: settings.hero_card_title,
          hero_card_subtitle: settings.hero_card_subtitle,
          hero_input_placeholder: settings.hero_input_placeholder,
          hero_popular_categories: categories,
          hero_right_badge: settings.hero_right_badge,
          journey_heading: settings.journey_heading,
          journey_script_note: settings.journey_script_note,
          tools_heading: settings.tools_heading,
          tools_subtitle: settings.tools_subtitle,
          impact_heading: settings.impact_heading,
          impact_subtitle: settings.impact_subtitle,
          impact_cta_label: settings.impact_cta_label,
          impact_cta_note: settings.impact_cta_note,
          footer_tagline: settings.footer_tagline,
          footer_script_note: settings.footer_script_note,
          whatsapp_number: (settings.whatsapp_number ?? "").trim(),
          whatsapp_label: (settings.whatsapp_label ?? "Chat on WhatsApp").trim(),
          whatsapp_default_message: (settings.whatsapp_default_message ?? "").trim(),
          whatsapp_enabled: settings.whatsapp_enabled !== false,
          updated_by: user.id,
        })
        .eq("id", "default");
      if (err) throw err;
      setHeroDraft({});
      toast("success", "Homepage settings saved live to Supabase");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  async function saveStep(step: HomepageJourneyStep) {
    setSavingId(step.id);
    try {
      const d = stepDrafts[step.id] ?? {};
      const bullets =
        d.bulletsText !== undefined
          ? d.bulletsText.split("\n").map((s) => s.trim()).filter(Boolean)
          : step.bullets;
      const { error: err } = await supabase
        .from("homepage_journey_steps")
        .update({
          title: d.title ?? step.title,
          subtitle: d.subtitle ?? step.subtitle,
          bullets,
          duration_label: d.duration_label ?? step.duration_label,
          theme_color: d.theme_color ?? step.theme_color,
          target_route: d.target_route ?? step.target_route,
          is_active: d.is_active ?? step.is_active,
        })
        .eq("id", step.id);
      if (err) throw err;
      toast("success", `Step ${step.step_number} updated live`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  async function saveTool(tool: HomepageTool) {
    setSavingId(tool.id);
    try {
      const d = toolDrafts[tool.id] ?? {};
      const { error: err } = await supabase
        .from("homepage_tools")
        .update({
          title: d.title ?? tool.title,
          description: d.description ?? tool.description,
          target_route: d.target_route ?? tool.target_route,
          accent_color: d.accent_color ?? tool.accent_color,
          is_active: d.is_active ?? tool.is_active,
        })
        .eq("id", tool.id);
      if (err) throw err;
      toast("success", `${d.title ?? tool.title} saved`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  async function saveMetric(metric: HomepageImpactMetric) {
    setSavingId(metric.id);
    try {
      const d = metricDrafts[metric.id] ?? {};
      const { error: err } = await supabase
        .from("homepage_impact_metrics")
        .update({
          metric_value: d.metric_value ?? metric.metric_value,
          metric_label: d.metric_label ?? metric.metric_label,
          is_active: d.is_active ?? metric.is_active,
        })
        .eq("id", metric.id);
      if (err) throw err;
      toast("success", "Impact metric updated live");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  async function saveCaseStudy(cs: HomepageCaseStudy) {
    setSavingId(cs.id);
    try {
      const d = caseDrafts[cs.id] ?? {};
      let milestones: CaseStudyMilestone[] = cs.milestones;
      if (d.milestonesJson !== undefined) {
        milestones = JSON.parse(d.milestonesJson) as CaseStudyMilestone[];
      }
      const { error: err } = await supabase
        .from("homepage_case_studies")
        .update({
          title: d.title ?? cs.title,
          image_url: d.image_url ?? cs.image_url,
          milestones,
          is_active: d.is_active ?? cs.is_active,
          is_featured: d.is_featured ?? cs.is_featured,
        })
        .eq("id", cs.id);
      if (err) throw err;
      toast("success", `${d.title ?? cs.title} updated live`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  async function createCaseStudy() {
    if (!newCaseTitle.trim()) return toast("error", "Enter a business example title");
    setSavingId("new-case");
    try {
      const clean = newCaseTitle.trim();
      const slug = `${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;
      const { error: err } = await supabase.from("homepage_case_studies").insert({
        slug,
        title: clean.startsWith("Real Example:") ? clean : `Real Example: ${clean}`,
        badge_label: "Real Example",
        image_url: "/images/home/case-clothing-store.jpg",
        is_featured: false,
        is_active: true,
        sort_order: (data?.cases.length ?? 1) + 1,
        milestones: [
          { icon_key: "lightbulb", accent_color: "blue", label: "Idea", detail: `${clean} in ${newCaseCity || "India"}` },
          { icon_key: "clipboard", accent_color: "sky", label: "Validation", detail: "Live demand test page & waitlist" },
          { icon_key: "landmark", accent_color: "amber", label: "Loan", detail: newCaseLoan || "MSME funding support" },
          { icon_key: "settings", accent_color: "purple", label: "Pre-Launch", detail: "Brand, digital setup & suppliers" },
          { icon_key: "store", accent_color: "pink", label: "Launch", detail: "Launch offers & initial orders" },
          { icon_key: "trending", accent_color: "green", label: "Growth", detail: "Repeat sales & local campaigns" },
          { icon_key: "wallet", accent_color: "teal", label: "Repayment", detail: "Surplus-led faster loan closure" },
        ],
      });
      if (err) throw err;
      setAddingCase(false);
      setNewCaseTitle("");
      setNewCaseCity("");
      toast("success", "New real example added to live homepage database");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  async function deleteCaseStudy(id: string) {
    setSavingId(id);
    try {
      const { error: err } = await supabase.from("homepage_case_studies").delete().eq("id", id);
      if (err) throw err;
      toast("success", "Case study removed");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-blue/12 text-blue">
              <LayoutTemplate className="size-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-fg">Live Public Homepage CMS (Supabase PostgreSQL)</h2>
              <p className="text-xs text-muted">
                Every heading, step card, tool tile, case study, and impact metric on `/` renders live from these tables.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => reload()} icon={<RefreshCw className="size-3.5" />}>
              Reload DB
            </Button>
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              View Live Homepage <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          {[
            { id: "hero", label: "Hero, Headings & Footer" },
            { id: "steps", label: `7-Step Journey (${data.steps.length})` },
            { id: "tools", label: `Tools Strip (${data.tools.length})` },
            { id: "cases", label: `Real Examples (${data.cases.length})` },
            { id: "impact", label: `Impact Metrics (${data.metrics.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as CmsSection)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                section === item.id ? "bg-blue text-white shadow-xs" : "border border-line bg-bg-soft text-muted hover:text-fg"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </Card>

      {/* HERO & HEADINGS */}
      {section === "hero" && (
        <Card>
          <CardHeader
            title="Hero Banner, Section Headings & Footer"
            subtitle="Stored in public.homepage_settings (id = 'default')"
            action={
              <Button size="sm" loading={savingId === "hero"} onClick={saveHero} icon={<Save className="size-4" />}>
                Save Homepage Settings
              </Button>
            }
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Brand Name">
              <Input value={settings.brand_name} onChange={(e) => setHeroDraft((p) => ({ ...p, brand_name: e.target.value }))} />
            </Field>
            <Field label="Header Tagline">
              <Input value={settings.brand_tagline} onChange={(e) => setHeroDraft((p) => ({ ...p, brand_tagline: e.target.value }))} />
            </Field>
            <Field label="Hero Main Headline">
              <Input value={settings.hero_headline} onChange={(e) => setHeroDraft((p) => ({ ...p, hero_headline: e.target.value }))} />
            </Field>
            <Field label="Hero Handwritten Callout (Left Founder)">
              <Input value={settings.hero_callout} onChange={(e) => setHeroDraft((p) => ({ ...p, hero_callout: e.target.value }))} />
            </Field>
            <div className="md:col-span-2">
              <Field label="Hero Subtitle">
                <Textarea rows={2} value={settings.hero_subtitle} onChange={(e) => setHeroDraft((p) => ({ ...p, hero_subtitle: e.target.value }))} />
              </Field>
            </div>
            <Field label="Journey Card Title">
              <Input value={settings.hero_card_title} onChange={(e) => setHeroDraft((p) => ({ ...p, hero_card_title: e.target.value }))} />
            </Field>
            <Field label="Search Input Placeholder">
              <Input value={settings.hero_input_placeholder} onChange={(e) => setHeroDraft((p) => ({ ...p, hero_input_placeholder: e.target.value }))} />
            </Field>
            <Field label="Popular Business Categories (comma-separated)">
              <Input value={popularText} onChange={(e) => setHeroDraft((p) => ({ ...p, popularText: e.target.value }))} />
            </Field>
            <Field label="Right Storefront Floating Badge">
              <Input value={settings.hero_right_badge} onChange={(e) => setHeroDraft((p) => ({ ...p, hero_right_badge: e.target.value }))} />
            </Field>
            <Field label="7-Step Section Heading">
              <Input value={settings.journey_heading} onChange={(e) => setHeroDraft((p) => ({ ...p, journey_heading: e.target.value }))} />
            </Field>
            <Field label="7-Step Handwritten Accent">
              <Input value={settings.journey_script_note} onChange={(e) => setHeroDraft((p) => ({ ...p, journey_script_note: e.target.value }))} />
            </Field>
            <Field label="Tools Section Heading">
              <Input value={settings.tools_heading} onChange={(e) => setHeroDraft((p) => ({ ...p, tools_heading: e.target.value }))} />
            </Field>
            <Field label="Tools Section Subtitle">
              <Input value={settings.tools_subtitle} onChange={(e) => setHeroDraft((p) => ({ ...p, tools_subtitle: e.target.value }))} />
            </Field>
            <Field label="Impact Box Heading">
              <Input value={settings.impact_heading} onChange={(e) => setHeroDraft((p) => ({ ...p, impact_heading: e.target.value }))} />
            </Field>
            <Field label="Impact CTA Button Label">
              <Input value={settings.impact_cta_label} onChange={(e) => setHeroDraft((p) => ({ ...p, impact_cta_label: e.target.value }))} />
            </Field>
            <Field label="Footer Tagline">
              <Input value={settings.footer_tagline} onChange={(e) => setHeroDraft((p) => ({ ...p, footer_tagline: e.target.value }))} />
            </Field>
            <Field label="Footer Handwritten Note">
              <Input value={settings.footer_script_note} onChange={(e) => setHeroDraft((p) => ({ ...p, footer_script_note: e.target.value }))} />
            </Field>
            <Field label="WhatsApp Business Phone (with country code, e.g. 919876543210)">
              <Input
                value={settings.whatsapp_number ?? ""}
                placeholder="919876543210"
                onChange={(e) => setHeroDraft((p) => ({ ...p, whatsapp_number: e.target.value }))}
              />
            </Field>
            <Field label="WhatsApp Button Label">
              <Input
                value={settings.whatsapp_label ?? "Chat on WhatsApp"}
                onChange={(e) => setHeroDraft((p) => ({ ...p, whatsapp_label: e.target.value }))}
              />
            </Field>
            <Field label="WhatsApp Default Chat Message" className="md:col-span-2">
              <Input
                value={settings.whatsapp_default_message ?? ""}
                onChange={(e) => setHeroDraft((p) => ({ ...p, whatsapp_default_message: e.target.value }))}
              />
            </Field>
          </div>
        </Card>
      )}

      {/* 7-STEP JOURNEY */}
      {section === "steps" && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.steps.map((step) => {
            const d = stepDrafts[step.id] ?? {};
            const bulletsText = d.bulletsText !== undefined ? d.bulletsText : (step.bullets ?? []).join("\n");
            return (
              <Card key={step.id}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">Step {step.step_number}</Badge>
                    <p className="font-display text-sm font-bold text-fg">{d.title ?? step.title}</p>
                  </div>
                  <Button size="sm" loading={savingId === step.id} onClick={() => saveStep(step)} icon={<Save className="size-3.5" />}>
                    Save
                  </Button>
                </div>
                <div className="mt-3 space-y-2.5">
                  <Field label="Title">
                    <Input
                      value={d.title ?? step.title}
                      onChange={(e) => setStepDrafts((p) => ({ ...p, [step.id]: { ...p[step.id], title: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Subtitle">
                    <Input
                      value={d.subtitle ?? step.subtitle}
                      onChange={(e) => setStepDrafts((p) => ({ ...p, [step.id]: { ...p[step.id], subtitle: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Checklist Bullets (one per line)">
                    <Textarea
                      rows={4}
                      value={bulletsText}
                      onChange={(e) => setStepDrafts((p) => ({ ...p, [step.id]: { ...p[step.id], bulletsText: e.target.value } }))}
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label="Duration Label">
                      <Input
                        value={d.duration_label ?? step.duration_label}
                        onChange={(e) => setStepDrafts((p) => ({ ...p, [step.id]: { ...p[step.id], duration_label: e.target.value } }))}
                      />
                    </Field>
                    <Field label="Theme Color">
                      <Select
                        value={d.theme_color ?? step.theme_color}
                        onChange={(e) =>
                          setStepDrafts((p) => ({
                            ...p,
                            [step.id]: { ...p[step.id], theme_color: e.target.value as HomepageJourneyStep["theme_color"] },
                          }))
                        }
                      >
                        {["blue", "teal", "amber", "pink", "purple", "green", "azure"].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* TOOLS STRIP */}
      {section === "tools" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {data.tools.map((tool) => {
            const d = toolDrafts[tool.id] ?? {};
            return (
              <Card key={tool.id}>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="teal">#{tool.sort_order}</Badge>
                  <Button size="sm" loading={savingId === tool.id} onClick={() => saveTool(tool)} icon={<Save className="size-3.5" />}>
                    Save
                  </Button>
                </div>
                <div className="mt-3 space-y-2.5">
                  <Field label="Tool Title">
                    <Input
                      value={d.title ?? tool.title}
                      onChange={(e) => setToolDrafts((p) => ({ ...p, [tool.id]: { ...p[tool.id], title: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Description">
                    <Textarea
                      rows={2}
                      value={d.description ?? tool.description}
                      onChange={(e) => setToolDrafts((p) => ({ ...p, [tool.id]: { ...p[tool.id], description: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Portal Route">
                    <Input
                      value={d.target_route ?? tool.target_route}
                      onChange={(e) => setToolDrafts((p) => ({ ...p, [tool.id]: { ...p[tool.id], target_route: e.target.value } }))}
                    />
                  </Field>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* REAL EXAMPLE CASE STUDIES */}
      {section === "cases" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setAddingCase((v) => !v)} icon={<Plus className="size-4" />}>
              Add Real Example
            </Button>
          </div>
          {addingCase && (
            <Card>
              <CardHeader title="Add New Real Example to Homepage Database" />
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Business Example Name">
                  <Input value={newCaseTitle} onChange={(e) => setNewCaseTitle(e.target.value)} placeholder="e.g. Cloud Kitchen" />
                </Field>
                <Field label="City / Region">
                  <Input value={newCaseCity} onChange={(e) => setNewCaseCity(e.target.value)} placeholder="e.g. Jaipur" />
                </Field>
                <Field label="Loan Milestone Note">
                  <Input value={newCaseLoan} onChange={(e) => setNewCaseLoan(e.target.value)} />
                </Field>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setAddingCase(false)}>Cancel</Button>
                <Button size="sm" loading={savingId === "new-case"} onClick={createCaseStudy} icon={<CheckCircle2 className="size-4" />}>
                  Create Example
                </Button>
              </div>
            </Card>
          )}

          {data.cases.map((cs) => {
            const d = caseDrafts[cs.id] ?? {};
            const milestonesJson = d.milestonesJson ?? JSON.stringify(cs.milestones, null, 2);
            return (
              <Card key={cs.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">{cs.slug}</Badge>
                    <p className="font-display text-sm font-bold text-fg">{d.title ?? cs.title}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" loading={savingId === cs.id} onClick={() => saveCaseStudy(cs)} icon={<Save className="size-3.5" />}>
                      Save
                    </Button>
                    {data.cases.length > 1 && (
                      <Button variant="danger" size="sm" onClick={() => deleteCaseStudy(cs.id)} icon={<Trash2 className="size-3.5" />}>
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <Field label="Case Study Title">
                    <Input
                      value={d.title ?? cs.title}
                      onChange={(e) => setCaseDrafts((p) => ({ ...p, [cs.id]: { ...p[cs.id], title: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Image URL">
                    <Input
                      value={d.image_url ?? cs.image_url ?? ""}
                      onChange={(e) => setCaseDrafts((p) => ({ ...p, [cs.id]: { ...p[cs.id], image_url: e.target.value } }))}
                    />
                  </Field>
                  <div className="md:col-span-2">
                    <Field label="7 Journey Milestones (JSON array)">
                      <Textarea
                        rows={7}
                        className="font-mono text-xs"
                        value={milestonesJson}
                        onChange={(e) => setCaseDrafts((p) => ({ ...p, [cs.id]: { ...p[cs.id], milestonesJson: e.target.value } }))}
                      />
                    </Field>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* IMPACT METRICS */}
      {section === "impact" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {data.metrics.map((metric) => {
            const d = metricDrafts[metric.id] ?? {};
            return (
              <Card key={metric.id}>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="green">Metric #{metric.sort_order}</Badge>
                  <Button size="sm" loading={savingId === metric.id} onClick={() => saveMetric(metric)} icon={<Save className="size-3.5" />}>
                    Save
                  </Button>
                </div>
                <div className="mt-3 space-y-2.5">
                  <Field label="Display Value">
                    <Input
                      value={d.metric_value ?? metric.metric_value}
                      onChange={(e) => setMetricDrafts((p) => ({ ...p, [metric.id]: { ...p[metric.id], metric_value: e.target.value } }))}
                    />
                  </Field>
                  <Field label="Caption Label">
                    <Input
                      value={d.metric_label ?? metric.metric_label}
                      onChange={(e) => setMetricDrafts((p) => ({ ...p, [metric.id]: { ...p[metric.id], metric_label: e.target.value } }))}
                    />
                  </Field>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
