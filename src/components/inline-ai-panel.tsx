"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Info, Sparkles } from "lucide-react";
import { Badge, Button, Field, Modal, Notice, Textarea, type Tone } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { useToast } from "@/components/hooks";
import type { AiDecisionOutput, AiWorkflowId } from "@/lib/ai-gateway";
import { cn, errorMessage } from "@/lib/utils";

const CONF_TONE: Record<"low" | "medium" | "high", Tone> = { high: "green", medium: "amber", low: "rose" };

export function InlineAiAssist({
  workflow,
  buttonLabel = "Ask Gemini AI",
  title = "Gemini AI Co-Pilot",
  defaultPrompt = "",
  options,
  applyLabel,
  onApply,
  size = "sm",
  variant = "secondary",
}: {
  workflow: AiWorkflowId;
  buttonLabel?: string;
  title?: string;
  defaultPrompt?: string;
  options?: { channel?: string; format?: string; audience?: string };
  applyLabel?: string;
  onApply?: (output: AiDecisionOutput) => Promise<void> | void;
  size?: "sm" | "md";
  variant?: "primary" | "secondary" | "outline";
}) {
  const { tenant, businessId, profile } = useWorkspace();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [locale, setLocale] = useState<"en" | "hi">(profile.locale ?? "en");
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<AiDecisionOutput | null>(null);

  async function run(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          businessId,
          workflow,
          locale,
          prompt: prompt.trim() || defaultPrompt,
          options,
        }),
      });
      const json = (await res.json()) as AiDecisionOutput & { error?: string };
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      setOutput(json);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleApply() {
    if (!output || !onApply) return;
    setApplying(true);
    try {
      await onApply(output);
      setOpen(false);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setApplying(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        icon={<Sparkles className="size-4 text-violet" />}
        onClick={() => {
          setPrompt(defaultPrompt);
          setOpen(true);
        }}
      >
        {buttonLabel}
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title={title} size="lg">
        <div className="space-y-4">
          <form onSubmit={run} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted">Analyzes your workspace data to generate grounded, actionable recommendations.</p>
              <div className="flex shrink-0 rounded-lg border border-line bg-bg-soft p-0.5 text-xs">
                {(["en", "hi"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLocale(l)}
                    className={cn("rounded-md px-2 py-1 font-medium", locale === l ? "bg-violet text-white" : "text-muted")}
                  >
                    {l === "en" ? "EN" : "हिं"}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Goal / Context (optional)">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe what you want Gemini to analyze or draft…"
              />
            </Field>
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-3 text-xs text-rose">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
                Close
              </Button>
              <Button type="submit" size="sm" loading={loading} icon={<Sparkles className="size-3.5" />}>
                {loading ? "Analyzing…" : "Run Gemini AI"}
              </Button>
            </div>
          </form>

          {output && (
            <div className="space-y-4 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={CONF_TONE[output.confidence]}>{output.confidence} confidence</Badge>
                  <Badge tone="teal">{output.model_name}</Badge>
                  <Badge tone="neutral">{output.usage.totalTokens} tokens</Badge>
                </div>
                {onApply && (
                  <Button size="sm" loading={applying} onClick={handleApply} icon={<CheckCircle2 className="size-3.5" />}>
                    {applyLabel || "Apply to Workspace"}
                  </Button>
                )}
              </div>

              <div className="rounded-xl border border-line bg-bg-soft p-3.5 text-sm leading-relaxed text-fg">
                {output.summary}
              </div>

              {output.recommendations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Recommendations</p>
                  {output.recommendations.map((r, i) => (
                    <div key={i} className="rounded-xl border border-line bg-surface p-3 text-xs">
                      <p className="font-semibold text-fg">{r.title}</p>
                      <p className="mt-0.5 text-muted">{r.detail}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <Notice tone="teal" title="Evidence Used" icon={<CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-teal" />}>
                  <ul className="list-disc pl-3.5 space-y-0.5">
                    {(output.evidence.length ? output.evidence : ["No prior records found."]).map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </Notice>
                <Notice tone="amber" title="Assumptions & Unknowns" icon={<HelpCircle className="mt-0.5 size-3.5 shrink-0 text-amber" />}>
                  <ul className="list-disc pl-3.5 space-y-0.5">
                    {[...output.assumptions, ...output.unknowns].slice(0, 6).map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </Notice>
              </div>

              {output.risks.length > 0 && (
                <Notice tone="blue" title="Risks & Next Actions" icon={<Info className="mt-0.5 size-3.5 shrink-0 text-blue" />}>
                  <p>{output.next_actions.join(" · ")}</p>
                </Notice>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
