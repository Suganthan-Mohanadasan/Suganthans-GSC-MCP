import { GENAI_DATA_START } from "../analytics.js";
import { Counts, MARKET_RULE_TEXT, UNLINKED_AI_NOTE, isSectionLink, marketDirection, pct } from "../genai/split.js";
import { DateRange, GenAiDeps, defaultDeps, lastDays, periodBefore } from "../genai/deps.js";
import { knownIssueNotes } from "../genai/known-issues.js";

/**
 * genai_changes (v2.6): what changed in AI answers between this period and
 * the one before it.
 *
 * Lists the pages that entered AI answers, left them, doubled or halved, and
 * the countries where AI answers switched on or off for the property. The
 * API keeps daily history, so this needs no saved snapshots.
 */

const CANNOT_SEE = [
  "Why a page entered or left. Google may have changed which searches get an AI answer, or which pages it uses.",
  UNLINKED_AI_NOTE,
  "Queries, and AI Overviews and AI Mode separately.",
  "Anything before " + GENAI_DATA_START + ", the first day with generative AI data.",
];

interface PageChange {
  page: string;
  ai_impressions_prior: number;
  ai_impressions_current: number;
  ai_clicks_prior: number;
  ai_clicks_current: number;
}

export async function genaiChanges(
  days: number = 28,
  minImpressions: number = 20,
  rowLimit: number = 25,
  deps: GenAiDeps = defaultDeps
) {
  const current: DateRange = lastDays(days, deps.now());
  const prior: DateRange = periodBefore(current);
  const periods = { prior, current };

  if (prior.startDate < GENAI_DATA_START) {
    return {
      summary:
        `Google has generative AI data from ${GENAI_DATA_START} only, and the comparison period starts on ${prior.startDate}. Use a shorter period.`,
      available: false,
      periods,
      what_this_cannot_see: CANNOT_SEE,
    };
  }

  const ai = (range: DateRange, dimensions: string[]) =>
    deps.fetchGenAiRows({ ...range, dimensions, type: "web" });
  const web = (range: DateRange, dimensions: string[]) =>
    deps.fetchAllRows({ ...range, dimensions, type: "web" });

  const [aiPagesA, aiPagesB, aiCountryA, aiCountryB, webCountryA, webCountryB] = await Promise.all([
    ai(prior, ["page"]), ai(current, ["page"]),
    ai(prior, ["country"]), ai(current, ["country"]),
    web(prior, ["country"]), web(current, ["country"]),
  ]);

  const toMap = (rows: Array<{ keys: string[]; clicks: number; impressions: number }>, skipSections = false) => {
    const map = new Map<string, Counts>();
    for (const r of rows) {
      if (skipSections && isSectionLink(r.keys[0])) continue;
      map.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions });
    }
    return map;
  };
  const a = toMap(aiPagesA, true), b = toMap(aiPagesB, true);
  const zero: Counts = { clicks: 0, impressions: 0 };

  const entered: PageChange[] = [], left: PageChange[] = [], doubled: PageChange[] = [], halved: PageChange[] = [];
  for (const page of new Set([...a.keys(), ...b.keys()])) {
    const p = a.get(page) || zero, c = b.get(page) || zero;
    const row: PageChange = {
      page,
      ai_impressions_prior: p.impressions,
      ai_impressions_current: c.impressions,
      ai_clicks_prior: p.clicks,
      ai_clicks_current: c.clicks,
    };
    if (p.impressions === 0 && c.impressions >= minImpressions) entered.push(row);
    else if (c.impressions === 0 && p.impressions >= minImpressions) left.push(row);
    else if (p.impressions > 0 && c.impressions >= minImpressions && c.impressions >= 2 * p.impressions) doubled.push(row);
    else if (p.impressions >= minImpressions && c.impressions <= 0.5 * p.impressions) halved.push(row);
  }
  entered.sort((x, y) => y.ai_impressions_current - x.ai_impressions_current);
  left.sort((x, y) => y.ai_impressions_prior - x.ai_impressions_prior);
  doubled.sort((x, y) => (y.ai_impressions_current - y.ai_impressions_prior) - (x.ai_impressions_current - x.ai_impressions_prior));
  halved.sort((x, y) => (y.ai_impressions_prior - y.ai_impressions_current) - (x.ai_impressions_prior - x.ai_impressions_current));

  // Countries: AI answers switching on or off for this property.
  const wA = toMap(webCountryA), wB = toMap(webCountryB), cA = toMap(aiCountryA), cB = toMap(aiCountryB);
  const countries: Array<{
    country: string;
    direction: "on" | "off";
    ai_share_of_impressions_prior_pct: number;
    ai_share_of_impressions_current_pct: number;
    ai_clicks_current: number;
  }> = [];
  for (const country of new Set([...wA.keys(), ...wB.keys()])) {
    const p = wA.get(country), c = wB.get(country);
    if (!p || !c) continue;
    const direction = marketDirection(
      { all: p, ai: cA.get(country) || zero },
      { all: c, ai: cB.get(country) || zero }
    );
    if (!direction) continue;
    countries.push({
      country,
      direction,
      ai_share_of_impressions_prior_pct: pct(cA.get(country)?.impressions || 0, p.impressions),
      ai_share_of_impressions_current_pct: pct(cB.get(country)?.impressions || 0, c.impressions),
      ai_clicks_current: cB.get(country)?.clicks || 0,
    });
  }

  const sum = (m: Map<string, Counts>) => [...m.values()].reduce((s, v) => ({ clicks: s.clicks + v.clicks, impressions: s.impressions + v.impressions }), { ...zero });
  const totalA = sum(a), totalB = sum(b);
  const lead = (rows: PageChange[]) => (rows[0] ? `, led by ${rows[0].page} (${rows[0].ai_impressions_prior} to ${rows[0].ai_impressions_current} AI impressions)` : "");
  const summary =
    `Between ${prior.startDate} to ${prior.endDate} and ${current.startDate} to ${current.endDate}, ` +
    `${entered.length} pages entered AI answers${lead(entered)}, ${left.length} left${lead(left)}, ` +
    `${doubled.length} at least doubled${lead(doubled)} and ${halved.length} at least halved${lead(halved)}. ` +
    `Across all pages, impressions inside AI answers went from ${totalA.impressions} to ${totalB.impressions} and clicks from ${totalA.clicks} to ${totalB.clicks}.` +
    (countries.length ? ` AI answers switched ${countries.map((c) => `${c.direction} in ${c.country}`).join(", ")}.` : "");

  const limit = Math.max(1, rowLimit);
  return {
    summary,
    available: true,
    periods,
    rules:
      `Entered: no AI impressions before, at least ${minImpressions} now. Left: at least ${minImpressions} before, none now. ` +
      `Doubled: some before, at least twice as many now, and at least ${minImpressions} now. Halved: at least ${minImpressions} before and half or fewer now. ` +
      `Countries: ${MARKET_RULE_TEXT}`,
    data_notes: [
      ...knownIssueNotes([prior, current], ["ai_search"]),
      "Page totals are counted per page and leave out section link URLs (a page address with a #fragment).",
      "If the current period includes the last two or three days, those numbers can still change.",
    ],
    ai_totals: { prior: totalA, current: totalB },
    counts: { entered: entered.length, left: left.length, doubled: doubled.length, halved: halved.length },
    entered: entered.slice(0, limit),
    left: left.slice(0, limit),
    doubled: doubled.slice(0, limit),
    halved: halved.slice(0, limit),
    countries_switching: countries,
    what_this_cannot_see: CANNOT_SEE,
  };
}
