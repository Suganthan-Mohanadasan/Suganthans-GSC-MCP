import { addDays, clampToGenAiStart, rangeLength, GENAI_DATA_START } from "../analytics.js";
import { COUNTING_NOTE, Counts, MARKET_RULE_TEXT, UNLINKED_AI_NOTE, makeSplit, marketDirection, pct, sumCounts } from "../genai/split.js";
import { DateRange, GenAiDeps, defaultDeps, lastDays, monthEnd, monthKey, weekStart } from "../genai/deps.js";
import { knownIssueNotes } from "../genai/known-issues.js";

/**
 * genai_overview (v2.6): how much of a property's Google traffic comes
 * through AI answers.
 *
 * Since 9 December 2026 the Search Analytics API takes scope=generativeAi
 * and returns clicks, impressions and CTR for links shown inside AI
 * Overviews and AI Mode. Those numbers are a subset of the web numbers for
 * the same request, so this tool pulls both and subtracts, which gives the
 * side by side view Search Console itself does not show.
 */

const CANNOT_SEE = [
  "Queries. Google gives no query breakdown for AI answers, so this says how much traffic comes through them, not which searches.",
  "AI Overviews and AI Mode separately. Google reports the two together.",
  "Position inside AI answers. Google returns none for this data.",
  "Why a share moved. A rising share can mean Google shows AI answers on more searches, or cites you more often.",
  UNLINKED_AI_NOTE,
  "Other assistants. This is Google Search only, not ChatGPT, Gemini the app, Perplexity or Claude.",
];

interface Keyed {
  keys: string[];
  clicks: number;
  impressions: number;
}

function byKey(rows: Keyed[]): Map<string, Counts> {
  const map = new Map<string, Counts>();
  for (const r of rows) {
    const k = r.keys[0];
    const prev = map.get(k) || { clicks: 0, impressions: 0 };
    map.set(k, { clicks: prev.clicks + r.clicks, impressions: prev.impressions + r.impressions });
  }
  return map;
}

const ZERO: Counts = { clicks: 0, impressions: 0 };

export async function genaiOverview(
  days: number = 90,
  granularity: "auto" | "week" | "month" = "auto",
  countryLimit: number = 15,
  deps: GenAiDeps = defaultDeps
) {
  const requested = lastDays(days, deps.now());
  const clamped = clampToGenAiStart(requested);
  const period: DateRange = { startDate: clamped.startDate, endDate: clamped.endDate };

  if (clamped.empty) {
    return {
      summary: `Google has generative AI data from ${GENAI_DATA_START} only, and the requested period ends before that.`,
      has_data: false,
      period,
      what_this_cannot_see: CANNOT_SEE,
    };
  }

  // Markets switching on or off are found by comparing the first third of
  // the period with the last third, which needs three weeks of data.
  const length = rangeLength(period);
  const thirds = length >= 21;
  const third = Math.floor(length / 3);
  const firstThird: DateRange = { startDate: period.startDate, endDate: addDays(period.startDate, third - 1) };
  const lastThird: DateRange = { startDate: addDays(period.endDate, -(third - 1)), endDate: period.endDate };

  const web = (range: DateRange, dimensions: string[]) =>
    deps.fetchAllRows({ ...range, dimensions, type: "web" });
  const ai = (range: DateRange, dimensions: string[]) =>
    deps.fetchGenAiRows({ ...range, dimensions, type: "web" });
  // The other surfaces are extras. A failure there must not sink the web numbers.
  const quietly = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

  const [
    webByDate, aiByDate,
    webByDevice, aiByDevice,
    webByCountry, aiByCountry,
    webCountryA, aiCountryA, webCountryB, aiCountryB,
    discoverAll, discoverAi, multimodalAll, multimodalAi,
  ] = await Promise.all([
    web(period, ["date"]), ai(period, ["date"]),
    web(period, ["device"]), ai(period, ["device"]),
    web(period, ["country"]), ai(period, ["country"]),
    thirds ? web(firstThird, ["country"]) : Promise.resolve([]),
    thirds ? ai(firstThird, ["country"]) : Promise.resolve([]),
    thirds ? web(lastThird, ["country"]) : Promise.resolve([]),
    thirds ? ai(lastThird, ["country"]) : Promise.resolve([]),
    quietly(deps.fetchAllRows({ ...period, dimensions: [], type: "discover" })),
    quietly(deps.fetchGenAiRows({ ...period, dimensions: [], type: "discover" })),
    quietly(deps.fetchAllRows({ ...period, dimensions: [], type: "webMultimodal" })),
    quietly(deps.fetchGenAiRows({ ...period, dimensions: [], type: "webMultimodal" })),
  ]);

  const totals = makeSplit(sumCounts(webByDate), sumCounts(aiByDate));

  // Trend, by week or by month.
  const bucketOf = (granularity === "month" || (granularity === "auto" && length > 120)) ? monthKey : weekStart;
  const unit = bucketOf === monthKey ? "month" : "week";
  const buckets = new Map<string, { all: Counts; ai: Counts }>();
  const add = (rows: Keyed[], side: "all" | "ai") => {
    for (const r of rows) {
      const k = bucketOf(r.keys[0]);
      const b = buckets.get(k) || { all: { ...ZERO }, ai: { ...ZERO } };
      b[side].clicks += r.clicks;
      b[side].impressions += r.impressions;
      buckets.set(k, b);
    }
  };
  add(webByDate, "all");
  add(aiByDate, "ai");
  const trend = [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, b]) => {
      const start = unit === "month" ? `${key}-01` : key;
      const end = unit === "month" ? monthEnd(start) : addDays(key, 6);
      const split = makeSplit(b.all, b.ai);
      return {
        [unit]: key,
        partial: start < period.startDate || end > period.endDate,
        clicks: b.all.clicks,
        impressions: b.all.impressions,
        ai_clicks: b.ai.clicks,
        ai_impressions: b.ai.impressions,
        ai_share_of_clicks_pct: split.ai_share_of_clicks_pct,
        ai_share_of_impressions_pct: split.ai_share_of_impressions_pct,
        ctr_inside_ai_pct: split.inside_ai.ctr_pct,
        ctr_outside_ai_pct: split.outside_ai.ctr_pct,
      };
    });

  // Devices.
  const aiDevice = byKey(aiByDevice);
  const byDevice = [...byKey(webByDevice).entries()]
    .sort((a, b) => b[1].impressions - a[1].impressions)
    .map(([device, all]) => ({ device, ...makeSplit(all, aiDevice.get(device) || ZERO) }));

  // Countries, largest first.
  const aiCountry = byKey(aiByCountry);
  const byCountry = [...byKey(webByCountry).entries()]
    .sort((a, b) => b[1].impressions - a[1].impressions)
    .slice(0, Math.max(1, countryLimit))
    .map(([country, all]) => ({ country, ...makeSplit(all, aiCountry.get(country) || ZERO) }));

  // Markets where AI answers switched on or off for this property.
  const wA = byKey(webCountryA), aA = byKey(aiCountryA), wB = byKey(webCountryB), aB = byKey(aiCountryB);

  const marketsSwitching: Array<{
    country: string;
    direction: "on" | "off";
    earlier_ai_share_of_impressions_pct: number;
    later_ai_share_of_impressions_pct: number;
    later_ai_impressions: number;
    later_ai_clicks: number;
  }> = [];
  if (thirds) {
    for (const country of new Set([...wA.keys(), ...wB.keys()])) {
      const a = wA.get(country), b = wB.get(country);
      if (!a || !b) continue;
      const before = { all: a, ai: aA.get(country) || ZERO };
      const after = { all: b, ai: aB.get(country) || ZERO };
      const direction = marketDirection(before, after);
      if (!direction) continue;
      marketsSwitching.push({
        country,
        direction,
        earlier_ai_share_of_impressions_pct: pct(before.ai.impressions, a.impressions),
        later_ai_share_of_impressions_pct: pct(after.ai.impressions, b.impressions),
        later_ai_impressions: after.ai.impressions,
        later_ai_clicks: after.ai.clicks,
      });
    }
    marketsSwitching.sort((x, y) => y.later_ai_impressions - x.later_ai_impressions);
  }

  // Discover and multimodal. AI data may be absent for either, which is not
  // an error. A failed AI call is not the same thing and is never shown as zero.
  const surface = (all: Keyed[] | null, inside: Keyed[] | null) => {
    if (!all) return { available: false as const, note: "Google returned an error for this surface." };
    if (!inside) {
      const total = sumCounts(all);
      return {
        available: false as const,
        all: { ...total, ctr_pct: pct(total.clicks, total.impressions) },
        note: "Google returned the overall numbers for this surface and an error for the AI numbers, so there is no split.",
      };
    }
    const split = makeSplit(sumCounts(all), sumCounts(inside));
    return {
      available: true as const,
      ...split,
      note: split.inside_ai.impressions === 0 ? "No impressions inside AI features on this surface in the period." : undefined,
    };
  };

  // The summary compares whole weeks or months only. A part of one can be a
  // single day with a handful of clicks.
  const whole = trend.filter((t) => !t.partial);
  const firstBucket = whole[0];
  const lastBucket = whole[whole.length - 1];
  const label = (t: Record<string, unknown>) => String(t[unit]);
  const summary = totals.all.impressions === 0
    ? `No web search impressions between ${period.startDate} and ${period.endDate}.`
    : totals.inside_ai.impressions === 0
      ? `No impressions inside AI answers between ${period.startDate} and ${period.endDate}. Google shows this data only for properties with enough AI impressions, and not at all for a property excluded from generative AI features in Search Console settings.`
      : `${totals.ai_share_of_clicks_pct}% of web search clicks (${totals.inside_ai.clicks} of ${totals.all.clicks}) and ${totals.ai_share_of_impressions_pct}% of impressions came through AI answers between ${period.startDate} and ${period.endDate}. ` +
        `Links inside AI answers were clicked ${totals.inside_ai.ctr_pct}% of the time, against ${totals.outside_ai.ctr_pct}% for everything else.` +
        (whole.length >= 2
          ? ` AI share of clicks was ${firstBucket.ai_share_of_clicks_pct}% in the ${unit} of ${label(firstBucket)} and ${lastBucket.ai_share_of_clicks_pct}% in the ${unit} of ${label(lastBucket)}.`
          : "");

  return {
    summary,
    has_data: totals.inside_ai.impressions > 0,
    period,
    data_notes: [
      ...(clamped.clamped ? [`Generative AI data starts on ${GENAI_DATA_START}, so the period was shortened to begin there.`] : []),
      ...knownIssueNotes([period], ["ai_search", "ai_discover"]),
      "The last two or three days are still being collected by Google and can change.",
      "Totals are for the property. Page level numbers (genai_pages) are counted per page and add up differently.",
      COUNTING_NOTE,
    ],
    totals,
    trend_unit: unit,
    trend,
    by_device: byDevice,
    by_country: byCountry,
    markets_switching: marketsSwitching,
    markets_switching_rule: thirds
      ? `Compares ${firstThird.startDate} to ${firstThird.endDate} with ${lastThird.startDate} to ${lastThird.endDate}. ${MARKET_RULE_TEXT}`
      : "Needs a period of at least 21 days.",
    other_surfaces: {
      discover: surface(discoverAll, discoverAi),
      multimodal: surface(multimodalAll, multimodalAi),
    },
    what_this_cannot_see: CANNOT_SEE,
  };
}
