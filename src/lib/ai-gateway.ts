import { z } from "zod";

export const AI_PROMPT_VERSION = "thryeve-ai-v1.0";

export const AI_WORKFLOWS = [
  {
    id: "discover_opportunities",
    label: "Opportunity Ideation",
    description: "Analyze your entrepreneur profile & saved opportunities to surface grounded ideas and gaps.",
    stage: "Discover & Plan",
  },
  {
    id: "evidence_summary",
    label: "Market Evidence Synthesis",
    description: "Synthesize your logged market observations & competitors without fabricating external stats.",
    stage: "Market Intelligence",
  },
  {
    id: "validation_hypothesis",
    label: "Validation Experiment Designer",
    description: "Draft a testable hypothesis, landing page headline/CTA, and minimum sample criteria.",
    stage: "Validation Lab",
  },
  {
    id: "business_plan",
    label: "Business Plan / DPR Outline",
    description: "Generate a structured project outline from your business profile, opportunities & cash flow.",
    stage: "Loan Support",
  },
  {
    id: "content_draft",
    label: "Content Studio Draft",
    description: "Draft channel-ready captions & CTAs in English or Hindi (requires human approval before publishing).",
    stage: "Content Studio",
  },
  {
    id: "lead_summary",
    label: "Lead & Pipeline Insights",
    description: "Summarize your real CRM leads, channel performance, and recommended follow-up steps.",
    stage: "Lead Intelligence",
  },
  {
    id: "loan_insight",
    label: "Loan & Cash-Flow Analysis",
    description: "Explain your debt position & safe prepayment priorities while guarding working capital.",
    stage: "Repay Loan Faster",
  },
] as const;

export type AiWorkflowId = (typeof AI_WORKFLOWS)[number]["id"];

export const AiRequestSchema = z.object({
  tenantId: z.string().uuid(),
  businessId: z.string().uuid().nullable().optional(),
  workflow: z.enum([
    "discover_opportunities",
    "evidence_summary",
    "validation_hypothesis",
    "business_plan",
    "content_draft",
    "lead_summary",
    "loan_insight",
  ]),
  locale: z.enum(["en", "hi"]).default("en"),
  prompt: z.string().trim().max(1500).optional().default(""),
  options: z
    .object({
      channel: z.string().max(40).optional(),
      format: z.string().max(40).optional(),
      audience: z.string().max(160).optional(),
    })
    .optional(),
});

export type AiRequestInput = z.infer<typeof AiRequestSchema>;

const RawModelOutputSchema = z.object({
  summary: z.string().min(1),
  recommendations: z
    .array(
      z.object({
        title: z.string().min(1),
        detail: z.string().min(1),
        priority: z.enum(["high", "medium", "low"]).default("medium"),
      }),
    )
    .default([]),
  assumptions: z.array(z.string()).default([]),
  evidence: z.array(z.string()).default([]),
  unknowns: z.array(z.string()).default([]),
  confidence: z.enum(["low", "medium", "high"]).default("medium"),
  risks: z.array(z.string()).default([]),
  next_actions: z.array(z.string()).default([]),
  draft: z
    .object({
      title: z.string().optional(),
      headline: z.string().optional(),
      subtext: z.string().optional(),
      hypothesis: z.string().optional(),
      caption: z.string().optional(),
      cta: z.string().optional(),
      offer: z.string().optional(),
    })
    .nullable()
    .optional(),
});

export type AiDecisionOutput = z.infer<typeof RawModelOutputSchema> & {
  generated_at: string;
  model_provider: string;
  model_name: string;
  prompt_version: string;
  usage: {
    promptTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  latency_ms: number;
};

export type AiGatewayStatus = {
  configured: boolean;
  provider: string;
  defaultModel: string;
  fallbackModel: string;
  promptVersion: string;
};

export class AiGatewayError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = "AI_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getAiGatewayStatus(env: NodeJS.ProcessEnv = process.env): AiGatewayStatus {
  const provider = (env.AI_PROVIDER || "gemini").trim().toLowerCase();
  const defaultModel = (env.AI_DEFAULT_MODEL || "gemini-3.5-flash-lite").trim();
  const fallbackModel = (env.AI_FALLBACK_MODEL || "gemini-3.5-flash").trim();
  return {
    configured: Boolean(env.AI_API_KEY?.trim()),
    provider,
    defaultModel,
    fallbackModel,
    promptVersion: AI_PROMPT_VERSION,
  };
}

/** Minimizes/redacts sensitive PII before sending text to external LLMs. */
export function redactPii(text: string): string {
  return text
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, "[REDACTED_PAN]")
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "[REDACTED_ID_NUMBER]")
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, "[REDACTED_CARD]")
    .replace(/(password|cvv|otp|pin)\s*[:=]\s*\S+/gi, "$1: [REDACTED]");
}

const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const rateBuckets = new Map<string, number[]>();

export function checkAiRateLimit(userId: string, now = Date.now()): boolean {
  const recent = (rateBuckets.get(userId) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(userId, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(userId, recent);
  return true;
}

const WORKFLOW_INSTRUCTIONS: Record<AiWorkflowId, string> = {
  discover_opportunities:
    "Analyze the user's real entrepreneur profile and existing opportunities. Suggest practical, capital-appropriate business directions or improvements to existing ideas. Highlight budget fit, skill alignment, and what must be validated before spending money. Never promise guaranteed profit.",
  evidence_summary:
    "Synthesize ONLY the user's logged market observations and competitor records. Identify clear demand signals, pricing gaps, and weak spots where evidence is missing or low-confidence. Never invent external market size numbers or fake citations.",
  validation_hypothesis:
    "Design a concrete, low-cost validation experiment based on the user's business/opportunities. Populate the `draft` object with `title` (experiment name), `hypothesis` (clear testable hypothesis), `offer`, `headline` (landing page headline), `subtext` (landing page subtext), and `cta` (CTA button label). State what conversion threshold and minimum sample size should gate a Proceed decision.",
  business_plan:
    "Draft a structured Business Plan / DPR executive outline grounded strictly in the user's recorded business profile, opportunities, and cash-flow data. Clearly label every missing financial assumption inside `assumptions` and `unknowns`. Never imply bank loan approval or scheme eligibility.",
  content_draft:
    "Write a channel-ready content draft tailored to the requested channel, format, audience, and language. Populate the `draft` object with `title`, `caption` (ready to review and edit), and `cta`. Remind the user that human review and explicit approval are required before publishing.",
  lead_summary:
    "Review the user's real leads and pipeline stages. Highlight high-priority follow-ups, channel quality (only where denominator is meaningful), and operational bottlenecks. Never infer sensitive personal attributes about leads.",
  loan_insight:
    "Analyze the user's real active loans, recorded payments, and cash-flow entries. Suggest safe debt-reduction priorities while strictly protecting their working-capital reserve. Clearly state that this is planning support, not regulated financial advice or a lender guarantee.",
};

function buildSystemPrompt(workflow: AiWorkflowId, locale: "en" | "hi"): string {
  const langRule =
    locale === "hi"
      ? "Write all human-readable string values (summary, recommendations, assumptions, evidence, unknowns, risks, next_actions, and draft fields) in clear, natural Hindi (Devanagari script), while keeping JSON keys and enum values (`high`/`medium`/`low`) strictly in English."
      : "Write all human-readable string values in clear, concise English.";

  return [
    "You are the Thryeve OS Explainable Decision-Support Engine.",
    "STRICT TRUTH & SAFETY RULES:",
    "1. Base your `evidence` array strictly on the real workspace JSON provided by the user. If the workspace has empty lists for a category, state clearly in `unknowns` that no real records exist yet — NEVER invent market statistics, citations, competitor names, supplier quotes, scheme eligibility, or bank approval odds.",
    "2. Separate observed workspace facts (`evidence`) from unverified premises (`assumptions`) and missing information (`unknowns`).",
    "3. Never guarantee business profit or loan approval. Never recommend prepaying a loan at the expense of working-capital safety.",
    "4. Output ONLY valid JSON matching the exact schema below with no markdown code fences.",
    langRule,
    `Workflow task (${workflow}): ${WORKFLOW_INSTRUCTIONS[workflow]}`,
    `Required JSON schema:
{
  "summary": "2-4 sentence executive summary",
  "recommendations": [{ "title": "string", "detail": "string", "priority": "high" | "medium" | "low" }],
  "assumptions": ["string"],
  "evidence": ["string — cite exact facts from provided workspace context, or state 'No workspace records supplied yet'"],
  "unknowns": ["string — missing real data needed to increase confidence"],
  "confidence": "low" | "medium" | "high",
  "risks": ["string"],
  "next_actions": ["string — concrete immediate steps"],
  "draft": { "title": "optional", "headline": "optional", "subtext": "optional", "hypothesis": "optional", "caption": "optional", "cta": "optional", "offer": "optional" } | null
}`,
  ].join("\n\n");
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

type GeminiGenerateResponse = {
  error?: { code?: number; message?: string; status?: string };
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
};

async function invokeGeminiModel(
  model: string,
  apiKey: string,
  systemPrompt: string,
  userContent: string,
): Promise<{ text: string; usage: { promptTokens: number; outputTokens: number; totalTokens: number } }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 40000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userContent }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.35,
          maxOutputTokens: 2048,
          thinkingConfig: { thinkingLevel: "MINIMAL" },
        },
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    const json = (await res.json().catch(() => ({}))) as GeminiGenerateResponse;
    if (!res.ok || json.error) {
      const msg = json.error?.message || `Gemini API returned HTTP ${res.status}`;
      throw new AiGatewayError(msg, res.status, res.status === 429 ? "RATE_LIMITED" : res.status === 503 ? "MODEL_UNAVAILABLE" : "UPSTREAM_ERROR");
    }

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? "").join("").trim();
    if (!text) {
      throw new AiGatewayError("Gemini returned an empty response.", 502, "EMPTY_RESPONSE");
    }

    return {
      text,
      usage: {
        promptTokens: json.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: json.usageMetadata?.totalTokenCount ?? 0,
      },
    };
  } catch (err) {
    if (err instanceof AiGatewayError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiGatewayError("AI request timed out after 40 seconds.", 504, "TIMEOUT");
    }
    throw new AiGatewayError(err instanceof Error ? err.message : "Failed to connect to AI provider", 502, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

export async function runAiWorkflow(params: {
  workflow: AiWorkflowId;
  locale: "en" | "hi";
  userPrompt: string;
  workspaceContext: Record<string, unknown>;
  options?: { channel?: string; format?: string; audience?: string };
  env?: NodeJS.ProcessEnv;
}): Promise<AiDecisionOutput> {
  const env = params.env ?? process.env;
  const status = getAiGatewayStatus(env);
  if (!status.configured || !env.AI_API_KEY?.trim()) {
    throw new AiGatewayError(
      "AI Gateway is not configured on this server. Add AI_API_KEY to apps/web/.env.local and restart the server.",
      503,
      "NOT_CONFIGURED",
    );
  }

  const systemPrompt = buildSystemPrompt(params.workflow, params.locale);
  const cleanPrompt = redactPii(params.userPrompt || "Analyze my workspace data and provide actionable next steps.");
  const contextStr = redactPii(JSON.stringify(params.workspaceContext, null, 2)).slice(0, 14000);
  const optionsStr = params.options ? JSON.stringify(params.options) : "{}";

  const userMessage = [
    `User goal / question: ${cleanPrompt}`,
    `Workflow options: ${optionsStr}`,
    `Real Workspace Data (Supabase snapshot):\n${contextStr}`,
  ].join("\n\n");

  const modelsToTry = Array.from(new Set([status.defaultModel, status.fallbackModel, "gemini-3.1-flash-lite"].filter(Boolean)));
  const start = Date.now();
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    try {
      const { text, usage } = await invokeGeminiModel(model, env.AI_API_KEY.trim(), systemPrompt, userMessage);
      const parsedJson = JSON.parse(stripCodeFences(text)) as unknown;
      const validated = RawModelOutputSchema.parse(parsedJson);
      return {
        ...validated,
        generated_at: new Date().toISOString(),
        model_provider: status.provider,
        model_name: model,
        prompt_version: AI_PROMPT_VERSION,
        usage,
        latency_ms: Date.now() - start,
      };
    } catch (err) {
      lastError = err;
      // Retry on fallback model for transient availability/quota/timeout errors
      if (err instanceof AiGatewayError && (err.status === 503 || err.status === 429 || err.status === 404 || err.status === 504)) {
        continue;
      }
      if (err instanceof SyntaxError || err instanceof z.ZodError) {
        throw new AiGatewayError("AI response failed structured output validation. Please retry.", 502, "INVALID_OUTPUT");
      }
      throw err;
    }
  }

  if (lastError instanceof AiGatewayError) throw lastError;
  throw new AiGatewayError("All configured AI models failed to respond.", 503, "ALL_MODELS_FAILED");
}
