"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clickLossBreakdown = clickLossBreakdown;
const analytics_js_1 = require("../analytics.js");
const split_js_1 = require("../genai/split.js");
const deps_js_1 = require("../genai/deps.js");
const known_issues_js_1 = require("../genai/known-issues.js");
/**
 * click_loss_breakdown (v2.6): my clicks changed. How much of that moved
 * with my links being inside AI answers?
 *
 * Compares two periods and splits the change in clicks into four lines that
 * add up exactly: appearances, the share of appearances inside AI answers,
 * the click rate outside AI answers and the click rate inside them. It works
 * for the whole property and for each page.
 *
 * Google counts an AI answer only when it links to the property. An AI
 * answer that leaves the property out is a normal appearance in this data
 * (it appeared above the property's result) or no appearance at all (an AI Mode
 * answer without the link), so the split can say a change moved with the
 * share inside AI answers and can never say a change had nothing to do
 * with AI.
 */
const HOW_TO_READ = [
    "appearances: you showed up in more or fewer searches. Demand, seasonality, visibility, or searches answered by an AI answer that did not show you (an AI Mode answer without your link records nothing for you). Extra appearances are valued at what an appearance earns in the later period, missing ones at what one earned in the earlier period.",
    "more_or_fewer_inside_ai_answers: the share of your appearances that were inside AI answers changed. Pages are usually clicked at a different rate there, so the same number of appearances yields a different number of clicks. The appearances that moved are valued at what they earned where they were before and what they earn where they are now.",
    "click_rate_outside_ai_answers: people clicked your normal results more or less often. Position, the snippet, a new search feature above you, or an AI answer that shows without linking to you (Google counts that search as a normal appearance).",
    "click_rate_inside_ai_answers: people clicked your links inside AI answers more or less often. Both click rate lines cover the appearances that stayed on their side.",
    "The four lines add up to the change in clicks exactly. They are arithmetic on Google's counts, not estimates.",
    "lines_cancel_out: the net change is small beside the lines under it, so no single line is called the cause. Read the lines.",
    "counts_do_not_fit: Google filed more clicks outside AI answers than impressions there, which happens on a page that is almost always inside AI answers (see the counting note below). The lines add up but cannot be told apart reliably.",
    "unclear_share_inside_ai: the two ends of ai_answers_range give different answers, so the verdict does not pick one.",
    "ai_answers_range: read the AI line as this range when it is present. " + split_js_1.COUNTING_NOTE,
];
const CANNOT_SEE = [
    split_js_1.UNLINKED_AI_NOTE,
    "Why the click rate outside AI answers changed. Check position with traffic_drops or check_alerts.",
    "Queries. Google gives no query breakdown for AI answers.",
    "Whether the AI answer caused the change. The AI line is the number of clicks that moved with the share of appearances inside AI answers.",
    "Anything before " + analytics_js_1.GENAI_DATA_START + ", the first day with generative AI data.",
];
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
function resolvePeriods(opts, now) {
    const given = [opts.startDate, opts.endDate, opts.compareStartDate, opts.compareEndDate].filter(Boolean);
    for (const d of given) {
        if (!(0, analytics_js_1.isIsoDate)(d))
            throw new Error(`"${d}" is not a date in YYYY-MM-DD form.`);
    }
    if ((opts.startDate && !opts.endDate) || (!opts.startDate && opts.endDate)) {
        throw new Error("Give both start_date and end_date, or neither.");
    }
    if ((opts.compareStartDate && !opts.compareEndDate) || (!opts.compareStartDate && opts.compareEndDate)) {
        throw new Error("Give both compare_start_date and compare_end_date, or neither.");
    }
    const current = opts.startDate && opts.endDate
        ? { startDate: opts.startDate, endDate: opts.endDate }
        : (0, deps_js_1.lastDays)(opts.days ?? 28, now);
    if (current.startDate > current.endDate)
        throw new Error("start_date is after end_date.");
    const prior = opts.compareStartDate && opts.compareEndDate
        ? { startDate: opts.compareStartDate, endDate: opts.compareEndDate }
        : (0, deps_js_1.periodBefore)(current);
    if (prior.startDate > prior.endDate)
        throw new Error("compare_start_date is after compare_end_date.");
    if (prior.endDate >= current.startDate) {
        throw new Error("The comparison period must end before the main period starts.");
    }
    return { current, prior };
}
async function clickLossBreakdown(opts = {}, deps = deps_js_1.defaultDeps) {
    const { current, prior } = resolvePeriods(opts, deps.now());
    const periods = { prior, current };
    if (prior.startDate < analytics_js_1.GENAI_DATA_START) {
        return {
            summary: `Google has generative AI data from ${analytics_js_1.GENAI_DATA_START} only, and the comparison period starts on ${prior.startDate}. ` +
                "Pick two periods on or after that date to split a click change into its four lines.",
            available: false,
            periods,
            what_this_cannot_see: CANNOT_SEE,
        };
    }
    const pageFilter = opts.page
        ? [{ filters: [{ dimension: "page", operator: "equals", expression: opts.page }] }]
        : undefined;
    const web = (range, dimensions) => deps.fetchAllRows({ ...range, dimensions, dimensionFilterGroups: pageFilter, type: "web" });
    const ai = (range, dimensions) => deps.fetchGenAiRows({ ...range, dimensions, dimensionFilterGroups: pageFilter, type: "web" });
    // Property totals (or the single page's totals) and per page rows, for both
    // scopes and both periods. Each pair uses the same dimensions and filter,
    // so Google aggregates the two sides the same way.
    // A single page needs no per page rows: its totals are the answer.
    const perPage = (call) => (opts.page ? Promise.resolve([]) : call());
    const [webTotalA, aiTotalA, webTotalB, aiTotalB, webPageA, aiPageA, webPageB, aiPageB] = await Promise.all([
        web(prior, []), ai(prior, []), web(current, []), ai(current, []),
        perPage(() => web(prior, ["page"])), perPage(() => ai(prior, ["page"])),
        perPage(() => web(current, ["page"])), perPage(() => ai(current, ["page"])),
    ]);
    const overall = (0, split_js_1.breakdown)({ all: (0, split_js_1.sumCounts)(webTotalA), ai: (0, split_js_1.sumCounts)(aiTotalA) }, { all: (0, split_js_1.sumCounts)(webTotalB), ai: (0, split_js_1.sumCounts)(aiTotalB) });
    const toMap = (rows) => {
        const map = new Map();
        for (const r of rows) {
            if ((0, split_js_1.isSectionLink)(r.keys[0]))
                continue;
            map.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions });
        }
        return map;
    };
    const wA = toMap(webPageA), aA = toMap(aiPageA), wB = toMap(webPageB), aB = toMap(aiPageB);
    const zero = { clicks: 0, impressions: 0 };
    const pages = [];
    for (const page of new Set([...wA.keys(), ...wB.keys()])) {
        const b = (0, split_js_1.breakdown)({ all: wA.get(page) || zero, ai: aA.get(page) || zero }, { all: wB.get(page) || zero, ai: aB.get(page) || zero });
        if (b.change === 0)
            continue;
        pages.push({ page, ...b });
    }
    const top = Math.max(1, opts.topPages ?? 10);
    const losses = pages.filter((p) => p.change < 0).sort((a, b) => a.change - b.change);
    const gains = pages.filter((p) => p.change > 0).sort((a, b) => b.change - a.change);
    const scope = opts.page ? `For ${opts.page}` : "Across the property";
    const sameLength = (0, analytics_js_1.rangeLength)(prior) === (0, analytics_js_1.rangeLength)(current);
    const direction = overall.change < 0 ? "fell" : overall.change > 0 ? "rose" : "held";
    const summary = `${scope}, clicks ${direction} from ${overall.clicks_prior} (${prior.startDate} to ${prior.endDate}) to ${overall.clicks_current} (${current.startDate} to ${current.endDate}). ` +
        overall.verdict_text +
        (overall.verdict !== "no_change" && overall.verdict !== "too_small_to_read"
            ? ` The four lines are appearances ${signed(overall.lines.appearances)}, share inside AI answers ${signed(overall.lines.more_or_fewer_inside_ai_answers)}, click rate outside AI answers ${signed(overall.lines.click_rate_outside_ai_answers)} and click rate inside AI answers ${signed(overall.lines.click_rate_inside_ai_answers)}.`
            : "");
    return {
        summary,
        available: true,
        periods,
        data_notes: [
            ...(0, known_issues_js_1.knownIssueNotes)([prior, current], ["ai_search"]),
            ...(sameLength ? [] : [`The two periods differ in length (${(0, analytics_js_1.rangeLength)(prior)} and ${(0, analytics_js_1.rangeLength)(current)} days), so part of the appearances line is simply the extra or missing days.`]),
            ...(opts.page ? [] : ["The property block counts each search once for the property. The page rows count per page, so they do not add up to the property block."]),
            ...(opts.page ? [] : ["Section link URLs (a page address with a #fragment) are left out of the page rows."]),
            "If either period includes the last two or three days, those numbers can still change.",
            ...(overall.verdict === "no_ai_appearances"
                ? ["Google returned no AI answer numbers for either period. It has none when nothing was linked inside an AI answer, and none for a property with too little AI data to report, so the AI lines are zero and the split works on appearances and click rate only."]
                : []),
            ...(opts.page && overall.inputs.prior.impressions === 0 && overall.inputs.current.impressions === 0
                ? ["Google returned nothing for this page in either period. Check that the address matches Search Console exactly, including the trailing slash."]
                : []),
        ],
        [opts.page ? "page" : "property"]: opts.page ? { page: opts.page, ...overall } : overall,
        ...(opts.page
            ? {}
            : {
                pages_that_lost_most: losses.slice(0, top),
                pages_with_losses: losses.length,
                ...(opts.includeGains ? { pages_that_gained_most: gains.slice(0, top), pages_with_gains: gains.length } : {}),
            }),
        how_to_read: HOW_TO_READ,
        what_this_cannot_see: CANNOT_SEE,
    };
}
