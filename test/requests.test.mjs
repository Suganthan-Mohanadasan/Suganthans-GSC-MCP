// What the server actually sends to Google, and what it does with the answer.
// The googleapis client is swapped for a recorder, so nothing leaves the machine.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { google } = require("googleapis");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gsc-mcp-test-"));
const keyFile = path.join(dir, "key.json");
// Shaped like a service account key. Nothing here is ever sent to Google.
fs.writeFileSync(keyFile, JSON.stringify({ type: "service_account", client_email: "test@example.iam.gserviceaccount.com", private_key: "not a key" }));
process.env.GSC_KEY_FILE = keyFile;
process.env.GSC_SITE_URL = "sc-domain:example.com";
delete process.env.GSC_AUTH_MODE;
delete process.env.GSC_SITE_URLS;
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

// A recorder in place of the Search Console client. `answer` decides the rows for each request.
const sent = [];
let answer = () => [];
let listed = [];
google.searchconsole = () => ({
  searchanalytics: {
    query: async ({ siteUrl, requestBody }) => {
      sent.push({ siteUrl, ...requestBody });
      const rows = answer({ siteUrl, ...requestBody });
      if (rows instanceof Error) throw rows;
      const page = rows.slice(requestBody.startRow, requestBody.startRow + requestBody.rowLimit);
      return { data: page.length ? { rows: page } : {} };
    },
  },
  sites: { list: async () => ({ data: { siteEntry: listed } }) },
});
const reset = (fn = () => []) => {
  sent.length = 0;
  answer = fn;
};

const analytics = require("../dist/analytics.js");
const { aiCountsByPage, aiCountsForProperty } = require("../dist/genai/attach.js");
const { advancedSearchAnalytics } = require("../dist/tools/advanced-search-analytics.js");
const { multiSiteDashboard } = require("../dist/tools/multi-site-dashboard.js");
const { withSiteUrl } = require("../dist/auth.js");

const RANGE = { startDate: "2026-11-01", endDate: "2026-11-30" };
const row = (key, clicks, impressions, extra = {}) => ({ keys: [key], clicks, impressions, ctr: impressions ? clicks / impressions : 0, ...extra });

test("an ordinary request is what it was before 2.6, and pages through every row", async () => {
  const rows = [row("a", 5, 100, { position: 3.2 }), row("b", 4, 90, { position: 7 }), row("c", 3, 80), row("d", 2, 70, { position: 9 }), row("e", 1, 60, { position: 11 })];
  reset(() => rows);
  const got = await analytics.fetchAllRows({ ...RANGE, dimensions: ["page"], rowLimit: 2 });
  assert.equal(got.length, 5);
  assert.deepEqual(got.map((r) => r.position), [3.2, 7, 0, 9, 11], "a missing position reads as 0 here, as it always did");
  assert.deepEqual(sent.map((s) => s.startRow), [0, 2, 4]);
  for (const s of sent) {
    assert.deepEqual(Object.keys(s).sort(), ["dataState", "dimensionFilterGroups", "dimensions", "endDate", "rowLimit", "siteUrl", "startDate", "startRow"].sort());
    assert.equal(s.dataState, "all");
    assert.equal(s.siteUrl, "sc-domain:example.com");
    assert.equal("scope" in s, false, "the older tools never send a scope");
    assert.equal("type" in s, false, "the type is only sent when a tool asks for one");
  }
  reset(() => rows);
  await analytics.fetchAllRows({ ...RANGE, dimensions: ["query"], type: "image" });
  assert.equal(sent[0].type, "image");
  assert.equal(sent[0].rowLimit, 25000);
});

test("an AI request adds the scope and nothing else, and its rows carry no position", async () => {
  reset(() => [row("https://example.com/a/", 2, 40), row("https://example.com/b/", 0, 10)]);
  const got = await analytics.fetchGenAiRows({ ...RANGE, dimensions: ["page"], type: "web" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].scope, "generativeAi");
  assert.equal(sent[0].dataState, "all");
  assert.deepEqual(got, [
    { keys: ["https://example.com/a/"], clicks: 2, impressions: 40, ctr: 0.05 },
    { keys: ["https://example.com/b/"], clicks: 0, impressions: 10, ctr: 0 },
  ]);
  // A request Google would refuse is stopped before it is sent.
  reset();
  await assert.rejects(() => analytics.fetchGenAiRows({ ...RANGE, dimensions: ["query"] }), /does not break generative AI data down by query/);
  await assert.rejects(() => analytics.fetchGenAiRows({ ...RANGE, dimensions: ["page"], type: "image" }), /exists for web, webMultimodal, discover only/);
  assert.equal(sent.length, 0);
});

test("a request grouped by hour asks for Google's hourly data", async () => {
  reset(() => [row("2026-12-14T09:00:00-08:00", 1, 30)]);
  await analytics.fetchGenAiRows({ startDate: "2026-12-12", endDate: "2026-12-14", dimensions: ["hour"] });
  await analytics.fetchAllRows({ startDate: "2026-12-12", endDate: "2026-12-14", dimensions: ["page", "HOUR"] });
  await analytics.fetchAllRows({ startDate: "2026-12-12", endDate: "2026-12-14", dimensions: ["page", "date"] });
  assert.deepEqual(sent.map((s) => s.dataState), ["hourlyAll", "hourlyAll", "all"]);
});

test("the AI helpers for the older tools return null when there is nothing to add", async () => {
  // Rows: counts per address exactly as Google gives it. A section link keeps its own numbers,
  // because the older tools list section links as rows of their own.
  reset(() => [row("https://example.com/a/", 2, 40), row("https://example.com/a/#part", 0, 5), row("https://example.com/b/", 1, 10)]);
  const byPage = await aiCountsByPage(RANGE);
  assert.deepEqual([...byPage.entries()], [
    ["https://example.com/a/", { clicks: 2, impressions: 40 }],
    ["https://example.com/a/#part", { clicks: 0, impressions: 5 }],
    ["https://example.com/b/", { clicks: 1, impressions: 10 }],
  ]);
  assert.deepEqual(sent[0].dimensions, ["page"]);

  reset(() => [row("2026-11-01", 2, 40), row("2026-11-02", 3, 60)]);
  assert.deepEqual(await aiCountsForProperty(RANGE), { clicks: 5, impressions: 100 });
  assert.deepEqual(sent[0].dimensions, ["date"]);

  // A row of zeros for each day is how Google reports a property with no AI data: no counts, not zeros.
  reset(() => [row("2026-11-01", 0, 0), row("2026-11-02", 0, 0)]);
  assert.equal(await aiCountsForProperty(RANGE), null);
  reset(() => []);
  assert.equal(await aiCountsForProperty(RANGE), null);
  // A failed call, the same.
  reset(() => new Error("403"));
  assert.equal(await aiCountsForProperty(RANGE), null);
  assert.equal(await aiCountsByPage(RANGE), null);
  // A period that starts before the data does is not asked for at all.
  reset(() => [row("2026-05-01", 1, 1)]);
  assert.equal(await aiCountsForProperty({ startDate: "2026-05-01", endDate: "2026-05-31" }), null);
  assert.equal(await aiCountsByPage({ startDate: "2026-05-17", endDate: "2026-06-30" }), null);
  assert.equal(sent.length, 0);
});

test("advanced_search_analytics keeps the two scopes apart", async () => {
  reset((req) => (req.scope === "generativeAi" ? [row("https://example.com/a/", 2, 40), row("https://example.com/b/", 9, 20)] : [row("a query", 5, 100, { position: 3.24 })]));
  const overall = await advancedSearchAnalytics(28, ["query"], [], 100, "clicks", "descending");
  assert.equal(overall.scope, "overall");
  assert.deepEqual(overall.rows, [{ keys: ["a query"], clicks: 5, impressions: 100, ctr: 5, position: 3.2 }]);
  assert.equal("scope" in sent[0], false);

  reset((req) => (req.scope === "generativeAi" ? [row("https://example.com/a/", 2, 40), row("https://example.com/b/", 9, 20)] : []));
  const ai = await advancedSearchAnalytics(28, ["page"], [{ dimension: "country", operator: "equals", expression: "gbr" }], 100, "position", "descending", "web", [], "generativeAi");
  assert.equal(ai.scope, "generativeAi");
  assert.deepEqual(ai.rows, [
    { keys: ["https://example.com/b/"], clicks: 9, impressions: 20, ctr: 45 },
    { keys: ["https://example.com/a/"], clicks: 2, impressions: 40, ctr: 5 },
  ]);
  assert.match(ai.note, /Google returns no position for generative AI data, so rows are sorted by clicks\./);
  assert.match(ai.note, /a subset of the overall rows/);
  assert.equal(sent[0].scope, "generativeAi");
  assert.deepEqual(sent[0].dimensionFilterGroups[0].filters, [{ dimension: "country", operator: "equals", expression: "gbr" }]);

  // Hourly rows come from a store that only reaches back about ten days, and the result says so.
  reset(() => [row("2026-12-14T09:00:00-08:00", 1, 30, { position: 4 })]);
  const hourly = await advancedSearchAnalytics(28, ["hour"], [], 100, "clicks", "descending");
  assert.match(hourly.note, /^Google keeps hourly data for about the last ten days/);
  assert.equal(sent[0].dataState, "hourlyAll");
  assert.equal((await advancedSearchAnalytics(28, ["query"], [], 100, "clicks", "descending")).note, undefined);

  // A period that reaches back before 18 May 2026 is shortened, and the result says so.
  reset(() => []);
  const far = await advancedSearchAnalytics(5000, ["date"], [], 100, "clicks", "descending", undefined, [], "generativeAi");
  assert.equal(far.period.startDate, "2026-05-18");
  assert.equal(sent[0].startDate, "2026-05-18");
  assert.match(far.note, /^Generative AI data starts on 2026-05-18, so the period was shortened to begin there\./);
});

test("multi_site_dashboard routes each property, labels platform accounts and adds AI numbers only where there are some", async () => {
  listed = [
    { siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" },
    { siteUrl: "sc-creator-profile:twitter.com/example", permissionLevel: "siteOwner", platformProperty: { platform: "x", handle: "example" } },
  ];
  reset((req) => {
    // The profile has no AI data: Google sends a day of zeros, not an empty list.
    if (req.scope === "generativeAi") return [req.siteUrl === "sc-domain:example.com" ? row(req.startDate, 20, 400) : row(req.startDate, 0, 0)];
    return [row(req.startDate, 100, 2000, { position: 4 })];
  });
  const r = await multiSiteDashboard(["sc-domain:example.com", "sc-creator-profile:twitter.com/example"], 28);
  const [site, profile] = r.sites;
  assert.deepEqual(site.aiAnswers, { clicks: 20, impressions: 400, shareOfClicks: 20, shareOfImpressions: 20 });
  assert.equal("aiAnswers" in profile, false, "no AI rows for the property means no AI block, not zeros");
  assert.deepEqual(profile.property, { type: "platform", platform: "X", handle: "example", label: "X @example" });
  assert.equal(site.property.type, "domain");
  assert.deepEqual(site.current, { clicks: 100, impressions: 2000, ctr: 5, position: 4 });
  // Two overall pulls and one AI pull for each property, each sent to its own property.
  for (const url of ["sc-domain:example.com", "sc-creator-profile:twitter.com/example"]) {
    const mine = sent.filter((s) => s.siteUrl === url);
    assert.deepEqual(mine.map((s) => s.scope || "overall").sort(), ["generativeAi", "overall", "overall"]);
  }

  // An unverified platform account in the list fails with a sentence that names it.
  reset((req) => (req.siteUrl.includes("instagram") ? Object.assign(new Error("User does not have sufficient permission for site."), { code: 403 }) : [row(req.startDate, 1, 10, { position: 2 })]));
  await assert.rejects(
    () => multiSiteDashboard(["sc-domain:example.com", "sc-creator-profile:instagram.com/example"], 28),
    /^Error: Google refused access to sc-creator-profile:instagram\.com\/example\. A platform property can be listed in Search Console before the account is verified/
  );

  // A per call property, as the site_url argument sets it, reaches the request.
  reset(() => []);
  await withSiteUrl("https://other.example/", () => analytics.fetchAllRows({ ...RANGE, dimensions: ["page"] }));
  assert.equal(sent[0].siteUrl, "https://other.example/");
});
