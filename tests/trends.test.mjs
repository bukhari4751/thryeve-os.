import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchGoogleTrends,
  getTrendsProviderStatus,
  normalizeSerpApiTrends,
  TrendsProviderError,
  TrendsQuerySchema,
} from "../src/lib/trends-provider.ts";

test("getTrendsProviderStatus reports truthful provider state", () => {
  const none = getTrendsProviderStatus({});
  assert.equal(none.configured, false);
  assert.equal(none.providerId, null);

  const serp = getTrendsProviderStatus({ SERPAPI_API_KEY: "test-key" });
  assert.equal(serp.configured, true);
  assert.equal(serp.providerId, "serpapi_google_trends");

  const official = getTrendsProviderStatus({
    SERPAPI_API_KEY: "test-key",
    GOOGLE_TRENDS_API_BASE_URL: "https://example.com/trends",
    GOOGLE_TRENDS_API_KEY: "official-key",
  });
  assert.equal(official.configured, true);
  assert.equal(official.providerId, "official_google_trends");
});

test("TrendsQuerySchema validates 1..5 keywords and rejects invalid geos", () => {
  const ok = TrendsQuerySchema.parse({ q: "coffee, chai", geo: "IN", date: "today 12-m", gprop: "" });
  assert.equal(ok.geo, "IN");

  assert.throws(() => TrendsQuerySchema.parse({ q: "a,b,c,d,e,f", geo: "IN" }));
  assert.throws(() => TrendsQuerySchema.parse({ q: "coffee", geo: "IN; DROP TABLE" }));
});

test("normalizeSerpApiTrends parses real SerpApi interest_over_time schema accurately", () => {
  const sampleSerpPayload = {
    search_metadata: {
      status: "Success",
      google_trends_url: "https://trends.google.com/trends/explore?q=coffee,chai&geo=IN",
    },
    interest_over_time: {
      timeline_data: [
        {
          date: "Nov 29\u2009–\u2009Dec 5, 2026",
          timestamp: "1795910400",
          values: [
            { query: "coffee", value: "70", extracted_value: 70 },
            { query: "chai", value: "<1", extracted_value: 0 },
          ],
        },
        {
          date: "Dec 6\u2009–\u2009Dec 12, 2026",
          timestamp: "1796515200",
          partial_data: true,
          values: [
            { query: "coffee", value: "90", extracted_value: 90 },
            { query: "chai", value: "40", extracted_value: 40 },
          ],
        },
      ],
      averages: [
        { query: "coffee", value: "80" },
        { query: "chai", value: "20" },
      ],
    },
  };

  const out = normalizeSerpApiTrends(sampleSerpPayload, {
    q: "coffee, chai",
    geo: "IN",
    date: "today 12-m",
    gprop: "",
  });

  assert.equal(out.providerName, "SerpApi (Google Trends)");
  assert.equal(out.geography, "IN");
  assert.equal(out.points.length, 2);
  assert.equal(out.points[1].partial, true);
  assert.equal(out.points[0].values.coffee, 70);
  assert.equal(out.summaries[0].peak, 90);
  assert.equal(out.summaries[0].average, 80);
  assert.equal(out.summaries[0].latest, 90);
  assert.match(out.limitations, /not represent absolute search volume/i);
});

test("fetchGoogleTrends rejects cleanly with 503 NOT_CONFIGURED when unconfigured", async () => {
  await assert.rejects(
    () => fetchGoogleTrends({ q: "coffee", geo: "IN", date: "today 12-m", gprop: "" }, {}),
    (err) => err instanceof TrendsProviderError && err.status === 503 && err.code === "NOT_CONFIGURED",
  );
});
