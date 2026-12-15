"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.multiSiteDashboard = multiSiteDashboard;
const analytics_js_1 = require("../analytics.js");
const auth_js_1 = require("../auth.js");
const attach_js_1 = require("../genai/attach.js");
const split_js_1 = require("../genai/split.js");
const platform_js_1 = require("../platform.js");
const list_properties_js_1 = require("./list-properties.js");
async function siteSnapshotForUrl(siteUrl, days) {
    const current = (0, analytics_js_1.getDateRange)(days);
    const prior = (0, analytics_js_1.getPriorDateRange)(days);
    const [currentRows, priorRows, ai] = await (0, auth_js_1.withSiteUrl)(siteUrl, () => Promise.all([
        (0, analytics_js_1.fetchAllRows)({ startDate: current.startDate, endDate: current.endDate, dimensions: ["date"] }),
        (0, analytics_js_1.fetchAllRows)({ startDate: prior.startDate, endDate: prior.endDate, dimensions: ["date"] }),
        (0, attach_js_1.aiCountsForProperty)(current),
    ])).catch((err) => {
        // A platform account that is listed but not verified answers 403. Say which one, and why.
        throw (0, platform_js_1.explainPropertyError)(err, siteUrl);
    });
    const sum = (rows) => {
        let clicks = 0, impressions = 0, posWeight = 0;
        for (const r of rows) {
            clicks += r.clicks;
            impressions += r.impressions;
            // Each row's position is already impression-weighted within the row, so
            // weighting by impressions here reproduces the true period-wide average
            posWeight += r.position * r.impressions;
        }
        return {
            clicks,
            impressions,
            ctr: impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0,
            position: impressions > 0 ? Math.round((posWeight / impressions) * 10) / 10 : 0,
        };
    };
    const c = sum(currentRows);
    const p = sum(priorRows);
    const clicksPercent = p.clicks > 0
        ? Math.round(((c.clicks - p.clicks) / p.clicks) * 10000) / 100
        : 0;
    let health;
    if (clicksPercent >= 0) {
        health = "healthy";
    }
    else if (clicksPercent > -20) {
        health = "warning";
    }
    else {
        health = "declining";
    }
    return {
        siteUrl,
        ...(ai
            ? {
                aiAnswers: {
                    clicks: ai.clicks,
                    impressions: ai.impressions,
                    shareOfClicks: (0, split_js_1.pct)(ai.clicks, c.clicks),
                    shareOfImpressions: (0, split_js_1.pct)(ai.impressions, c.impressions),
                },
            }
            : {}),
        current: c,
        change: {
            clicksPercent,
            impressionsPercent: p.impressions > 0
                ? Math.round(((c.impressions - p.impressions) / p.impressions) * 10000) / 100
                : 0,
            ctr: Math.round((c.ctr - p.ctr) * 100) / 100,
            position: Math.round((c.position - p.position) * 10) / 10,
        },
        health,
    };
}
async function multiSiteDashboard(siteUrls, days = 28) {
    const config = (0, auth_js_1.getConfig)();
    const urls = siteUrls && siteUrls.length > 0
        ? siteUrls
        : config.siteUrls.length > 0
            ? config.siteUrls
            : [config.siteUrl];
    if (urls.length === 0) {
        throw new Error("No site URLs provided. Pass site_urls parameter or set GSC_SITE_URLS environment variable.");
    }
    // Run all site snapshots in parallel, and look the properties up once so
    // platform properties can be named. The lookup is an extra: if it fails the
    // dashboard goes out without the labels.
    const [sites, entries] = await Promise.all([
        Promise.all(urls.map((url) => siteSnapshotForUrl(url, days))),
        (0, list_properties_js_1.listSitesFromApi)().catch(() => []),
    ]);
    const described = new Map();
    for (const entry of entries) {
        const d = (0, list_properties_js_1.describeProperty)(entry);
        if (d)
            described.set(d.site_url, d);
    }
    for (const site of sites) {
        const d = described.get(site.siteUrl);
        if (d)
            site.property = { type: d.type, platform: d.platform, handle: d.handle, label: d.label };
    }
    const healthyCount = sites.filter((s) => s.health === "healthy").length;
    const warningCount = sites.filter((s) => s.health === "warning").length;
    const decliningCount = sites.filter((s) => s.health === "declining").length;
    const summary = `${sites.length} sites analysed over ${days} days. ` +
        `${healthyCount} healthy, ${warningCount} warning, ${decliningCount} declining.`;
    return {
        periodDays: days,
        sites,
        summary,
    };
}
