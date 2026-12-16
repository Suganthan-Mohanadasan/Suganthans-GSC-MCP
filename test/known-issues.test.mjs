// Google's own dated data problems, passed on as notes.
import test from "node:test";
import assert from "node:assert/strict";
import { knownIssueNotes } from "../dist/genai/known-issues.js";
import { clickLossBreakdown } from "../dist/tools/click-loss-breakdown.js";
import { daily, fakeSearchConsole } from "./fixtures/fake-search-console.mjs";

const range = (startDate, endDate) => ({ startDate, endDate });

test("a period that includes 9 to 11 November 2026 carries Google's logging error", () => {
  assert.equal(knownIssueNotes([range("2026-11-01", "2026-11-30")], ["ai_search"]).length, 1);
  assert.match(knownIssueNotes([range("2026-11-11", "2026-11-20")], ["ai_search"])[0], /too few impressions inside AI answers from 9 to 11 November 2026/);
  assert.deepEqual(knownIssueNotes([range("2026-11-12", "2026-12-14")], ["ai_search"]), []);
  assert.deepEqual(knownIssueNotes([range("2026-10-01", "2026-10-31"), range("2026-12-01", "2026-12-14")], ["ai_search"]), []);
  assert.equal(knownIssueNotes([range("2026-10-01", "2026-10-31"), range("2026-11-01", "2026-11-30")], ["ai_search"]).length, 1, "either period counts");
  assert.deepEqual(knownIssueNotes([range("2026-11-01", "2026-11-30")], ["ai_discover"]), []);
  assert.equal(knownIssueNotes([range("2026-06-01", "2026-08-31")], ["ai_discover"]).length, 2);
  assert.deepEqual(knownIssueNotes([], ["ai_search"]), []);
});

test("the branded relabelling of 5 December 2026 applies only across that date", () => {
  assert.equal(knownIssueNotes([range("2026-11-20", "2026-12-14")], ["branded"]).length, 1);
  assert.equal(knownIssueNotes([range("2026-11-07", "2026-12-04"), range("2026-12-05", "2026-12-14")], ["branded"]).length, 1);
  assert.deepEqual(knownIssueNotes([range("2026-10-01", "2026-12-04")], ["branded"]), [], "wholly before");
  assert.deepEqual(knownIssueNotes([range("2026-12-05", "2026-12-31")], ["branded"]), [], "wholly after");
});

test("click_loss_breakdown passes the note on when a period is affected", async () => {
  const gsc = fakeSearchConsole(daily("2026-10-01", "2026-11-30", { page: "https://example.com/a/", impressions: 100, clicks: 5, aiImpressions: 20, aiClicks: 1 }));
  const deps = { ...gsc, now: () => new Date("2026-12-15T12:00:00Z") };
  const affected = await clickLossBreakdown({ startDate: "2026-11-01", endDate: "2026-11-30" }, deps);
  assert.match(affected.data_notes[0], /9 to 11 November 2026/);
  const clear = await clickLossBreakdown({ startDate: "2026-10-16", endDate: "2026-10-31" }, deps);
  assert.ok(!clear.data_notes.some((n) => /November 2026/.test(n)));
});
