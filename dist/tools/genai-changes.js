"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.genaiChanges = genaiChanges;
const analytics_js_1 = require("../analytics.js");
const split_js_1 = require("../genai/split.js");
const deps_js_1 = require("../genai/deps.js");
const known_issues_js_1 = require("../genai/known-issues.js");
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
    split_js_1.UNLINKED_AI_NOTE,
    "Queries, and AI Overviews and AI Mode separately.",
    "Anything before " + analytics_js_1.GENAI_DATA_START + ", the first day with generative AI data.",
];
async function genaiChanges(days = 28, minImpressions = 20, rowLimit = 25, deps = deps_js_1.defaultDeps) {
    const current = (0, deps_js_1.lastDays)(days, deps.now());
    const prior = (0, deps_js_1.periodBefore)(current);
    const periods = { prior, current };
    if (prior.startDate < analytics_js_1.GENAI_DATA_START) {
        return {
            summary: `Google has generative AI data from ${analytics_js_1.GENAI_DATA_START} only, and the comparison period starts on ${prior.startDate}. Use a shorter period.`,
            available: false,
            periods,
            what_this_cannot_see: CANNOT_SEE,
        };
    }
    const ai = (range, dimensions) => deps.fetchGenAiRows({ ...range, dimensions, type: "web" });
    const web = (range, dimensions) => deps.fetchAllRows({ ...range, dimensions, type: "web" });
    const [aiPagesA, aiPagesB, aiCountryA, aiCountryB, webCountryA, webCountryB] = await Promise.all([
        ai(prior, ["page"]), ai(current, ["page"]),
        ai(prior, ["country"]), ai(current, ["country"]),
        web(prior, ["country"]), web(current, ["country"]),
    ]);
    const toMap = (rows, skipSections = false) => {
        const map = new Map();
        for (const r of rows) {
            if (skipSections && (0, split_js_1.isSectionLink)(r.keys[0]))
                continue;
            map.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions });
        }
        return map;
    };
    const a = toMap(aiPagesA, true), b = toMap(aiPagesB, true);
    const zero = { clicks: 0, impressions: 0 };
    const entered = [], left = [], doubled = [], halved = [];
    for (const page of new Set([...a.keys(), ...b.keys()])) {
        const p = a.get(page) || zero, c = b.get(page) || zero;
        const row = {
            page,
            ai_impressions_prior: p.impressions,
            ai_impressions_current: c.impressions,
            ai_clicks_prior: p.clicks,
            ai_clicks_current: c.clicks,
        };
        if (p.impressions === 0 && c.impressions >= minImpressions)
            entered.push(row);
        else if (c.impressions === 0 && p.impressions >= minImpressions)
            left.push(row);
        else if (p.impressions > 0 && c.impressions >= minImpressions && c.impressions >= 2 * p.impressions)
            doubled.push(row);
        else if (p.impressions >= minImpressions && c.impressions <= 0.5 * p.impressions)
            halved.push(row);
    }
    entered.sort((x, y) => y.ai_impressions_current - x.ai_impressions_current);
    left.sort((x, y) => y.ai_impressions_prior - x.ai_impressions_prior);
    doubled.sort((x, y) => (y.ai_impressions_current - y.ai_impressions_prior) - (x.ai_impressions_current - x.ai_impressions_prior));
    halved.sort((x, y) => (y.ai_impressions_prior - y.ai_impressions_current) - (x.ai_impressions_prior - x.ai_impressions_current));
    // Countries: AI answers switching on or off for this property.
    const wA = toMap(webCountryA), wB = toMap(webCountryB), cA = toMap(aiCountryA), cB = toMap(aiCountryB);
    const countries = [];
    for (const country of new Set([...wA.keys(), ...wB.keys()])) {
        const p = wA.get(country), c = wB.get(country);
        if (!p || !c)
            continue;
        const direction = (0, split_js_1.marketDirection)({ all: p, ai: cA.get(country) || zero }, { all: c, ai: cB.get(country) || zero });
        if (!direction)
            continue;
        countries.push({
            country,
            direction,
            ai_share_of_impressions_prior_pct: (0, split_js_1.pct)(cA.get(country)?.impressions || 0, p.impressions),
            ai_share_of_impressions_current_pct: (0, split_js_1.pct)(cB.get(country)?.impressions || 0, c.impressions),
            ai_clicks_current: cB.get(country)?.clicks || 0,
        });
    }
    const sum = (m) => [...m.values()].reduce((s, v) => ({ clicks: s.clicks + v.clicks, impressions: s.impressions + v.impressions }), { ...zero });
    const totalA = sum(a), totalB = sum(b);
    const lead = (rows) => (rows[0] ? `, led by ${rows[0].page} (${rows[0].ai_impressions_prior} to ${rows[0].ai_impressions_current} AI impressions)` : "");
    const summary = `Between ${prior.startDate} to ${prior.endDate} and ${current.startDate} to ${current.endDate}, ` +
        `${entered.length} pages entered AI answers${lead(entered)}, ${left.length} left${lead(left)}, ` +
        `${doubled.length} at least doubled${lead(doubled)} and ${halved.length} at least halved${lead(halved)}. ` +
        `Across all pages, impressions inside AI answers went from ${totalA.impressions} to ${totalB.impressions} and clicks from ${totalA.clicks} to ${totalB.clicks}.` +
        (countries.length ? ` AI answers switched ${countries.map((c) => `${c.direction} in ${c.country}`).join(", ")}.` : "");
    const limit = Math.max(1, rowLimit);
    return {
        summary,
        available: true,
        periods,
        rules: `Entered: no AI impressions before, at least ${minImpressions} now. Left: at least ${minImpressions} before, none now. ` +
            `Doubled: some before, at least twice as many now, and at least ${minImpressions} now. Halved: at least ${minImpressions} before and half or fewer now. ` +
            `Countries: ${split_js_1.MARKET_RULE_TEXT}`,
        data_notes: [
            ...(0, known_issues_js_1.knownIssueNotes)([prior, current], ["ai_search"]),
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
