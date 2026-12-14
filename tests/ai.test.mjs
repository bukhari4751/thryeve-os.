import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_PROMPT_VERSION,
  AiGatewayError,
  checkAiRateLimit,
  getAiGatewayStatus,
  redactPii,
  runAiWorkflow,
} from "../src/lib/ai-gateway.ts";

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

test("redactPii strips PAN, 12-digit IDs, cards and password pairs", () => {
  const raw = "PAN ABCDE1234F Aadhaar 1234 5678 9012 password: secret123";
  const cleaned = redactPii(raw);
  assert.doesNotMatch(cleaned, /ABCDE1234F/);
  assert.doesNotMatch(cleaned, /1234 5678 9012/);
  assert.doesNotMatch(cleaned, /secret123/);
  assert.match(cleaned, /\[REDACTED_PAN\]/);
  assert.match(cleaned, /\[REDACTED_ID_NUMBER\]/);
});

test("getAiGatewayStatus and unconfigured error gate work truthfully", async () => {
  const off = getAiGatewayStatus({});
  assert.equal(off.configured, false);

  await assert.rejects(
    () =>
      runAiWorkflow({
        workflow: "discover_opportunities",
        locale: "en",
        userPrompt: "Test",
        workspaceContext: {},
        env: {},
      }),
    (err) => err instanceof AiGatewayError && err.status === 503 && err.code === "NOT_CONFIGURED",
  );
});

test("checkAiRateLimit allows up to 20 calls in window then blocks 21st", () => {
  const uid = `rate-test-${Date.now()}`;
  const now = Date.now();
  for (let i = 0; i < 20; i++) {
    assert.equal(checkAiRateLimit(uid, now + i), true);
  }
  assert.equal(checkAiRateLimit(uid, now + 21), false);
});

test("LIVE Gemini AI Gateway returns validated structured decision output", async () => {
  const env = loadLocalEnv();
  assert.ok(env.AI_API_KEY, "AI_API_KEY must be set in .env.local");

  const result = await runAiWorkflow({
    workflow: "validation_hypothesis",
    locale: "en",
    userPrompt: "Design a quick validation test for a fresh cold-pressed juice subscription in Pune.",
    workspaceContext: {
      organization: { name: "Test Workspace", default_currency: "INR" },
      businesses: [{ name: "FreshPress", category: "Food & Beverage", stage: "idea", city: "Pune", state: "Maharashtra" }],
      opportunities: [],
    },
    env,
  });

  assert.equal(result.model_provider, "gemini");
  assert.equal(result.prompt_version, AI_PROMPT_VERSION);
  assert.ok(result.summary.length > 20);
  assert.ok(Array.isArray(result.recommendations) && result.recommendations.length >= 1);
  assert.ok(Array.isArray(result.assumptions));
  assert.ok(Array.isArray(result.evidence));
  assert.ok(Array.isArray(result.unknowns) && result.unknowns.length >= 1);
  assert.ok(Array.isArray(result.risks));
  assert.ok(Array.isArray(result.next_actions) && result.next_actions.length >= 1);
  assert.ok(["low", "medium", "high"].includes(result.confidence));
  assert.ok(result.usage.totalTokens > 0);
  assert.ok(result.draft && (result.draft.hypothesis || result.draft.headline), "Validation workflow should populate draft");
  console.log(`  ↳ Live Gemini OK: model=${result.model_name}, tokens=${result.usage.totalTokens}, latency=${result.latency_ms}ms, confidence=${result.confidence}`);
});
