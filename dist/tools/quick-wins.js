"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.escapeForRegex = escapeForRegex;
exports.wholeQueryFilters = wholeQueryFilters;
exports.quickWins = quickWins;
const analytics_js_1 = require("../analytics.js");
const attach_js_1 = require("../genai/attach.js");
const split_js_1 = require("../genai/split.js");
/** Escapes a query for Search Console's RE2 regex filters. */
function escapeForRegex(value) {
    return value.replace(/[\\.+*?()[\]{}^$|]/g, "\\$&");
}
/**
 * Regex filters matching whole queries, split so that no filter passes
 * Search Console's 4096 character limit.
 */
function wholeQueryFilters(queries, maxChars = 3000) {
    const filters = [];
    let batch = [];
    let size = 0;
    for (const q of queries) {
        const escaped = escapeForRegex(q);
        if (batch.length > 0 && size + escaped.length + 1 > maxChars) {
            filters.push(`^(${batch.join("|")})$`);
            batch = [];
            size = 0;
        }
        batch.push(escaped);
        size += escaped.length + 1;
    }
    if (batch.length > 0)
        filters.push(`^(${batch.join("|")})$`);
    return filters;
}
// Expected CTR by position (used to estimate traffic gain if position improves)
const EXPECTED_CTR = [0.285, 0.157, 0.110, 0.080, 0.072, 0.051, 0.040, 0.032, 0.028, 0.025];
function expectedCtrAtPosition(pos) {
    if (pos <= 0)
        return 0.285;
    if (pos <= 10)
        return EXPECTED_CTR[Math.floor(pos) - 1];
    return Math.max(0.005, 0.025 - (pos - 10) * 0.002);
}
async function quickWins(days = 28, minImpressions = 100, maxPosition = 15, deps = { fetchAllRows: analytics_js_1.fetchAllRows, fetchGenAiRows: analytics_js_1.fetchGenAiRows }) {
    const { startDate, endDate } = (0, analytics_js_1.getDateRange)(days);
    const rows = await deps.fetchAllRows({
        startDate,
        endDate,
        dimensions: ["query"],
    });
    const wins = [];
    for (const row of rows) {
        const position = row.position;
        const impressions = row.impressions;
        if (position < 4 || position > maxPosition)
            continue;
        if (impressions < minImpressions)
            continue;
        // Opportunity = impressions * (CTR at position 3 - current CTR)
        const targetCtr = expectedCtrAtPosition(3);
        const currentCtr = row.ctr;
        const opportunity = Math.round(impressions * Math.max(0, targetCtr - currentCtr));
        wins.push({
            query: row.keys[0],
            clicks: row.clicks,
            impressions,
            ctr: Math.round(row.ctr * 10000) / 100,
            position: Math.round(position * 10) / 10,
            opportunity,
        });
    }
    wins.sort((a, b) => b.opportunity - a.opportunity);
    const top = wins.slice(0, 50);
    // v2.6: name each query's main page and say how much of that page's
    // visibility sits inside AI answers. An extra; the list stands without it.
    try {
        const range = { startDate, endDate };
        const aiByPage = await (0, attach_js_1.aiCountsByPage)(range, deps.fetchGenAiRows);
        // No rows at all means Google has no AI data for the property: no extra pulls, and the list goes out as before.
        if (aiByPage && aiByPage.size > 0 && top.length > 0) {
            const [pageRows, ...queryPageBatches] = await Promise.all([
                deps.fetchAllRows({ ...range, dimensions: ["page"] }),
                ...wholeQueryFilters(top.map((w) => w.query)).map((expression) => deps.fetchAllRows({
                    ...range,
                    dimensions: ["query", "page"],
                    dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: "includingRegex", expression }] }],
                })),
            ]);
            const pageImpressions = new Map(pageRows.map((r) => [r.keys[0], r.impressions]));
            const best = new Map();
            for (const r of queryPageBatches.flat()) {
                const [query, page] = r.keys;
                const seen = best.get(query);
                if (!seen || r.impressions > seen.impressions)
                    best.set(query, { page, impressions: r.impressions });
            }
            for (const win of top) {
                const page = best.get(win.query)?.page;
                if (!page)
                    continue;
                win.topPage = page;
                win.topPageAiShareOfImpressions = (0, split_js_1.pct)(aiByPage.get(page)?.impressions || 0, pageImpressions.get(page) || 0);
            }
        }
    }
    catch {
        // Leave the list as it was.
    }
    return top;
}
