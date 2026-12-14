import { z } from "zod";

export const TRENDS_TIMEFRAMES = [
  { value: "now 7-d", label: "Past 7 days" },
  { value: "today 1-m", label: "Past 30 days" },
  { value: "today 3-m", label: "Past 90 days" },
  { value: "today 12-m", label: "Past 12 months" },
  { value: "today 5-y", label: "Past 5 years" },
] as const;

export const TRENDS_GEOS = [
  { value: "IN", label: "India (All India)" },
  { value: "IN-DL", label: "Delhi (IN-DL)" },
  { value: "IN-MH", label: "Maharashtra (IN-MH)" },
  { value: "IN-KA", label: "Karnataka (IN-KA)" },
  { value: "IN-GJ", label: "Gujarat (IN-GJ)" },
  { value: "IN-RJ", label: "Rajasthan (IN-RJ)" },
  { value: "IN-JK", label: "Jammu & Kashmir (IN-JK)" },
  { value: "IN-PB", label: "Punjab (IN-PB)" },
  { value: "IN-HR", label: "Haryana (IN-HR)" },
  { value: "IN-UP", label: "Uttar Pradesh (IN-UP)" },
  { value: "IN-TN", label: "Tamil Nadu (IN-TN)" },
  { value: "IN-TG", label: "Telangana (IN-TG)" },
  { value: "IN-WB", label: "West Bengal (IN-WB)" },
  { value: "IN-KL", label: "Kerala (IN-KL)" },
  { value: "IN-MP", label: "Madhya Pradesh (IN-MP)" },
  { value: "IN-BR", label: "Bihar (IN-BR)" },
  { value: "IN-CH", label: "Chandigarh (IN-CH)" },
  { value: "", label: "Worldwide" },
  { value: "US", label: "United States (US)" },
  { value: "GB", label: "United Kingdom (GB)" },
  { value: "AE", label: "United Arab Emirates (AE)" },
] as const;

export const TRENDS_PROPERTIES = [
  { value: "", label: "Web Search" },
  { value: "youtube", label: "YouTube Search" },
  { value: "news", label: "Google News" },
  { value: "froogle", label: "Google Shopping" },
] as const;

export const TrendsQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, "Enter at least one keyword")
    .max(200, "Query is too long")
    .refine(
      (val) => {
        const terms = val
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
        return terms.length >= 1 && terms.length <= 5;
      },
      { message: "Provide between 1 and 5 comma-separated keywords." },
    ),
  geo: z
    .string()
    .trim()
    .max(10)
    .regex(/^[A-Za-z0-9-]*$/, "Invalid geography code")
    .default("IN"),
  date: z
    .enum(["now 7-d", "today 1-m", "today 3-m", "today 12-m", "today 5-y"])
    .default("today 12-m"),
  gprop: z.enum(["", "youtube", "news", "froogle"]).default(""),
});

export type TrendsQueryInput = z.infer<typeof TrendsQuerySchema>;

export type TrendsPoint = {
  dateLabel: string;
  isoDate: string;
  partial: boolean;
  values: Record<string, number>;
};

export type TrendsKeywordSummary = {
  query: string;
  average: number;
  peak: number;
  peakDate: string;
  latest: number;
  latestDate: string;
  pointCount: number;
};

export type TrendsResult = {
  providerId: "official_google_trends" | "serpapi_google_trends";
  providerName: string;
  queries: string[];
  geography: string;
  timeWindow: string;
  searchType: string;
  retrievedAt: string;
  sourceUrl: string | null;
  points: TrendsPoint[];
  summaries: TrendsKeywordSummary[];
  limitations: string;
};

export type TrendsProviderStatus = {
  configured: boolean;
  providerId: "official_google_trends" | "serpapi_google_trends" | null;
  providerName: string | null;
  requiredEnvVars: string[];
};

export const TRENDS_LIMITATIONS =
  "Google Trends values are normalized relative search interest (0–100) within the selected geography, search property, and timeframe. They do NOT represent absolute search volume, customer counts, purchase intent, or total addressable market size.";

export function getTrendsProviderStatus(env: NodeJS.ProcessEnv = process.env): TrendsProviderStatus {
  if (env.GOOGLE_TRENDS_API_BASE_URL?.trim() && env.GOOGLE_TRENDS_API_KEY?.trim()) {
    return {
      configured: true,
      providerId: "official_google_trends",
      providerName: "Official Google Trends API",
      requiredEnvVars: [],
    };
  }
  if (env.SERPAPI_API_KEY?.trim()) {
    return {
      configured: true,
      providerId: "serpapi_google_trends",
      providerName: "SerpApi (Google Trends)",
      requiredEnvVars: [],
    };
  }
  return {
    configured: false,
    providerId: null,
    providerName: null,
    requiredEnvVars: ["SERPAPI_API_KEY", "GOOGLE_TRENDS_API_BASE_URL + GOOGLE_TRENDS_API_KEY"],
  };
}

type SerpTimelineItem = {
  date?: string;
  timestamp?: string | number;
  partial_data?: boolean;
  values?: Array<{
    query?: string;
    value?: string | number;
    extracted_value?: number;
  }>;
};

type SerpApiResponse = {
  error?: string;
  search_metadata?: {
    status?: string;
    processed_at?: string;
    google_trends_url?: string;
  };
  interest_over_time?: {
    timeline_data?: SerpTimelineItem[];
    averages?: Array<{ query?: string; value?: string | number }>;
  };
};

function searchTypeLabel(gprop: string): string {
  return TRENDS_PROPERTIES.find((p) => p.value === gprop)?.label ?? "Web Search";
}

function parseNumericIndex(v: { extracted_value?: number; value?: string | number }): number {
  if (typeof v.extracted_value === "number" && Number.isFinite(v.extracted_value)) {
    return v.extracted_value;
  }
  if (typeof v.value === "number" && Number.isFinite(v.value)) return v.value;
  if (typeof v.value === "string") {
    if (v.value.trim() === "<1") return 0.5;
    const n = Number(v.value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export function normalizeSerpApiTrends(
  raw: SerpApiResponse,
  input: TrendsQueryInput,
  providerId: "official_google_trends" | "serpapi_google_trends" = "serpapi_google_trends",
  providerName = "SerpApi (Google Trends)",
): TrendsResult {
  const queries = input.q
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const timeline = raw.interest_over_time?.timeline_data ?? [];
  const points: TrendsPoint[] = timeline.map((row) => {
    const ts = Number(row.timestamp);
    const isoDate =
      Number.isFinite(ts) && ts > 0
        ? new Date(ts * 1000).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    const values: Record<string, number> = {};
    for (const item of row.values ?? []) {
      const key = item.query?.trim() || queries[0] || "query";
      values[key] = parseNumericIndex(item);
    }

    return {
      dateLabel: (row.date ?? isoDate).replace(/\u2009/g, " "),
      isoDate,
      partial: Boolean(row.partial_data),
      values,
    };
  });

  const reportedQueries = Array.from(
    new Set(points.flatMap((p) => Object.keys(p.values))),
  );
  const finalQueries = reportedQueries.length > 0 ? reportedQueries : queries;

  const avgLookup = new Map<string, number>();
  for (const a of raw.interest_over_time?.averages ?? []) {
    if (a.query && a.value !== undefined) {
      const n = Number(a.value);
      if (Number.isFinite(n)) avgLookup.set(a.query.trim(), n);
    }
  }

  const summaries: TrendsKeywordSummary[] = finalQueries.map((q) => {
    const series = points
      .filter((p) => p.values[q] !== undefined)
      .map((p) => ({ val: p.values[q], dateLabel: p.dateLabel }));

    if (series.length === 0) {
      return { query: q, average: 0, peak: 0, peakDate: "—", latest: 0, latestDate: "—", pointCount: 0 };
    }

    let peak = series[0].val;
    let peakDate = series[0].dateLabel;
    let sum = 0;
    for (const pt of series) {
      sum += pt.val;
      if (pt.val > peak) {
        peak = pt.val;
        peakDate = pt.dateLabel;
      }
    }
    const last = series[series.length - 1];
    const computedAvg = Number((sum / series.length).toFixed(1));
    return {
      query: q,
      average: avgLookup.get(q) ?? computedAvg,
      peak,
      peakDate,
      latest: last.val,
      latestDate: last.dateLabel,
      pointCount: series.length,
    };
  });

  return {
    providerId,
    providerName,
    queries: finalQueries,
    geography: input.geo ? input.geo.toUpperCase() : "Worldwide",
    timeWindow: input.date,
    searchType: searchTypeLabel(input.gprop),
    retrievedAt: new Date().toISOString(),
    sourceUrl: raw.search_metadata?.google_trends_url ?? null,
    points,
    summaries,
    limitations: TRENDS_LIMITATIONS,
  };
}

export class TrendsProviderError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = "TRENDS_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function fetchGoogleTrends(
  rawInput: TrendsQueryInput,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TrendsResult> {
  const input = TrendsQuerySchema.parse(rawInput);
  const status = getTrendsProviderStatus(env);

  if (!status.configured || !status.providerId) {
    throw new TrendsProviderError(
      "Google Trends provider is not configured on this server. Add SERPAPI_API_KEY (or authorized GOOGLE_TRENDS_API_BASE_URL + GOOGLE_TRENDS_API_KEY) to apps/web/.env.local and restart the server.",
      503,
      "NOT_CONFIGURED",
    );
  }

  const normalizedQ = input.q
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .join(",");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    if (status.providerId === "official_google_trends") {
      const base = env.GOOGLE_TRENDS_API_BASE_URL!.trim().replace(/\/+$/, "");
      const url = new URL(base);
      url.searchParams.set("q", normalizedQ);
      if (input.geo) url.searchParams.set("geo", input.geo.toUpperCase());
      url.searchParams.set("date", input.date);
      if (input.gprop) url.searchParams.set("gprop", input.gprop);

      const res = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${env.GOOGLE_TRENDS_API_KEY!.trim()}`,
          "x-api-key": env.GOOGLE_TRENDS_API_KEY!.trim(),
        },
        signal: controller.signal,
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as SerpApiResponse;
      if (!res.ok) {
        throw new TrendsProviderError(
          json.error || `Official Google Trends API returned HTTP ${res.status}`,
          res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502,
          "UPSTREAM_ERROR",
        );
      }
      return normalizeSerpApiTrends(json, input, "official_google_trends", "Official Google Trends API");
    }

    // SerpApi Google Trends Engine
    const url = new URL("https://serpapi.com/search.json");
    url.searchParams.set("engine", "google_trends");
    url.searchParams.set("data_type", "TIMESERIES");
    url.searchParams.set("q", normalizedQ);
    url.searchParams.set("date", input.date);
    url.searchParams.set("hl", "en");
    if (input.geo) url.searchParams.set("geo", input.geo.toUpperCase());
    if (input.gprop) url.searchParams.set("gprop", input.gprop);
    url.searchParams.set("api_key", env.SERPAPI_API_KEY!.trim());

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });

    const json = (await res.json().catch(() => ({}))) as SerpApiResponse;
    if (!res.ok || json.error) {
      const msg = json.error || `SerpApi returned HTTP ${res.status}`;
      const code = res.status === 401 || /invalid api key/i.test(msg) ? "INVALID_API_KEY" : res.status === 429 ? "RATE_LIMITED" : "UPSTREAM_ERROR";
      throw new TrendsProviderError(msg, res.status === 401 ? 401 : res.status === 429 ? 429 : 502, code);
    }

    return normalizeSerpApiTrends(json, input, "serpapi_google_trends", "SerpApi (Google Trends)");
  } catch (err) {
    if (err instanceof TrendsProviderError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new TrendsProviderError("Google Trends request timed out after 15 seconds.", 504, "TIMEOUT");
    }
    throw new TrendsProviderError(err instanceof Error ? err.message : "Failed to reach trends provider.", 502, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}
