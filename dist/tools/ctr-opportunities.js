"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ctrOpportunities = ctrOpportunities;
const analytics_js_1 = require("../analytics.js");
const attach_js_1 = require("../genai/attach.js");
const split_js_1 = require("../genai/split.js");
const EXPECTED_CTR = [0.285, 0.157, 0.110, 0.080, 0.072, 0.051, 0.040, 0.032, 0.028, 0.025];
function expectedCtrAtPosition(pos) {
    if (pos <= 0)
        return 0.285;
    if (pos <= 10)
        return EXPECTED_CTR[Math.floor(pos) - 1];
    return Math.max(0.005, 0.025 - (pos - 10) * 0.002);
}
async function ctrOpportunities(days = 28, minImpressions = 500, deps = { fetchAllRows: analytics_js_1.fetchAllRows, fetchGenAiRows: analytics_js_1.fetchGenAiRows }) {
    const { startDate, endDate } = (0, analytics_js_1.getDateRange)(days);
    const [rows, aiPull] = await Promise.all([
        deps.fetchAllRows({
            startDate,
            endDate,
            dimensions: ["page"],
        }),
        (0, attach_js_1.aiCountsByPage)({ startDate, endDate }, deps.fetchGenAiRows),
    ]);
    // No rows at all means Google has no AI data for the property, and the list goes out as before.
    const aiByPage = aiPull && aiPull.size > 0 ? aiPull : null;
    const opportunities = [];
    for (const row of rows) {
        if (row.impressions < minImpressions)
            continue;
        if (row.position > 20)
            continue; // only care about pages that rank somewhat
        const expected = expectedCtrAtPosition(row.position);
        const gap = expected - row.ctr;
        if (gap <= 0.01)
            continue; // CTR is at or above benchmark
        const opportunity = {
            page: row.keys[0],
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: Math.round(row.ctr * 10000) / 100,
            position: Math.round(row.position * 10) / 10,
            expectedCtr: Math.round(expected * 10000) / 100,
            ctrGap: Math.round(gap * 10000) / 100,
            potentialExtraClicks: Math.round(row.impressions * gap),
        };
        if (aiByPage) {
            const ai = aiByPage.get(row.keys[0]) || { clicks: 0, impressions: 0 };
            const outsideImpressions = Math.max(0, row.impressions - ai.impressions);
            const outsideClicks = Math.max(0, row.clicks - ai.clicks);
            const outsideCtr = outsideImpressions > 0 ? outsideClicks / outsideImpressions : 0;
            opportunity.aiShareOfImpressions = (0, split_js_1.pct)(ai.impressions, row.impressions);
            opportunity.impressionsOutsideAi = outsideImpressions;
            opportunity.ctrOutsideAi = Math.round(outsideCtr * 10000) / 100;
            opportunity.potentialExtraClicksOutsideAi = Math.round(outsideImpressions * Math.max(0, expected - outsideCtr));
        }
        opportunities.push(opportunity);
    }
    // With AI data the list is ranked on what a rewrite can actually reach.
    const rank = (o) => o.potentialExtraClicksOutsideAi ?? o.potentialExtraClicks;
    opportunities.sort((a, b) => rank(b) - rank(a) || b.potentialExtraClicks - a.potentialExtraClicks);
    return opportunities.slice(0, 50);
}
