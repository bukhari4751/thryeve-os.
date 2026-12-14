import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  fetchGoogleTrends,
  getTrendsProviderStatus,
  TrendsProviderError,
  TrendsQuerySchema,
} from "@/lib/trends-provider";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  return NextResponse.json(getTrendsProviderStatus());
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  try {
    const parsed = TrendsQuerySchema.parse(body);
    const tenantId =
      typeof body === "object" && body && "tenantId" in body && typeof (body as { tenantId?: unknown }).tenantId === "string"
        ? (body as { tenantId: string }).tenantId
        : null;
    const result = await fetchGoogleTrends(parsed);

    // Log real Trends telemetry for Platform Admin (best-effort)
    await supabase
      .from("trends_requests")
      .insert({
        tenant_id: tenantId,
        user_id: data.user.id,
        provider: result.providerName,
        query: parsed.q,
        geography: result.geography,
        time_window: result.timeWindow,
        points_count: result.points.length,
        status: "success",
      })
      .then(() => undefined, () => undefined);

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid query parameters", code: "VALIDATION_ERROR" },
        { status: 400 },
      );
    }
    if (err instanceof TrendsProviderError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Unexpected error querying trends provider" }, { status: 500 });
  }
}
