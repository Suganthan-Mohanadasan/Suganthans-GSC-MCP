// The AI answers line that v2.6 adds to the older tools. These tools take
// their dates from the clock, so the made up rows are laid out around today.
import test from "node:test";
import assert from "node:assert/strict";
import { addDays, getDateRange, getPriorDateRange } from "../dist/analytics.js";
import { AI_ANSWERS_DIAGNOSIS, AI_ANSWERS_DIAGNOSIS_FEWER, trafficDrops } from "../dist/tools/traffic-drops.js";
import { contentDecay } from "../dist/tools/content-decay.js";
import { ctrOpportunities } from "../dist/tools/ctr-opportunities.js";
import { escapeForRegex, quickWins, wholeQueryFilters } from "../dist/tools/quick-wins.js";
import { noAiLine } from "../dist/genai/attach.js";
import { daily, fakeSearchConsole } from "./fixtures/fake-search-console.mjs";

const SITE = "https://example.com";
const current = getDateRange(28);
const prior = getPriorDateRange(28);
const span = (r) => [r.startDate, r.endDate];

function dropsWorld() {
  return [
    // Appearances move into AI answers, where the page is clicked far less.
    ...daily(...span(prior), { page: `${SITE}/shift/`, impressions: 600, clicks: 30, aiImpressions: 100, aiClicks: 1 }),
    ...daily(...span(current), { page: `${SITE}/shift/`, impressions: 600, clicks: 18, aiImpressions: 400, aiClicks: 4 }),
    // A plain ranking loss with no change in AI share.
    ...daily(...span(prior), { page: `${SITE}/rank/`, impressions: 400, clicks: 20, position: 4, aiImpressions: 40, aiClicks: 1 }),
    ...daily(...span(current), { page: `${SITE}/rank/`, impressions: 400, clicks: 6, position: 9, aiImpressions: 40, aiClicks: 1 }),
    // Gone from the results altogether.
    ...daily(...span(prior), { page: `${SITE}/gone/`, impressions: 100, clicks: 3 }),
  ];
}

test("traffic_drops names AI answers when the lost clicks moved with the AI share", async () => {
  const gsc = fakeSearchConsole(dropsWorld());
  const drops = await trafficDrops(28, gsc);
  const by = Object.fromEntries(drops.map((d) => [d.page.replace(SITE, ""), d]));

  assert.equal(by["/shift/"].diagnosis, AI_ANSWERS_DIAGNOSIS);
  assert.equal(by["/shift/"].aiAnswers.verdict, "mostly_share_inside_ai");
  assert.deepEqual([by["/shift/"].aiAnswers.priorShareOfImpressions, by["/shift/"].aiAnswers.currentShareOfImpressions], [16.67, 66.67]);
  assert.ok(by["/shift/"].aiAnswers.clicksMovedWithAiShare < -150);

  assert.equal(by["/rank/"].diagnosis, "Ranking loss");
  assert.equal(by["/rank/"].aiAnswers.verdict, "not_share_inside_ai");
  assert.equal(by["/rank/"].aiAnswers.clicksMovedWithAiShare, 0);

  assert.equal(by["/gone/"].diagnosis, "Page disappeared from search results");
  assert.equal(by["/gone/"].aiAnswers, undefined);
  // The two AI pulls match the two web pulls.
  assert.deepEqual(gsc.calls.ai.map((c) => [c.startDate, c.endDate, c.dimensions.join()]).sort(), [[...span(prior), "page"], [...span(current), "page"]].sort());
});

test("traffic_drops words the AI diagnosis the right way round when a page leaves AI answers", async () => {
  // Clicked 7% of the time inside AI answers and 1% outside, and shown inside them far less than before.
  const gsc = fakeSearchConsole([
    ...daily(...span(prior), { page: `${SITE}/left-ai/`, impressions: 600, clicks: 30, aiImpressions: 400, aiClicks: 28 }),
    ...daily(...span(current), { page: `${SITE}/left-ai/`, impressions: 600, clicks: 12, aiImpressions: 100, aiClicks: 7 }),
  ]);
  const [drop] = await trafficDrops(28, gsc);
  assert.equal(drop.aiAnswers.verdict, "mostly_share_inside_ai");
  assert.deepEqual([drop.aiAnswers.priorShareOfImpressions, drop.aiAnswers.currentShareOfImpressions], [66.67, 16.67]);
  assert.equal(drop.diagnosis, AI_ANSWERS_DIAGNOSIS_FEWER);
  assert.match(drop.diagnosis, /fewer of this page's appearances were inside AI answers, where it is clicked more/);
  assert.notEqual(AI_ANSWERS_DIAGNOSIS, AI_ANSWERS_DIAGNOSIS_FEWER);
});

test("traffic_drops gives its old answer when Google has no AI data to offer", async () => {
  const gsc = fakeSearchConsole(dropsWorld(), { failAi: true });
  const drops = await trafficDrops(28, gsc);
  assert.equal(drops.length, 3);
  assert.ok(drops.every((d) => d.aiAnswers === undefined));
  const shift = drops.find((d) => d.page.endsWith("/shift/"));
  // Without the AI split the same drop reads as a snippet problem.
  assert.equal(shift.diagnosis, "CTR collapse (rankings stable, fewer clicks)");
  assert.deepEqual([shift.priorClicks, shift.currentClicks, shift.clickChange], [840, 504, -336]);
});

test("content_decay shows whether a dying page was moving into AI answers", async () => {
  const p1 = getDateRange(30);
  const p2 = { startDate: addDays(p1.startDate, -30), endDate: addDays(p1.startDate, -1) };
  const p3 = { startDate: addDays(p2.startDate, -30), endDate: addDays(p2.startDate, -1) };
  const rows = [
    ...daily(...span(p3), { page: `${SITE}/into-ai/`, impressions: 200, clicks: 10, aiImpressions: 10, aiClicks: 0 }),
    ...daily(...span(p2), { page: `${SITE}/into-ai/`, impressions: 200, clicks: 7, aiImpressions: 50, aiClicks: 0 }),
    ...daily(...span(p1), { page: `${SITE}/into-ai/`, impressions: 200, clicks: 4, aiImpressions: 90, aiClicks: 0 }),
    ...daily(...span(p3), { page: `${SITE}/steady/`, impressions: 200, clicks: 9, aiImpressions: 20, aiClicks: 0 }),
    ...daily(...span(p2), { page: `${SITE}/steady/`, impressions: 200, clicks: 6, aiImpressions: 20, aiClicks: 0 }),
    ...daily(...span(p1), { page: `${SITE}/steady/`, impressions: 200, clicks: 3, aiImpressions: 22, aiClicks: 0 }),
  ];
  const pages = await contentDecay(fakeSearchConsole(rows));
  const by = Object.fromEntries(pages.map((p) => [p.page.replace(SITE, ""), p]));
  assert.deepEqual(by["/into-ai/"].aiShareOfImpressions, { period1: 45, period2: 25, period3: 5 });
  assert.match(by["/into-ai/"].aiTrend, /^Shown inside AI answers more: 5% of impressions in the oldest period, 45% in the latest\./);
  assert.match(by["/steady/"].aiTrend, /^Share of impressions inside AI answers is steady/);
  assert.deepEqual([by["/into-ai/"].period3Clicks, by["/into-ai/"].period2Clicks, by["/into-ai/"].period1Clicks], [300, 210, 120]);

  const without = await contentDecay(fakeSearchConsole(rows, { failAi: true }));
  assert.equal(without.length, 2);
  assert.ok(without.every((p) => p.aiShareOfImpressions === undefined && p.aiTrend === undefined));
});

test("ctr_opportunities ranks on the impressions a rewrite can reach", async () => {
  const rows = [
    // Mostly inside AI answers: a big gap on paper, little a title can win back.
    ...daily(...span(current), { page: `${SITE}/mostly-ai/`, impressions: 1000, clicks: 10, position: 3, aiImpressions: 800, aiClicks: 2 }),
    // Never inside AI answers: every impression shows the title.
    ...daily(...span(current), { page: `${SITE}/all-classic/`, impressions: 600, clicks: 6, position: 3 }),
  ];
  const ranked = await ctrOpportunities(28, 500, fakeSearchConsole(rows));
  assert.deepEqual(ranked.map((o) => o.page.replace(SITE, "")), ["/all-classic/", "/mostly-ai/"]);
  const [classic, mostlyAi] = ranked;
  // Position 3 expects 11%. All classic: 16,800 impressions at 1%.
  assert.deepEqual([classic.potentialExtraClicks, classic.potentialExtraClicksOutsideAi, classic.aiShareOfImpressions], [1680, 1680, 0]);
  // Mostly AI: 28,000 impressions at 1% overall, but only 5,600 outside AI answers, clicked 4% of the time.
  assert.deepEqual(
    [mostlyAi.potentialExtraClicks, mostlyAi.impressionsOutsideAi, mostlyAi.ctrOutsideAi, mostlyAi.potentialExtraClicksOutsideAi, mostlyAi.aiShareOfImpressions],
    [2800, 5600, 4, 392, 80]
  );

  const old = await ctrOpportunities(28, 500, fakeSearchConsole(rows, { failAi: true }));
  assert.deepEqual(old.map((o) => o.page.replace(SITE, "")), ["/mostly-ai/", "/all-classic/"], "without AI data the old order stands");
  assert.ok(old.every((o) => o.potentialExtraClicksOutsideAi === undefined && o.aiShareOfImpressions === undefined));
});

test("quick_wins names each query's main page and that page's AI share", async () => {
  const rows = [
    ...daily(...span(current), { page: `${SITE}/guide/`, query: "what is c++ (and why)?", impressions: 30, clicks: 1, position: 6, aiImpressions: 12, aiClicks: 0 }),
    ...daily(...span(current), { page: `${SITE}/other/`, query: "what is c++ (and why)?", impressions: 5, clicks: 0, position: 12 }),
    ...daily(...span(current), { page: `${SITE}/other/`, query: "plain query", impressions: 20, clicks: 0, position: 8 }),
    ...daily(...span(current), { page: `${SITE}/top/`, query: "already first", impressions: 50, clicks: 20, position: 1 }),
  ];
  const gsc = fakeSearchConsole(rows);
  const wins = await quickWins(28, 100, 15, gsc);
  const by = Object.fromEntries(wins.map((w) => [w.query, w]));
  assert.deepEqual(Object.keys(by).sort(), ["plain query", "what is c++ (and why)?"]);
  assert.equal(by["what is c++ (and why)?"].topPage, `${SITE}/guide/`);
  assert.equal(by["what is c++ (and why)?"].topPageAiShareOfImpressions, 40);
  assert.equal(by["plain query"].topPage, `${SITE}/other/`);
  assert.equal(by["plain query"].topPageAiShareOfImpressions, 0);
  // The opportunity number is the same with and without the AI context.
  const old = await quickWins(28, 100, 15, fakeSearchConsole(rows, { failAi: true }));
  assert.deepEqual(old.map((w) => [w.query, w.opportunity]), wins.map((w) => [w.query, w.opportunity]));
  assert.ok(old.every((w) => w.topPage === undefined));
});

test("whole query filters escape regex characters and stay under the length limit", () => {
  assert.equal(escapeForRegex("c++ (why)? [a|b] {1} ^$ a.b \\"), "c\\+\\+ \\(why\\)\\? \\[a\\|b\\] \\{1\\} \\^\\$ a\\.b \\\\");
  assert.deepEqual(wholeQueryFilters(["a", "b.c"]), ["^(a|b\\.c)$"]);
  assert.deepEqual(wholeQueryFilters([]), []);
  const many = Array.from({ length: 400 }, (_, i) => `a fairly long search query number ${i}`);
  const filters = wholeQueryFilters(many);
  assert.ok(filters.length > 1);
  assert.ok(filters.every((f) => f.length <= 3010));
  const covered = filters.flatMap((f) => f.slice(2, -2).split("|"));
  assert.deepEqual(covered, many);
  for (const q of ["c++ (why)?", "what is c++ (and why)?"]) assert.ok(new RegExp(wholeQueryFilters([q])[0]).test(q));
});

// Google answers a property it has no AI data for with an empty list, not an error.
test("the older tools give their old answer when Google returns no AI rows at all", async () => {
  const drops = await trafficDrops(28, fakeSearchConsole(dropsWorld(), { emptyAi: true }));
  assert.equal(drops.length, 3);
  assert.ok(drops.every((d) => d.aiAnswers === undefined));
  assert.equal(drops.find((d) => d.page.endsWith("/shift/")).diagnosis, "CTR collapse (rankings stable, fewer clicks)");

  const p1 = getDateRange(30);
  const decaying = [
    ...daily(addDays(p1.startDate, -60), addDays(p1.startDate, -31), { page: `${SITE}/old/`, impressions: 200, clicks: 10 }),
    ...daily(addDays(p1.startDate, -30), addDays(p1.startDate, -1), { page: `${SITE}/old/`, impressions: 200, clicks: 7 }),
    ...daily(...span(p1), { page: `${SITE}/old/`, impressions: 200, clicks: 4 }),
  ];
  const decay = await contentDecay(fakeSearchConsole(decaying, { emptyAi: true }));
  assert.equal(decay.length, 1);
  assert.ok(decay.every((p) => p.aiShareOfImpressions === undefined && p.aiTrend === undefined));

  const pages = [...daily(...span(current), { page: `${SITE}/a/`, impressions: 1000, clicks: 10, position: 3 })];
  const ctr = await ctrOpportunities(28, 500, fakeSearchConsole(pages, { emptyAi: true }));
  assert.equal(ctr.length, 1);
  assert.deepEqual(Object.keys(ctr[0]).filter((k) => /ai/i.test(k)), []);

  const queries = [...daily(...span(current), { page: `${SITE}/a/`, query: "a query", impressions: 30, clicks: 1, position: 6 })];
  const gsc = fakeSearchConsole(queries, { emptyAi: true });
  const wins = await quickWins(28, 100, 15, gsc);
  assert.equal(wins.length, 1);
  assert.equal(wins[0].topPage, undefined);
  assert.equal(gsc.calls.overall.length, 1, "no extra pulls when there is no AI data to set beside them");
});

test("traffic_drops still reads a property that entered AI answers this period", async () => {
  // Nothing inside AI answers before, and half of the page's appearances there now.
  const gsc = fakeSearchConsole([
    ...daily(...span(prior), { page: `${SITE}/entered/`, impressions: 600, clicks: 30 }),
    ...daily(...span(current), { page: `${SITE}/entered/`, impressions: 600, clicks: 18, aiImpressions: 300, aiClicks: 3 }),
  ]);
  const [drop] = await trafficDrops(28, gsc);
  assert.deepEqual([drop.aiAnswers.priorShareOfImpressions, drop.aiAnswers.currentShareOfImpressions], [0, 50]);
  assert.equal(drop.aiAnswers.verdict, "mostly_share_inside_ai");
  assert.equal(drop.diagnosis, AI_ANSWERS_DIAGNOSIS);
});

test("content_decay reads no AI trend from a handful of impressions", async () => {
  const p1 = getDateRange(30);
  const p2 = { startDate: addDays(p1.startDate, -30), endDate: addDays(p1.startDate, -1) };
  const p3 = { startDate: addDays(p2.startDate, -30), endDate: addDays(p2.startDate, -1) };
  const rows = [
    // Six impressions a day in the latest period: one of them inside an AI answer is 17%, and noise.
    ...daily(...span(p3), { page: `${SITE}/faded/`, impressions: 300, clicks: 12 }),
    ...daily(...span(p2), { page: `${SITE}/faded/`, impressions: 100, clicks: 6 }),
    ...daily(p1.endDate, p1.endDate, { page: `${SITE}/faded/`, impressions: 6, clicks: 0, aiImpressions: 1, aiClicks: 0 }),
    // A page with real AI data, so the property has some.
    ...daily(...span(p1), { page: `${SITE}/busy/`, impressions: 500, clicks: 30, aiImpressions: 100, aiClicks: 2 }),
  ];
  const pages = await contentDecay(fakeSearchConsole(rows));
  const faded = pages.find((p) => p.page.endsWith("/faded/"));
  assert.deepEqual(faded.aiShareOfImpressions, { period1: 16.67, period2: 0, period3: 0 });
  assert.match(faded.aiTrend, /^Too few impressions in the oldest or the latest period \(under 200\)/);
});

test("a caller that never reads the AI line makes no AI request", async () => {
  const rows = [
    ...daily(...span(current), { page: `${SITE}/guide/`, query: "a query", impressions: 30, clicks: 1, position: 6, aiImpressions: 12, aiClicks: 0 }),
  ];
  const gsc = fakeSearchConsole(rows);
  const wins = await quickWins(28, 100, 15, { fetchAllRows: gsc.fetchAllRows, fetchGenAiRows: noAiLine });
  assert.equal(wins.length, 1);
  assert.equal(wins[0].topPage, undefined);
  assert.deepEqual([gsc.calls.overall.length, gsc.calls.ai.length], [1, 0], "one request, as before 2.6");
  // The same tool with the AI line makes its extra pulls.
  const full = fakeSearchConsole(rows);
  assert.equal((await quickWins(28, 100, 15, full))[0].topPage, `${SITE}/guide/`);
  assert.ok(full.calls.overall.length > 1 && full.calls.ai.length === 1);
});

test("a section link row in an older tool meets its own AI numbers", async () => {
  // Search Console lists a page address with a #fragment as a row of its own. Its AI share must
  // come from that same address, and it used to read as zero whatever the AI data said.
  const rows = [
    ...daily(...span(current), { page: `${SITE}/guide/#setup`, impressions: 1000, clicks: 10, position: 3, aiImpressions: 900, aiClicks: 1 }),
    ...daily(...span(current), { page: `${SITE}/guide/`, impressions: 600, clicks: 6, position: 3, aiImpressions: 60, aiClicks: 1 }),
  ];
  const by = Object.fromEntries((await ctrOpportunities(28, 500, fakeSearchConsole(rows))).map((o) => [o.page.replace(SITE, ""), o]));
  assert.equal(by["/guide/#setup"].aiShareOfImpressions, 90);
  assert.equal(by["/guide/"].aiShareOfImpressions, 10);
});

test("content_decay only calls the AI share steady when all three periods agree", async () => {
  const p1 = getDateRange(30);
  const p2 = { startDate: addDays(p1.startDate, -30), endDate: addDays(p1.startDate, -1) };
  const p3 = { startDate: addDays(p2.startDate, -30), endDate: addDays(p2.startDate, -1) };
  const page = (name, clicks, ai) => [p3, p2, p1].flatMap((p, i) => daily(...span(p), { page: `${SITE}/${name}/`, impressions: 200, clicks: clicks[i], aiImpressions: ai[i], aiClicks: 0 }));
  const pages = await contentDecay(fakeSearchConsole([
    ...page("steady", [10, 7, 4], [20, 22, 24]),   // 10%, 11%, 12%
    ...page("creeping", [10, 7, 4], [0, 10, 19]),  // 0%, 5%, 9.5%: under ten points, and not steady
    ...page("dipped", [10, 7, 4], [180, 2, 180]),  // 90%, 1%, 90%: the middle period matters
  ]));
  const by = Object.fromEntries(pages.map((p) => [p.page.replace(SITE, "").replaceAll("/", ""), p.aiTrend]));
  assert.match(by.steady, /^Share of impressions inside AI answers is steady/);
  assert.match(by.creeping, /^Share of impressions inside AI answers moved between the periods without a clear direction: 0% in the oldest, 5% in the middle one, 9\.5% in the latest\.$/);
  assert.match(by.dipped, /without a clear direction: 90% in the oldest, 1% in the middle one, 90% in the latest\.$/);
});
