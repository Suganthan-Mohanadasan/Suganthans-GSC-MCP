"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.contentDecay = contentDecay;
const analytics_js_1 = require("../analytics.js");
const attach_js_1 = require("../genai/attach.js");
const split_js_1 = require("../genai/split.js");
async function contentDecay(deps = { fetchAllRows: analytics_js_1.fetchAllRows, fetchGenAiRows: analytics_js_1.fetchGenAiRows }) {
    // Three periods of 30 days. The most recent ends yesterday.
    const range1 = { startDate: (0, analytics_js_1.daysAgo)(30), endDate: (0, analytics_js_1.daysAgo)(1) };
    const range2 = { startDate: (0, analytics_js_1.daysAgo)(60), endDate: (0, analytics_js_1.daysAgo)(31) };
    const range3 = { startDate: (0, analytics_js_1.daysAgo)(90), endDate: (0, analytics_js_1.daysAgo)(61) };
    const [rows1, rows2, rows3] = await Promise.all([
        deps.fetchAllRows({ ...range1, dimensions: ["page"] }),
        deps.fetchAllRows({ ...range2, dimensions: ["page"] }),
        deps.fetchAllRows({ ...range3, dimensions: ["page"] }),
    ]);
    const toMap = (rows) => {
        const map = new Map();
        for (const r of rows) {
            map.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions, position: r.position });
        }
        return map;
    };
    const map1 = toMap(rows1);
    const map2 = toMap(rows2);
    const map3 = toMap(rows3);
    const decaying = [];
    // Check all pages that exist in the oldest period
    for (const [page, p3] of map3) {
        const p2 = map2.get(page);
        const p1 = map1.get(page);
        if (!p2 || !p1)
            continue;
        // Consistent downward trend: p3 > p2 > p1 in clicks
        if (p3.clicks <= p2.clicks || p2.clicks <= p1.clicks)
            continue;
        // Must have had meaningful traffic in the oldest period
        if (p3.clicks < 10)
            continue;
        const totalClickLoss = p3.clicks - p1.clicks;
        let positionTrend;
        if (p1.position > p3.position + 2) {
            positionTrend = "Rankings declining";
        }
        else if (p1.position < p3.position - 2) {
            positionTrend = "Rankings improved but traffic still dropped (possible search demand decline)";
        }
        else {
            positionTrend = "Rankings stable (possible CTR or demand decline)";
        }
        decaying.push({
            page,
            period1Clicks: p1.clicks,
            period2Clicks: p2.clicks,
            period3Clicks: p3.clicks,
            totalClickLoss,
            period1Position: Math.round(p1.position * 10) / 10,
            period2Position: Math.round(p2.position * 10) / 10,
            period3Position: Math.round(p3.position * 10) / 10,
            positionTrend,
        });
    }
    decaying.sort((a, b) => b.totalClickLoss - a.totalClickLoss);
    const top = decaying.slice(0, 50);
    // v2.6: was the page shown inside AI answers more over the three periods?
    // Three extra calls; when any is unavailable the rows go out as before.
    const [ai1, ai2, ai3] = await Promise.all([
        (0, attach_js_1.aiCountsByPage)(range1, deps.fetchGenAiRows),
        (0, attach_js_1.aiCountsByPage)(range2, deps.fetchGenAiRows),
        (0, attach_js_1.aiCountsByPage)(range3, deps.fetchGenAiRows),
    ]);
    // Nothing in any period means Google has no AI data for the property.
    if (ai1 && ai2 && ai3 && ai1.size + ai2.size + ai3.size > 0) {
        for (const row of top) {
            const impressions = (all) => all.get(row.page)?.impressions || 0;
            const share = (ai, all) => (0, split_js_1.pct)(ai.get(row.page)?.impressions || 0, impressions(all));
            const s1 = share(ai1, map1), s2 = share(ai2, map2), s3 = share(ai3, map3);
            row.aiShareOfImpressions = { period1: s1, period2: s2, period3: s3 };
            // A share of a handful of impressions is noise, so the trend needs a
            // base in both of the periods it compares.
            const enough = impressions(map1) >= split_js_1.MIN_RATE_BASE && impressions(map3) >= split_js_1.MIN_RATE_BASE;
            row.aiTrend = !enough
                ? `Too few impressions in the oldest or the latest period (under ${split_js_1.MIN_RATE_BASE}) to read a trend in the AI share.`
                : Math.max(s1, s2, s3) - Math.min(s1, s2, s3) < 5
                    ? "Share of impressions inside AI answers is steady, so the decline is not the page moving into or out of AI answers. An AI answer that does not link to the page is not in this number."
                    : s1 - s3 >= 10
                        ? `Shown inside AI answers more: ${s3}% of impressions in the oldest period, ${s1}% in the latest. Run click_loss_breakdown on this page to see how many clicks moved with it.`
                        : s3 - s1 >= 10
                            ? `Shown inside AI answers less: ${s3}% of impressions in the oldest period, ${s1}% in the latest.`
                            : `Share of impressions inside AI answers moved between the periods without a clear direction: ${s3}% in the oldest, ${s2}% in the middle one, ${s1}% in the latest.`;
        }
    }
    return top;
}
