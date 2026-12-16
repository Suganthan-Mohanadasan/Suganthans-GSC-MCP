// Request checks and date helpers in the core.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  GENAI_DATA_START,
  addDays,
  daysAgo,
  getDateRange,
  getPriorDateRange,
  buildFilterGroups,
  clampToGenAiStart,
  genAiRequestProblem,
  isIsoDate,
  rangeLength,
  wholeDays,
} from "../dist/analytics.js";

const base = { startDate: "2026-11-01", endDate: "2026-11-30" };

test("genAiRequestProblem lets through what Google accepts", () => {
  for (const type of [undefined, "web", "webMultimodal", "discover"]) {
    for (const dimensions of [[], ["date"], ["page"], ["country"], ["device"], ["page", "date", "country", "device"], ["hour"]]) {
      assert.equal(genAiRequestProblem({ ...base, dimensions, type }), null, `${type} ${dimensions}`);
    }
  }
  assert.equal(
    genAiRequestProblem({
      ...base,
      dimensions: ["page"],
      dimensionFilterGroups: [{
        filters: [{ dimension: "page", operator: "contains", expression: "/blog/" }, { dimension: "country", operator: "equals", expression: "gbr" }],
        filterLists: [{ dimension: "device", expressions: ["MOBILE"] }],
      }],
    }),
    null
  );
});

test("genAiRequestProblem explains what Google refuses, before the call", () => {
  assert.match(genAiRequestProblem({ ...base, dimensions: ["query"] }), /does not break generative AI data down by query/);
  assert.match(genAiRequestProblem({ ...base, dimensions: ["page", "searchAppearance"] }), /by searchAppearance/);
  assert.match(genAiRequestProblem({ ...base, dimensions: ["brandedClassification"] }), /by brandedClassification/);
  assert.match(
    genAiRequestProblem({ ...base, dimensions: ["page"], dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: "contains", expression: "mcp" }] }] }),
    /does not allow a query filter/
  );
  for (const type of ["image", "news", "video", "googleNews"]) {
    assert.match(genAiRequestProblem({ ...base, dimensions: [], type }), new RegExp(`not for "${type}"`));
  }
});

test("clampToGenAiStart moves a period up to the first day with AI data", () => {
  assert.equal(GENAI_DATA_START, "2026-05-18");
  assert.deepEqual(clampToGenAiStart({ startDate: "2026-03-01", endDate: "2026-06-30" }), { startDate: "2026-05-18", endDate: "2026-06-30", clamped: true, empty: false });
  assert.deepEqual(clampToGenAiStart(base), { ...base, clamped: false, empty: false });
  assert.equal(clampToGenAiStart({ startDate: "2026-03-01", endDate: "2026-05-17" }).empty, true);
  assert.equal(clampToGenAiStart({ startDate: "2026-05-18", endDate: "2026-05-18" }).empty, false);
});

test("date helpers", () => {
  assert.equal(isIsoDate("2026-11-30"), true);
  for (const bad of ["2026-13-01", "2026-02-30", "30/11/2026", "2026-1-5", "", "yesterday"]) assert.equal(isIsoDate(bad), false, bad);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(rangeLength(base), 30);
  assert.equal(rangeLength({ startDate: "2026-11-30", endDate: "2026-11-30" }), 1);
});

test("buildFilterGroups joins single filters and filter lists into one group", () => {
  assert.equal(buildFilterGroups(), undefined);
  assert.deepEqual(
    buildFilterGroups([{ dimension: "page", operator: "contains", expression: "/blog/" }], [{ dimension: "country", expressions: ["USA", "Gbr"] }, { dimension: "device", expressions: ["mobile"] }]),
    [{
      filters: [{ dimension: "page", operator: "contains", expression: "/blog/" }],
      filterLists: [{ dimension: "country", expressions: ["usa", "gbr"] }, { dimension: "device", expressions: ["MOBILE"] }],
    }]
  );
});

test("date windows are whole UTC days, whatever the clock and time zone", () => {
  // Half past midnight UTC, the hour in which a local clock stepped back across a
  // clock change used to give a 29 day comparison period.
  const now = new Date("2026-12-15T00:30:00Z");
  assert.equal(daysAgo(0, now), "2026-12-15");
  assert.equal(daysAgo(1, now), "2026-12-14");
  assert.deepEqual(getDateRange(28, now), { startDate: "2026-11-17", endDate: "2026-12-14" });
  assert.deepEqual(getPriorDateRange(28, now), { startDate: "2026-10-20", endDate: "2026-11-16" });
  for (const days of [1, 7, 28, 30, 90, 365]) {
    for (const at of ["2026-03-29T01:30:00Z", "2026-10-25T00:30:00Z", "2026-11-01T06:30:00Z", "2027-04-02T23:30:00Z", "2026-12-15T12:00:00Z"]) {
      const cur = getDateRange(days, new Date(at)), before = getPriorDateRange(days, new Date(at));
      assert.equal(rangeLength(cur), days, `${days} days at ${at}`);
      assert.equal(rangeLength(before), days, `${days} days before, at ${at}`);
      assert.equal(addDays(before.endDate, 1), cur.startDate, "the two periods touch");
    }
  }

  // The same answer in a process running in another time zone.
  const analytics = fileURLToPath(new URL("../dist/analytics.js", import.meta.url));
  const script = `const a = require(${JSON.stringify(analytics)}); const n = new Date("2026-12-15T00:30:00Z"); console.log(JSON.stringify([a.getDateRange(28, n), a.getPriorDateRange(28, n)]));`;
  for (const TZ of ["Europe/London", "America/Los_Angeles", "Asia/Dubai", "Pacific/Kiritimati"]) {
    const out = execFileSync(process.execPath, ["-e", script], { encoding: "utf8", env: { ...process.env, TZ } });
    assert.deepEqual(JSON.parse(out), [{ startDate: "2026-11-17", endDate: "2026-12-14" }, { startDate: "2026-10-20", endDate: "2026-11-16" }], TZ);
  }
});

test("a period length that is not a whole number still gives two periods of the same length", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.deepEqual([7.5, 1.5, 28.2, 0, -3, NaN, 28].map(wholeDays), [7, 1, 28, 1, 1, 1, 28]);
  for (const days of [7.5, 1.5, 28.2, 0, -3]) {
    const cur = getDateRange(days, now), before = getPriorDateRange(days, now);
    assert.equal(rangeLength(cur), wholeDays(days), `${days}`);
    assert.equal(rangeLength(before), wholeDays(days), `${days} before`);
    assert.equal(addDays(before.endDate, 1), cur.startDate);
    assert.ok(cur.startDate <= cur.endDate);
  }
});
