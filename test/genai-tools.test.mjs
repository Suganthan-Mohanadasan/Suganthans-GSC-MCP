// The four generative AI tools against a fake Search Console.
import test from "node:test";
import assert from "node:assert/strict";
import { genaiOverview } from "../dist/tools/genai-overview.js";
import { genaiPages } from "../dist/tools/genai-pages.js";
import { clickLossBreakdown } from "../dist/tools/click-loss-breakdown.js";
import { genaiChanges } from "../dist/tools/genai-changes.js";
import { daily, fakeSearchConsole } from "./fixtures/fake-search-console.mjs";

const SITE = "https://example.com";
// Noon UTC on 15 Dec, so "yesterday" is 14 Dec whatever the machine's time zone.
const NOW = () => new Date("2026-12-15T12:00:00Z");
const START = "2026-09-16"; // 90 days ending 14 Dec
const END = "2026-12-14";

function world() {
  return [
    // 2% inside AI answers against 0.5% outside.
    ...daily(START, END, { page: `${SITE}/earner/`, impressions: 1000, clicks: 8, aiImpressions: 200, aiClicks: 4 }),
    // 1% inside against 9.3% outside.
    ...daily(START, END, { page: `${SITE}/loser/`, impressions: 500, clicks: 30, aiImpressions: 200, aiClicks: 2 }),
    ...daily(START, END, { page: `${SITE}/never/`, impressions: 100, clicks: 2, aiImpressions: 40, aiClicks: 0 }),
    ...daily(START, END, { page: `${SITE}/quiet/`, impressions: 300, clicks: 0, aiImpressions: 30, aiClicks: 0 }),
    ...daily(START, END, { page: `${SITE}/plain/`, impressions: 50, clicks: 2, device: "MOBILE" }),
    ...daily(START, END, { page: `${SITE}/tiny/`, impressions: 2, clicks: 0 }),
    // A section link: rides along with its page and never shows in AI data.
    ...daily(START, END, { page: `${SITE}/earner/#setup`, impressions: 400, clicks: 0 }),
    // Most of this page's AI impressions sit on a query Google hides.
    ...daily(START, END, { page: `${SITE}/hidden/`, query: null, impressions: 90, clicks: 1, aiImpressions: 60, aiClicks: 1 }),
    ...daily(START, END, { page: `${SITE}/hidden/`, query: "visible question", impressions: 10, clicks: 0, aiImpressions: 5, aiClicks: 0 }),
    // France: no AI answers in the first third of the period, plenty in the last.
    ...daily(START, "2026-10-15", { page: `${SITE}/fr/`, country: "fra", impressions: 50, clicks: 1 }),
    ...daily("2026-11-15", END, { page: `${SITE}/fr/`, country: "fra", impressions: 50, clicks: 1, aiImpressions: 20, aiClicks: 1 }),
    // Other surfaces.
    ...daily(START, END, { type: "discover", page: `${SITE}/earner/`, impressions: 20, clicks: 1 }),
    ...daily(START, END, { type: "webMultimodal", page: `${SITE}/earner/`, impressions: 10, clicks: 0, aiImpressions: 3, aiClicks: 0 }),
  ];
}

const sameRequest = (a, b) =>
  a.startDate === b.startDate && a.endDate === b.endDate && (a.type || "web") === (b.type || "web") &&
  JSON.stringify(a.dimensions) === JSON.stringify(b.dimensions) &&
  JSON.stringify(a.dimensionFilterGroups || null) === JSON.stringify(b.dimensionFilterGroups || null);

test("genai_overview splits the property and finds a market switching on", async () => {
  const gsc = fakeSearchConsole(world());
  const r = await genaiOverview(90, "auto", 15, { ...gsc, now: NOW });

  assert.equal(r.has_data, true);
  assert.deepEqual(r.period, { startDate: START, endDate: END });
  const days = 90;
  const all = { clicks: (8 + 30 + 2 + 0 + 2 + 0 + 0 + 1 + 0) * days + 30 + 30, impressions: (1000 + 500 + 100 + 300 + 50 + 2 + 400 + 90 + 10) * days + 50 * 60 };
  const ai = { clicks: (4 + 2 + 1) * days + 30, impressions: (200 + 200 + 40 + 30 + 60 + 5) * days + 20 * 30 };
  assert.deepEqual([r.totals.all.clicks, r.totals.all.impressions], [all.clicks, all.impressions]);
  assert.deepEqual([r.totals.inside_ai.clicks, r.totals.inside_ai.impressions], [ai.clicks, ai.impressions]);
  assert.deepEqual([r.totals.outside_ai.clicks, r.totals.outside_ai.impressions], [all.clicks - ai.clicks, all.impressions - ai.impressions]);
  assert.match(r.summary, new RegExp(`\\(${ai.clicks} of ${all.clicks}\\)`));

  assert.equal(r.trend_unit, "week");
  assert.equal(r.trend[0].week, "2026-09-14");
  assert.equal(r.trend[0].partial, true, "the first week starts before the period");
  assert.equal(r.trend[1].partial, false);
  assert.equal(r.trend.reduce((s, t) => s + t.ai_clicks, 0), ai.clicks);
  assert.equal(r.trend.reduce((s, t) => s + t.impressions, 0), all.impressions);

  assert.deepEqual(r.by_device.map((d) => d.device), ["DESKTOP", "MOBILE"]);
  assert.equal(r.by_device[1].inside_ai.impressions, 0);
  assert.deepEqual(r.by_country.map((c) => c.country), ["usa", "fra"]);
  assert.deepEqual(r.markets_switching, [{
    country: "fra",
    direction: "on",
    earlier_ai_share_of_impressions_pct: 0,
    later_ai_share_of_impressions_pct: 40,
    later_ai_impressions: 600,
    later_ai_clicks: 30,
  }]);
  assert.match(r.markets_switching_rule, /^Compares 2026-09-16 to 2026-10-15 with 2026-11-15 to 2026-12-14\./);

  assert.equal(r.other_surfaces.discover.inside_ai.impressions, 0);
  assert.match(r.other_surfaces.discover.note, /No impressions inside AI features/);
  assert.equal(r.other_surfaces.multimodal.inside_ai.impressions, 3 * days);

  // Every AI request has an overall twin with the same dates, dimensions and type, so the two can be subtracted.
  for (const call of gsc.calls.ai) {
    assert.ok(gsc.calls.overall.some((o) => sameRequest(o, call)), JSON.stringify(call));
    assert.ok(!call.dimensions.includes("query"));
  }
});

test("genai_overview trims the period to the first day with AI data, and says so", async () => {
  const gsc = fakeSearchConsole(daily("2026-05-01", "2026-06-30", { page: `${SITE}/a/`, impressions: 100, clicks: 2, aiImpressions: 10, aiClicks: 1 }));
  const now = () => new Date("2026-07-01T12:00:00Z");
  const r = await genaiOverview(61, "month", 5, { ...gsc, now });
  assert.deepEqual(r.period, { startDate: "2026-05-18", endDate: "2026-06-30" });
  assert.match(r.data_notes[0], /starts on 2026-05-18/);
  assert.deepEqual(r.trend.map((t) => [t.month, t.partial]), [["2026-05", true], ["2026-06", false]]);
  assert.equal(r.totals.inside_ai.impressions, 44 * 10);

  const before = await genaiOverview(30, "auto", 5, { ...gsc, now: () => new Date("2026-05-10T12:00:00Z") });
  assert.equal(before.has_data, false);
  assert.match(before.summary, /from 2026-05-18 only/);
  assert.equal(gsc.calls.ai.filter((c) => c.endDate < "2026-05-18").length, 0, "nothing is asked for before the data starts");
});

test("genai_overview reports a property with no AI impressions without failing", async () => {
  const gsc = fakeSearchConsole(daily(START, END, { page: `${SITE}/a/`, impressions: 100, clicks: 2 }));
  const r = await genaiOverview(90, "auto", 5, { ...gsc, now: NOW });
  assert.equal(r.has_data, false);
  assert.match(r.summary, /^No impressions inside AI answers/);
  assert.equal(r.totals.all.clicks, 180);
});

test("genai_pages gives each page its verdict and leaves section links out", async () => {
  const gsc = fakeSearchConsole(world());
  const r = await genaiPages(90, 500, 50, "ai_impressions", 10, { ...gsc, now: NOW });
  const verdicts = Object.fromEntries(r.pages.map((p) => [p.page.replace(SITE, ""), p.verdict]));
  assert.deepEqual(verdicts, {
    "/earner/": "earns_from_ai",
    "/loser/": "loses_when_ai_shows_it",
    // Every click on this page came through an AI answer.
    "/hidden/": "earns_from_ai",
    "/never/": "shown_never_clicked",
    "/quiet/": "hardly_clicked_anywhere",
    // 5% inside AI answers against 1.25% outside.
    "/fr/": "earns_from_ai",
    "/plain/": "not_in_ai_answers",
  });
  assert.equal(r.verdict_counts.earns_from_ai, 3);
  assert.equal(r.verdict_counts.too_little_ai_data, 0);
  assert.equal(r.total_pages, 7, "the tiny page is under the impression threshold and the section link is left out");
  assert.ok(r.data_notes.some((n) => /^1 section link URLs .*36000 impressions/.test(n)));
  assert.deepEqual(r.pages.map((p) => p.ai_impressions), [...r.pages.map((p) => p.ai_impressions)].sort((a, b) => b - a));

  const earner = r.pages.find((p) => p.page.endsWith("/earner/"));
  assert.deepEqual(
    [earner.clicks, earner.impressions, earner.ai_clicks, earner.ai_impressions, earner.clicks_outside_ai, earner.impressions_outside_ai],
    [720, 90000, 360, 18000, 360, 72000]
  );
  assert.deepEqual([earner.ctr_inside_ai_pct, earner.ctr_outside_ai_pct, earner.ai_share_of_clicks_pct, earner.ai_share_of_impressions_pct], [2, 0.5, 50, 20]);
  assert.deepEqual(earner.hidden_query_minimum, { ai_impressions: 0, pct_of_ai_impressions: 0, visible_query_impressions: 90000 });

  const hidden = r.pages.find((p) => p.page.endsWith("/hidden/"));
  assert.deepEqual(hidden.hidden_query_minimum, { ai_impressions: 4950, pct_of_ai_impressions: 84.62, visible_query_impressions: 900 });
  assert.equal(r.pages.find((p) => p.page.endsWith("/plain/")).hidden_query_minimum, null, "pages with no AI impressions are not checked");
  assert.match(r.summary, /^6 of 7 pages/);
});

test("genai_pages honours the sort, the row limit and the check limit", async () => {
  const gsc = fakeSearchConsole(world());
  const r = await genaiPages(90, 500, 2, "ai_share_of_clicks", 0, { ...gsc, now: NOW });
  assert.equal(r.pages.length, 2);
  assert.equal(r.total_pages, 7);
  assert.ok(r.pages[0].ai_share_of_clicks_pct >= r.pages[1].ai_share_of_clicks_pct);
  assert.ok(r.pages.every((p) => p.hidden_query_minimum === null));
  assert.equal(gsc.calls.overall.filter((c) => c.dimensions.includes("query")).length, 0, "no per page query pulls when the check is off");
});

// A page whose appearances move into AI answers between October and November.
function shiftWorld() {
  return [
    ...daily("2026-10-01", "2026-10-31", { page: `${SITE}/shift/`, impressions: 600, clicks: 30, aiImpressions: 100, aiClicks: 1 }),
    // Outside AI answers the click rate even improves a little (5.8% to 6.3%), which is the counting quirk the range is for.
    ...daily("2026-11-01", "2026-11-30", { page: `${SITE}/shift/`, impressions: 600, clicks: 22, aiImpressions: 300, aiClicks: 3 }),
    // A page that simply lost its place: same AI share, lower click rate.
    ...daily("2026-10-01", "2026-10-31", { page: `${SITE}/rank/`, impressions: 400, clicks: 20, aiImpressions: 40, aiClicks: 1 }),
    ...daily("2026-11-01", "2026-11-30", { page: `${SITE}/rank/`, impressions: 400, clicks: 8, aiImpressions: 40, aiClicks: 1 }),
    ...daily("2026-10-01", "2026-10-31", { page: `${SITE}/up/`, impressions: 100, clicks: 2 }),
    ...daily("2026-11-01", "2026-11-30", { page: `${SITE}/up/`, impressions: 300, clicks: 9 }),
    ...daily("2026-10-01", "2026-11-30", { page: `${SITE}/shift/#part`, impressions: 50, clicks: 0 }),
  ];
}
const OCT_NOV = { startDate: "2026-11-01", endDate: "2026-11-30", compareStartDate: "2026-10-01", compareEndDate: "2026-10-31" };
const lineSum = (b) => Object.values(b.lines).reduce((s, v) => s + v, 0);

test("click_loss_breakdown tells an AI shift from a ranking loss, page by page", async () => {
  const gsc = fakeSearchConsole(shiftWorld());
  const r = await clickLossBreakdown({ ...OCT_NOV, topPages: 5, includeGains: true }, { ...gsc, now: NOW });

  assert.equal(r.available, true);
  assert.deepEqual(r.periods, { prior: { startDate: "2026-10-01", endDate: "2026-10-31" }, current: { startDate: "2026-11-01", endDate: "2026-11-30" } });
  assert.equal(r.property.clicks_prior, (30 + 20 + 2) * 31);
  assert.equal(r.property.clicks_current, (22 + 8 + 9) * 30);
  assert.equal(lineSum(r.property), r.property.change);
  assert.ok(r.data_notes.some((n) => /differ in length \(31 and 30 days\)/.test(n)));

  assert.deepEqual(r.pages_that_lost_most.map((p) => p.page.replace(SITE, "")), ["/rank/", "/shift/"]);
  const [rank, shift] = r.pages_that_lost_most;
  for (const p of r.pages_that_lost_most) assert.equal(lineSum(p), p.change, p.page);

  assert.equal(shift.verdict, "mostly_share_inside_ai");
  assert.ok(shift.lines.more_or_fewer_inside_ai_answers < 0);
  assert.deepEqual([shift.inputs.prior.ai_share_of_impressions_pct, shift.inputs.current.ai_share_of_impressions_pct], [16.67, 50]);
  assert.ok(shift.lines.click_rate_outside_ai_answers > 0);
  assert.deepEqual(shift.ai_answers_range, [
    shift.lines.more_or_fewer_inside_ai_answers,
    shift.lines.more_or_fewer_inside_ai_answers + shift.lines.click_rate_outside_ai_answers,
  ]);

  assert.equal(rank.verdict, "not_share_inside_ai");
  assert.ok(rank.lines.click_rate_outside_ai_answers < 0);
  assert.equal(rank.ai_answers_range, null);

  assert.deepEqual(r.pages_that_gained_most.map((p) => p.page.replace(SITE, "")), ["/up/"]);
  assert.equal(r.pages_with_losses, 2);
  assert.ok(![...r.pages_that_lost_most, ...r.pages_that_gained_most].some((p) => p.page.includes("#")), "section links are left out");
  for (const call of gsc.calls.ai) assert.ok(gsc.calls.overall.some((o) => sameRequest(o, call)), JSON.stringify(call));
});

test("click_loss_breakdown for one page uses that page's totals only", async () => {
  const gsc = fakeSearchConsole(shiftWorld());
  const r = await clickLossBreakdown({ ...OCT_NOV, page: `${SITE}/shift/` }, { ...gsc, now: NOW });
  assert.equal(r.page.page, `${SITE}/shift/`);
  assert.deepEqual([r.page.clicks_prior, r.page.clicks_current], [930, 660]);
  assert.equal(lineSum(r.page), -270);
  assert.equal(r.page.verdict, "mostly_share_inside_ai");
  assert.equal(r.pages_that_lost_most, undefined);
  assert.match(r.summary, /^For https:\/\/example\.com\/shift\/, clicks fell from 930 /);
  assert.match(r.summary, /which is worth between -\d+ and -\d+ clicks against a total change of -270\./);
  assert.ok(gsc.calls.overall.every((c) => c.dimensionFilterGroups[0].filters[0].expression === `${SITE}/shift/`));
  assert.ok(gsc.calls.overall.every((c) => c.dimensions.length === 0), "no per page pulls for a single page");

  const missing = await clickLossBreakdown({ ...OCT_NOV, page: `${SITE}/nope/` }, { ...gsc, now: NOW });
  assert.equal(missing.page.verdict, "no_change");
  assert.ok(missing.data_notes.some((n) => /returned nothing for this page/.test(n)));
});

test("click_loss_breakdown defaults to the last 28 days against the 28 before", async () => {
  const gsc = fakeSearchConsole(shiftWorld());
  const r = await clickLossBreakdown({}, { ...gsc, now: NOW });
  assert.deepEqual(r.periods, { prior: { startDate: "2026-10-20", endDate: "2026-11-16" }, current: { startDate: "2026-11-17", endDate: "2026-12-14" } });
  const only = await clickLossBreakdown({ startDate: "2026-11-01", endDate: "2026-11-30" }, { ...gsc, now: NOW });
  assert.deepEqual(only.periods.prior, { startDate: "2026-10-02", endDate: "2026-10-31" }, "the same length of time immediately before");
});

test("click_loss_breakdown refuses bad dates and periods before the data starts", async () => {
  const gsc = fakeSearchConsole(shiftWorld());
  const deps = { ...gsc, now: NOW };
  await assert.rejects(clickLossBreakdown({ startDate: "2026-11-01" }, deps), /both start_date and end_date/);
  await assert.rejects(clickLossBreakdown({ startDate: "2026-13-01", endDate: "2026-11-30" }, deps), /not a date in YYYY-MM-DD form/);
  await assert.rejects(clickLossBreakdown({ startDate: "2026-11-30", endDate: "2026-11-01" }, deps), /start_date is after end_date/);
  await assert.rejects(clickLossBreakdown({ ...OCT_NOV, compareEndDate: "2026-11-05" }, deps), /must end before the main period starts/);
  await assert.rejects(clickLossBreakdown({ ...OCT_NOV, compareEndDate: undefined }, deps), /both compare_start_date and compare_end_date/);

  const early = await clickLossBreakdown({ startDate: "2026-05-20", endDate: "2026-06-10" }, deps);
  assert.equal(early.available, false);
  assert.match(early.summary, /comparison period starts on 2026-04-28/);
  assert.equal(gsc.calls.ai.length, 0, "nothing was asked of Google for the refused requests");
});

test("genai_changes lists pages that entered, left, doubled and halved", async () => {
  const prior = ["2026-10-20", "2026-11-16"], current = ["2026-11-17", "2026-12-14"];
  const gsc = fakeSearchConsole([
    ...daily(...current, { page: `${SITE}/entered/`, impressions: 100, clicks: 2, aiImpressions: 10, aiClicks: 1 }),
    ...daily(...prior, { page: `${SITE}/entered/`, impressions: 100, clicks: 2 }),
    ...daily(...prior, { page: `${SITE}/left/`, impressions: 100, clicks: 2, aiImpressions: 5, aiClicks: 0 }),
    ...daily(...current, { page: `${SITE}/left/`, impressions: 100, clicks: 2 }),
    ...daily(...prior, { page: `${SITE}/doubled/`, impressions: 100, clicks: 2, aiImpressions: 4, aiClicks: 0 }),
    ...daily(...current, { page: `${SITE}/doubled/`, impressions: 100, clicks: 2, aiImpressions: 9, aiClicks: 0 }),
    ...daily(...prior, { page: `${SITE}/halved/`, impressions: 100, clicks: 2, aiImpressions: 20, aiClicks: 1 }),
    ...daily(...current, { page: `${SITE}/halved/`, impressions: 100, clicks: 2, aiImpressions: 6, aiClicks: 0 }),
    ...daily(...prior, { page: `${SITE}/steady/`, impressions: 100, clicks: 2, aiImpressions: 10, aiClicks: 0 }),
    ...daily(...current, { page: `${SITE}/steady/`, impressions: 100, clicks: 2, aiImpressions: 12, aiClicks: 0 }),
    // One impression a day inside AI answers is under the threshold of 20 for the period... times 28 it is not, so keep it tiny.
    ...daily("2026-12-14", "2026-12-14", { page: `${SITE}/blip/`, impressions: 100, clicks: 0, aiImpressions: 3, aiClicks: 0 }),
    ...daily(...prior, { page: `${SITE}/de/`, country: "deu", impressions: 50, clicks: 1 }),
    ...daily(...current, { page: `${SITE}/de/`, country: "deu", impressions: 50, clicks: 1, aiImpressions: 10, aiClicks: 0 }),
  ]);
  const r = await genaiChanges(28, 20, 25, { ...gsc, now: NOW });
  assert.equal(r.available, true);
  assert.deepEqual(r.periods, { prior: { startDate: prior[0], endDate: prior[1] }, current: { startDate: current[0], endDate: current[1] } });
  const names = (rows) => rows.map((p) => p.page.replace(SITE, ""));
  assert.deepEqual(names(r.entered), ["/entered/", "/de/"]);
  assert.deepEqual(names(r.left), ["/left/"]);
  assert.deepEqual(names(r.doubled), ["/doubled/"]);
  assert.deepEqual(names(r.halved), ["/halved/"]);
  assert.deepEqual(r.counts, { entered: 2, left: 1, doubled: 1, halved: 1 });
  assert.deepEqual(r.entered[0], { page: `${SITE}/entered/`, ai_impressions_prior: 0, ai_impressions_current: 280, ai_clicks_prior: 0, ai_clicks_current: 28 });
  assert.deepEqual(r.countries_switching.map((c) => [c.country, c.direction]), [["deu", "on"]]);
  assert.match(r.summary, /2 pages entered AI answers, led by https:\/\/example\.com\/entered\/ \(0 to 280 AI impressions\)/);

  const tooFarBack = await genaiChanges(120, 20, 25, { ...gsc, now: () => new Date("2026-08-01T12:00:00Z") });
  assert.equal(tooFarBack.available, false);
});

test("genai_changes lists a page that grew from a few AI impressions to many", async () => {
  const prior = ["2026-10-20", "2026-11-16"], current = ["2026-11-17", "2026-12-14"];
  const gsc = fakeSearchConsole([
    // Three AI impressions in the whole period before, a thousand a day now. It used to be in no list.
    ...daily("2026-11-16", "2026-11-16", { page: `${SITE}/took-off/`, impressions: 100, clicks: 2, aiImpressions: 3, aiClicks: 0 }),
    ...daily(...current, { page: `${SITE}/took-off/`, impressions: 2000, clicks: 20, aiImpressions: 1000, aiClicks: 5 }),
    // Five before and twelve now is still under the threshold of 20, and stays out.
    ...daily("2026-11-16", "2026-11-16", { page: `${SITE}/small/`, impressions: 100, clicks: 2, aiImpressions: 5, aiClicks: 0 }),
    ...daily("2026-12-14", "2026-12-14", { page: `${SITE}/small/`, impressions: 100, clicks: 2, aiImpressions: 12, aiClicks: 0 }),
  ]);
  const r = await genaiChanges(28, 20, 25, { ...gsc, now: NOW });
  assert.deepEqual(r.doubled.map((p) => [p.page.replace(SITE, ""), p.ai_impressions_prior, p.ai_impressions_current]), [["/took-off/", 3, 28000]]);
  assert.deepEqual(r.counts, { entered: 0, left: 0, doubled: 1, halved: 0 });
  assert.match(r.rules, /Doubled: some before, at least twice as many now, and at least 20 now\./);
});

test("genai_overview never shows a failed AI call on another surface as zero", async () => {
  const gsc = fakeSearchConsole(world());
  const failing = {
    ...gsc,
    fetchGenAiRows: (params) => (params.type === "discover" ? Promise.reject(new Error("Google said no")) : gsc.fetchGenAiRows(params)),
    now: NOW,
  };
  const r = await genaiOverview(90, "auto", 15, failing);
  assert.equal(r.has_data, true, "the web numbers stand");
  assert.equal(r.other_surfaces.discover.available, false);
  assert.equal(r.other_surfaces.discover.inside_ai, undefined);
  assert.equal(r.other_surfaces.discover.all.impressions, 20 * 90);
  assert.match(r.other_surfaces.discover.note, /an error for the AI numbers, so there is no split/);
  assert.equal(r.other_surfaces.multimodal.available, true);
});

test("genai_overview compares whole weeks only in its summary", async () => {
  const gsc = fakeSearchConsole(world());
  // Seven days from Tuesday 8 December to Monday 14 December: two part weeks and no whole one.
  const week = await genaiOverview(7, "auto", 15, { ...gsc, now: NOW });
  assert.deepEqual(week.trend.map((t) => [t.week, t.partial]), [["2026-12-07", true], ["2026-12-14", true]]);
  assert.doesNotMatch(week.summary, /in the week of/);
  // Ninety days has whole weeks to compare.
  const quarter = await genaiOverview(90, "auto", 15, { ...gsc, now: NOW });
  assert.match(quarter.summary, /AI share of clicks was [\d.]+% in the week of 2026-09-21 and [\d.]+% in the week of 2026-12-07\./);
});

test("click_loss_breakdown says so when Google has no AI numbers for the property", async () => {
  const gsc = fakeSearchConsole(shiftWorld(), { emptyAi: true });
  const r = await clickLossBreakdown({ ...OCT_NOV }, { ...gsc, now: NOW });
  assert.equal(r.property.verdict, "no_ai_appearances");
  assert.equal(r.property.lines.more_or_fewer_inside_ai_answers, 0);
  assert.equal(r.property.lines.click_rate_inside_ai_answers, 0);
  assert.equal(lineSum(r.property), r.property.change);
  assert.ok(r.data_notes.some((n) => /^Google returned no AI answer numbers for either period\./.test(n)));
  assert.doesNotMatch(r.summary, /Mostly|Partly|Little of this/);
});
