"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.imageContentDecay = imageContentDecay;
const analytics_js_1 = require("../analytics.js");
/**
 * Image-search version of content-decay. Three 30-day windows running
 * back from yesterday. Pages with a consistent decline across all three
 * periods (clicks p3 > p2 > p1) are flagged, sorted by total click loss.
 *
 * Default minimum p3 clicks is lower than the web equivalent because image
 * search produces lower click volumes overall.
 */
async function imageContentDecay(minPeriod3Clicks = 5) {
    // Three periods of 30 days. The most recent ends yesterday.
    const range1 = { startDate: (0, analytics_js_1.daysAgo)(30), endDate: (0, analytics_js_1.daysAgo)(1) };
    const range2 = { startDate: (0, analytics_js_1.daysAgo)(60), endDate: (0, analytics_js_1.daysAgo)(31) };
    const range3 = { startDate: (0, analytics_js_1.daysAgo)(90), endDate: (0, analytics_js_1.daysAgo)(61) };
    const [rows1, rows2, rows3] = await Promise.all([
        (0, analytics_js_1.fetchAllRows)({
            ...range1,
            dimensions: ["page"],
            type: "image",
        }),
        (0, analytics_js_1.fetchAllRows)({
            ...range2,
            dimensions: ["page"],
            type: "image",
        }),
        (0, analytics_js_1.fetchAllRows)({
            ...range3,
            dimensions: ["page"],
            type: "image",
        }),
    ]);
    const toMap = (rows) => {
        const map = new Map();
        for (const r of rows) {
            map.set(r.keys[0], {
                clicks: r.clicks,
                impressions: r.impressions,
                position: r.position,
            });
        }
        return map;
    };
    const map1 = toMap(rows1);
    const map2 = toMap(rows2);
    const map3 = toMap(rows3);
    const decaying = [];
    for (const [page, p3] of map3) {
        const p2 = map2.get(page);
        const p1 = map1.get(page);
        if (!p2 || !p1)
            continue;
        // Consistent downward trend in image-search clicks
        if (p3.clicks <= p2.clicks || p2.clicks <= p1.clicks)
            continue;
        if (p3.clicks < minPeriod3Clicks)
            continue;
        const totalClickLoss = p3.clicks - p1.clicks;
        let positionTrend;
        if (p1.position > p3.position + 2) {
            positionTrend = "Image-search rankings declining";
        }
        else if (p1.position < p3.position - 2) {
            positionTrend =
                "Rankings improved but image-search clicks still dropped (thumbnail or CTR issue)";
        }
        else {
            positionTrend =
                "Rankings stable (likely thumbnail performance or query demand decline)";
        }
        decaying.push({
            page,
            period1Clicks: p1.clicks,
            period2Clicks: p2.clicks,
            period3Clicks: p3.clicks,
            totalClickLoss,
            period1Impressions: p1.impressions,
            period2Impressions: p2.impressions,
            period3Impressions: p3.impressions,
            period1Position: Math.round(p1.position * 10) / 10,
            period2Position: Math.round(p2.position * 10) / 10,
            period3Position: Math.round(p3.position * 10) / 10,
            positionTrend,
        });
    }
    decaying.sort((a, b) => b.totalClickLoss - a.totalClickLoss);
    return decaying.slice(0, 50);
}
