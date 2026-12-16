"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noAiLine = void 0;
exports.aiCountsByPage = aiCountsByPage;
exports.aiCountsForProperty = aiCountsForProperty;
const analytics_js_1 = require("../analytics.js");
/**
 * For callers that never read the AI line (the report and the
 * recommendations tool). It makes no request, so the tool it is handed to
 * gives its plain answer at the cost it had before 2.6.
 */
const noAiLine = () => Promise.reject(new Error("The AI line was not asked for."));
exports.noAiLine = noAiLine;
/** AI clicks and impressions per page for a period, or null when unavailable. */
async function aiCountsByPage(range, fetcher = analytics_js_1.fetchGenAiRows) {
    // A period that starts before the data does would compare a full period
    // of web data with part of a period of AI data.
    if (range.startDate < analytics_js_1.GENAI_DATA_START)
        return null;
    try {
        const rows = await fetcher({ ...range, dimensions: ["page"], type: "web" });
        // Keyed by the exact address, section links (#fragment) included. The
        // older tools list those as rows of their own, so each has to meet its
        // own AI numbers and not read as zero.
        const map = new Map();
        for (const r of rows) {
            map.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions });
        }
        return map;
    }
    catch {
        return null;
    }
}
/** AI clicks and impressions for the whole property over a period, or null when unavailable. */
async function aiCountsForProperty(range, fetcher = analytics_js_1.fetchGenAiRows) {
    if (range.startDate < analytics_js_1.GENAI_DATA_START)
        return null;
    try {
        const rows = await fetcher({ ...range, dimensions: ["date"], type: "web" });
        let clicks = 0;
        let impressions = 0;
        for (const r of rows) {
            clicks += r.clicks;
            impressions += r.impressions;
        }
        // Nothing to count means Google has no AI data for this property and
        // period. It sends a row of zeros for each day in that case, not an empty list.
        if (clicks === 0 && impressions === 0)
            return null;
        return { clicks, impressions };
    }
    catch {
        return null;
    }
}
