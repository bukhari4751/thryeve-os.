"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  FileText,
  FlaskConical,
  HelpCircle,
  Info,
  Landmark,
  Megaphone,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Notice,
  PageHeader,
  Select,
  Textarea,
  type Tone,
} from "@/components/ui";
import { useAsync, useToast } from "@/components/hooks";
import { useWorkspace } from "@/components/workspace";
import {
  AI_WORKFLOWS,
  type AiDecisionOutput,
  type AiGatewayStatus,
  type AiWorkflowId,
} from "@/lib/ai-gateway";
import { cn, errorMessage, formatDate, slugify } from "@/lib/utils";

const WORKFLOW_ICON: Record<AiWorkflowId, typeof Sparkles> = {
  discover_opportunities: Compass,
  evidence_summary: TrendingUp,
  validation_hypothesis: FlaskConical,
  business_plan: Landmark,
  content_draft: Megaphone,
  lead_summary: Target,
  loan_insight: PiggyBank,
};

const CONFIDENCE_TONE: Record<"low" | "medium" | "high", Tone> = {
  high: "green",
  medium: "amber",
  low: "rose",
};

const PRIORITY_TONE: Record<"low" | "medium" | "high", Tone> = {
  high: "rose",
  medium: "amber",
  low: "blue",
};

export default function AiCopilotPage() {
  const { supabase, tenant, businessId, business, profile, can } = useWorkspace();
  const toast = useToast();
  const router = useRouter();

  const { data: status, loading: statusLoading } = useAsync<AiGatewayStatus>(async () => {
    const res = await fetch("/api/ai/assist", { cache: "no-store" });
    if (!res.ok) throw new Error("Could not check AI gateway status");
    return (await res.json()) as AiGatewayStatus;
  }, []);

  const [workflow, setWorkflow] = useState<AiWorkflowId>("discover_opportunities");
  const [locale, setLocale] = useState<"en" | "hi">(profile.locale ?? "en");
  const [prompt, setPrompt] = useState("");
  const [channel, setChannel] = useState("instagram");
  const [format, setFormat] = useState("post");
  const [audience, setAudience] = useState("");
  const [running, setRunning] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [copied, setCopied] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [output, setOutput] = useState<AiDecisionOutput | null>(null);

  const selectedWorkflow = AI_WORKFLOWS.find((w) => w.id === workflow) ?? AI_WORKFLOWS[0];
  const configured = Boolean(status?.configured);

  async function handleRun(e: FormEvent) {
    e.preventDefault();
    setRunError(null);
    setRunning(true);
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          businessId,
          workflow,
          locale,
          prompt: prompt.trim(),
          options: workflow === "content_draft" ? { channel, format, audience: audience.trim() || undefined } : undefined,
        }),
      });
      const json = (await res.json()) as AiDecisionOutput & { error?: string };
      if (!res.ok) throw new Error(json.error || `AI request failed (${res.status})`);
      setOutput(json);
      toast("success", `Generated structured analysis with ${json.model_name}`);
    } catch (err) {
      setRunError(errorMessage(err));
    } finally {
      setRunning(false);
    }
  }

  async function saveContentDraft() {
    if (!output?.draft || !can.write) return;
    setSavingDraft(true);
    try {
      const { error } = await supabase.from("content_items").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        title: output.draft.title?.trim() || `AI Draft · ${business?.name ?? tenant.name}`,
        channel,
        format,
        language: locale,
        audience: audience.trim() || null,
        brief: prompt.trim() || output.summary,
        caption: output.draft.caption?.trim() || output.summary,
        cta: output.draft.cta?.trim() || null,
        status: "draft",
      });
      if (error) throw error;
      toast("success", "Saved as Draft in Content Studio (requires approval before publishing).");
      router.push("/app/content");
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSavingDraft(false);
    }
  }

  async function saveValidationDraft() {
    if (!output?.draft || !can.write) return;
    setSavingDraft(true);
    try {
      const name = output.draft.title?.trim() || `Validation Test · ${business?.name ?? tenant.name}`;
      const slug = `${slugify(name) || "test"}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: inserted, error } = await supabase
        .from("validation_experiments")
        .insert({
          tenant_id: tenant.id,
          business_id: businessId,
          name,
          hypothesis: output.draft.hypothesis?.trim() || output.summary,
          offer: output.draft.offer?.trim() || null,
          landing_headline: output.draft.headline?.trim() || name,
          landing_subtext: output.draft.subtext?.trim() || output.summary,
          cta_label: output.draft.cta?.trim() || "Join the waitlist",
          status: "draft",
          public_slug: slug,
        })
        .select("id")
        .single();
      if (error) throw error;
      toast("success", "Saved experiment draft in Validation Lab.");
      if (inserted?.id) router.push(`/app/validate/${inserted.id}`);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSavingDraft(false);
    }
  }

  async function copyReport() {
    if (!output) return;
    const text = [
      `# ${selectedWorkflow.label} (${output.model_name} · ${output.prompt_version})`,
      `Generated: ${output.generated_at} | Confidence: ${output.confidence}`,
      "",
      `## Summary`,
      output.summary,
      "",
      `## Recommendations`,
      ...output.recommendations.map((r) => `- [${r.priority.toUpperCase()}] ${r.title}: ${r.detail}`),
      "",
      `## Evidence Used`,
      ...output.evidence.map((x) => `- ${x}`),
      "",
      `## Assumptions`,
      ...output.assumptions.map((x) => `- ${x}`),
      "",
      `## Unknowns & Gaps`,
      ...output.unknowns.map((x) => `- ${x}`),
      "",
      `## Risks`,
      ...output.risks.map((x) => `- ${x}`),
      "",
      `## Next Actions`,
      ...output.next_actions.map((x) => `- ${x}`),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Explainable Decision Support · Live Gemini Gateway"
        title="Thryeve AI Co-Pilot"
        description={
          business
            ? `Grounded in your workspace records for ${business.name}. Every output separates observed evidence, assumptions, unknowns, and risks.`
            : `Grounded in your workspace records across ${tenant.name}. Never fabricates market statistics, citations, or loan approvals.`
        }
        actions={
          statusLoading ? (
            <Badge tone="neutral">Checking AI…</Badge>
          ) : configured ? (
            <Badge tone="teal">
              <CheckCircle2 className="size-3" /> Thryeve AI Active
            </Badge>
          ) : (
            <Badge tone="amber">AI unavailable</Badge>
          )
        }
      />

      <Notice tone="violet" title="Explainable AI & Human-in-the-Loop Guarantee" icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-violet" />}>
        Thryeve AI analyzes only your private workspace records, automatically redacts sensitive ID/card details, and never publishes posts, approves spend, or submits applications without your confirmation.
      </Notice>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Workflow Picker */}
        <div className="space-y-2 lg:col-span-4">
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">Choose a workflow</p>
          {AI_WORKFLOWS.map((wf) => {
            const Icon = WORKFLOW_ICON[wf.id];
            const active = wf.id === workflow;
            return (
              <button
                key={wf.id}
                type="button"
                onClick={() => {
                  setWorkflow(wf.id);
                  setRunError(null);
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition",
                  active
                    ? "border-violet/50 bg-gradient-to-r from-violet/15 to-blue/8 text-fg"
                    : "border-line bg-surface hover:border-line-strong text-muted",
                )}
              >
                <div className={cn("grid size-9 shrink-0 place-items-center rounded-xl", active ? "bg-violet text-white" : "bg-surface-2 text-muted")}>
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-sm font-semibold text-fg">{wf.label}</p>
                  </div>
                  <p className="mt-0.5 text-[11px] text-violet">{wf.stage}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{wf.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Prompt Form + Structured Output */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader
              title={selectedWorkflow.label}
              subtitle={`Reads live ${selectedWorkflow.stage} records for ${business ? business.name : "all workspace businesses"}`}
              icon={<Sparkles className="size-4" />}
              action={
                <div className="flex rounded-lg border border-line bg-bg-soft p-0.5 text-xs">
                  {(["en", "hi"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLocale(l)}
                      className={cn("rounded-md px-2.5 py-1 font-medium transition", locale === l ? "bg-violet text-white" : "text-muted hover:text-fg")}
                    >
                      {l === "en" ? "English" : "हिन्दी"}
                    </button>
                  ))}
                </div>
              }
            />

            <form onSubmit={handleRun} className="space-y-4">
              {workflow === "content_draft" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Channel">
                    <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
                      <option value="instagram">Instagram</option>
                      <option value="facebook">Facebook</option>
                      <option value="linkedin">LinkedIn</option>
                      <option value="youtube">YouTube</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="x">X (Twitter)</option>
                      <option value="blog">Blog</option>
                    </Select>
                  </Field>
                  <Field label="Format">
                    <Select value={format} onChange={(e) => setFormat(e.target.value)}>
                      <option value="post">Post</option>
                      <option value="reel">Reel</option>
                      <option value="story">Story</option>
                      <option value="carousel">Carousel</option>
                      <option value="video">Video Script</option>
                      <option value="article">Article</option>
                    </Select>
                  </Field>
                  <Field label="Target Audience">
                    <Input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. Local homeowners, MSME buyers" />
                  </Field>
                </div>
              )}

              <Field
                label="Your specific goal or question (optional)"
                hint="Leave blank to analyze your full current workspace snapshot for this workflow."
              >
                <Textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    workflow === "content_draft"
                      ? "e.g. Announce our weekend launch offer with a warm, trustworthy tone…"
                      : workflow === "validation_hypothesis"
                        ? "e.g. Test whether local offices will pre-order healthy lunch boxes at ₹180…"
                        : "Ask anything specific about your real business records…"
                  }
                />
              </Field>

              {runError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-3 text-xs text-rose">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{runError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-muted">
                  Model: <span className="font-mono text-fg">{status?.defaultModel ?? "gemini-3.5-flash-lite"}</span> · Prompt{" "}
                  <span className="font-mono text-fg">{status?.promptVersion ?? "thryeve-ai-v1.0"}</span>
                </p>
                <Button type="submit" loading={running} disabled={!configured} icon={<Sparkles className="size-4" />}>
                  {running ? "Analyzing workspace…" : "Run AI Analysis"}
                </Button>
              </div>
            </form>
          </Card>

          {/* Structured Explainable Output */}
          {output && (
            <Card className="space-y-5 border-violet/30">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={CONFIDENCE_TONE[output.confidence]}>{output.confidence} confidence</Badge>
                    <Badge tone="teal">{output.model_name}</Badge>
                    <Badge tone="neutral">{output.prompt_version}</Badge>
                    <Badge tone="neutral">{output.usage.totalTokens} tokens · {(output.latency_ms / 1000).toFixed(1)}s</Badge>
                  </div>
                  <p className="text-[11px] text-muted">Generated {formatDate(output.generated_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={copyReport} icon={copied ? <Check className="size-3.5 text-green" /> : <Copy className="size-3.5" />}>
                    {copied ? "Copied" : "Copy Report"}
                  </Button>
                  {workflow === "content_draft" && output.draft && can.write && (
                    <Button size="sm" loading={savingDraft} onClick={saveContentDraft} icon={<BookmarkPlus className="size-3.5" />}>
                      Save Draft to Content Studio
                    </Button>
                  )}
                  {workflow === "validation_hypothesis" && output.draft && can.write && (
                    <Button size="sm" loading={savingDraft} onClick={saveValidationDraft} icon={<BookmarkPlus className="size-3.5" />}>
                      Save Draft to Validation Lab
                    </Button>
                  )}
                </div>
              </div>

              {/* Summary */}
              <div>
                <h3 className="font-display text-sm font-semibold text-fg">Executive Summary</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-fg/95">{output.summary}</p>
              </div>

              {/* Optional Generated Draft Card */}
              {output.draft && Object.values(output.draft).some(Boolean) && (
                <div className="rounded-2xl border border-teal/30 bg-teal/6 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-teal">
                      <FileText className="size-3.5" /> Generated Draft (Review Before Use)
                    </p>
                    <Badge tone="amber">Draft · Unapproved</Badge>
                  </div>
                  {output.draft.title && <p className="font-display text-base font-semibold text-fg">{output.draft.title}</p>}
                  {output.draft.hypothesis && <p className="text-xs text-muted"><span className="font-semibold text-fg">Hypothesis:</span> {output.draft.hypothesis}</p>}
                  {output.draft.offer && <p className="text-xs text-muted"><span className="font-semibold text-fg">Offer:</span> {output.draft.offer}</p>}
                  {output.draft.headline && <p className="text-sm font-semibold text-fg">{output.draft.headline}</p>}
                  {output.draft.subtext && <p className="text-xs text-muted">{output.draft.subtext}</p>}
                  {output.draft.caption && <p className="whitespace-pre-wrap rounded-xl border border-line bg-bg/70 p-3 text-sm text-fg">{output.draft.caption}</p>}
                  {output.draft.cta && <p className="text-xs font-medium text-violet">CTA: {output.draft.cta}</p>}
                </div>
              )}

              {/* Recommendations */}
              {output.recommendations.length > 0 && (
                <div>
                  <h3 className="mb-2.5 font-display text-sm font-semibold text-fg">Recommendations</h3>
                  <div className="space-y-2.5">
                    {output.recommendations.map((rec, i) => (
                      <div key={i} className="rounded-xl border border-line bg-bg-soft p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-fg">{rec.title}</p>
                          <Badge tone={PRIORITY_TONE[rec.priority]}>{rec.priority} priority</Badge>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted">{rec.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Evidence vs Assumptions vs Unknowns vs Risks */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-teal/25 bg-teal/6 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-teal">
                    <CheckCircle2 className="size-3.5" /> Evidence Cited (Workspace Data)
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
                    {(output.evidence.length ? output.evidence : ["No workspace records supplied yet."]).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber/25 bg-amber/6 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber">
                    <Info className="size-3.5" /> Assumptions (Unverified)
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
                    {(output.assumptions.length ? output.assumptions : ["None listed."]).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-blue/25 bg-blue/6 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-blue">
                    <HelpCircle className="size-3.5" /> Unknowns &amp; Missing Evidence
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
                    {(output.unknowns.length ? output.unknowns : ["None listed."]).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-rose/25 bg-rose/6 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-rose">
                    <AlertTriangle className="size-3.5" /> Risks &amp; Caveats
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
                    {(output.risks.length ? output.risks : ["None listed."]).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Next Actions */}
              {output.next_actions.length > 0 && (
                <div className="rounded-xl border border-line bg-bg-soft p-4">
                  <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-violet">Immediate Next Actions</h3>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-fg">
                    {output.next_actions.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
