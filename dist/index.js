#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mcp_js_1 = require("@modelcontextprotocol/sdk/server/mcp.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const zod_1 = require("zod");
const guardrails_js_1 = require("./guardrails.js");
const auth_js_1 = require("./auth.js");
const analytics_js_1 = require("./analytics.js");
const known_issues_js_1 = require("./genai/known-issues.js");
const platform_js_1 = require("./platform.js");
const version_js_1 = require("./version.js");
const quick_wins_js_1 = require("./tools/quick-wins.js");
const ctr_opportunities_js_1 = require("./tools/ctr-opportunities.js");
const traffic_drops_js_1 = require("./tools/traffic-drops.js");
const content_gaps_js_1 = require("./tools/content-gaps.js");
const site_snapshot_js_1 = require("./tools/site-snapshot.js");
const inspect_url_js_1 = require("./tools/inspect-url.js");
const cannibalization_check_js_1 = require("./tools/cannibalization-check.js");
const content_decay_js_1 = require("./tools/content-decay.js");
const topic_cluster_performance_js_1 = require("./tools/topic-cluster-performance.js");
const ctr_vs_benchmark_js_1 = require("./tools/ctr-vs-benchmark.js");
const verify_claim_js_1 = require("./tools/verify-claim.js");
const advanced_search_analytics_js_1 = require("./tools/advanced-search-analytics.js");
const check_alerts_js_1 = require("./tools/check-alerts.js");
const content_recommendations_js_1 = require("./tools/content-recommendations.js");
const generate_report_js_1 = require("./tools/generate-report.js");
const multi_site_dashboard_js_1 = require("./tools/multi-site-dashboard.js");
const submit_url_js_1 = require("./tools/submit-url.js");
const submit_sitemap_js_1 = require("./tools/submit-sitemap.js");
// v2.3 image SEO tools — paired with the Image SEO post on suganthan.com.
const image_keyword_overview_js_1 = require("./tools/image-keyword-overview.js");
const image_search_quick_wins_js_1 = require("./tools/image-search-quick-wins.js");
const compare_web_vs_image_js_1 = require("./tools/compare-web-vs-image.js");
const image_pages_overview_js_1 = require("./tools/image-pages-overview.js");
const image_keyword_trends_js_1 = require("./tools/image-keyword-trends.js");
const image_impressions_no_clicks_js_1 = require("./tools/image-impressions-no-clicks.js");
const image_content_decay_js_1 = require("./tools/image-content-decay.js");
// v2.4 generative AI tools: AI Mode conversation exhaust leaks into the
// regular query dimension. See the tool file for the mechanism and sources.
// (The Generative AI report had no API when this was written. It has had one
// since 9 December 2026; the v2.6 tools further down use it.)
const genai_conversation_queries_js_1 = require("./tools/genai-conversation-queries.js");
// v2.5: the bridge from "which pages fail in image search" to "why". Fetches
// the user's own pages and audits the on-page image factors.
const image_page_audit_js_1 = require("./tools/image-page-audit.js");
// Search Analytics API additions of November 2026: branded classification,
// multimodal search (type=webMultimodal) and multi-value filter lists.
const branded_vs_non_branded_js_1 = require("./tools/branded-vs-non-branded.js");
const multimodal_search_overview_js_1 = require("./tools/multimodal-search-overview.js");
// v2.6: the generative AI scope (scope=generativeAi, in the API since
// 9 December 2026) and platform properties (YouTube, Instagram, TikTok, X).
const genai_overview_js_1 = require("./tools/genai-overview.js");
const genai_pages_js_1 = require("./tools/genai-pages.js");
const click_loss_breakdown_js_1 = require("./tools/click-loss-breakdown.js");
const genai_changes_js_1 = require("./tools/genai-changes.js");
const list_properties_js_1 = require("./tools/list-properties.js");
const filterListsSchema = zod_1.z
    .array(zod_1.z.object({
    dimension: zod_1.z.enum(["country", "device"]).describe("Dimension to filter. Google accepts only country and device here"),
    expressions: zod_1.z.array(zod_1.z.string()).min(1).describe("Values to match (OR). Country: ISO 3166-1 alpha-3 codes such as usa, gbr, deu. Device: DESKTOP, MOBILE, TABLET"),
}))
    .default([])
    .describe("Multi-value filters: keep rows matching ANY listed value, e.g. [{dimension:'country',expressions:['deu','aut','che']}]. A dimension cannot appear in both filters and filter_lists");
const server = new mcp_js_1.McpServer({
    name: "gsc-mcp",
    version: version_js_1.VERSION,
});
// Every tool that queries a property takes an optional `site_url`. The wrapper
// adds it to the schema and runs the handler inside withSiteUrl(), so
// getConfig() returns it for the whole call. Excluded: tools with no property
// in play: the Indexing API (URL-based), image_page_audit (fetches pages
// directly), multi_site_dashboard (takes site_urls) and list_properties
// (lists them all).
const SITE_URL_PARAM = zod_1.z
    .string()
    .optional()
    .describe("GSC property for this call, e.g. sc-domain:example.com, https://www.example.com/ or a platform property such as " +
    "sc-creator-profile:youtube.com/channel/... (list_properties shows the exact values). " +
    "Omit to use the default property (GSC_SITE_URL). Your credentials must have access to it.");
const NO_PROPERTY_TOOLS = new Set(["multi_site_dashboard", "submit_url", "submit_batch", "image_page_audit", "list_properties"]);
const registerTool = server.tool.bind(server);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
server.tool = (name, description, schema, handler) => {
    if (NO_PROPERTY_TOOLS.has(name))
        return registerTool(name, description, schema, handler);
    const wrapped = (args, extra) => (0, auth_js_1.withSiteUrl)(args?.site_url, async () => {
        try {
            return await handler(args, extra);
        }
        catch (err) {
            // An unverified platform property answers 403; say so in plain words.
            throw (0, platform_js_1.explainPropertyError)(err, (0, auth_js_1.currentSiteUrl)());
        }
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return registerTool(name, description, { ...schema, site_url: SITE_URL_PARAM }, wrapped);
};
/**
 * The provenance note for an older tool whose result carries an AI line. It
 * is the standard note, plus Google's own dated data problems when one falls
 * inside the periods the tool compared, so a logging error on Google's side
 * is not read as real movement.
 */
function noteForAiLine(hasAiLine, ranges) {
    const issues = hasAiLine ? (0, known_issues_js_1.knownIssueNotes)(ranges, ["ai_search"]) : [];
    return issues.length ? `${guardrails_js_1.DEFAULT_META_NOTE} Known issue in Google's AI data for this period: ${issues.join(" ")}` : guardrails_js_1.DEFAULT_META_NOTE;
}
// 1. Quick Wins
server.tool("quick_wins", "Find keywords you're almost ranking for that could be pushed to page one. Returns queries at positions 4-15 with high impressions, sorted by traffic opportunity. Each row also names the page that gets most of the query's impressions and the share of that page's impressions that were inside AI answers (topPageAiShareOfImpressions, a percentage). Google gives no AI figure per query, so that is context about the page and the opportunity number does not use it." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(100).describe("Minimum impressions threshold"),
    max_position: zod_1.z.number().default(15).describe("Maximum position to include"),
}, async ({ days, min_impressions, max_position }) => {
    const results = await (0, quick_wins_js_1.quickWins)(days, min_impressions, max_position);
    const note = noteForAiLine(results.some((r) => r.topPageAiShareOfImpressions !== undefined), [(0, analytics_js_1.getDateRange)(days)]);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "quick_wins", { days, min_impressions, max_position }, undefined, note);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 2. CTR Opportunities
server.tool("ctr_opportunities", "Find pages with high impressions but CTR significantly below expected for their position. These are title/meta description optimisation candidates. A title or description is not shown inside an AI answer, so each row also gives the page's share of impressions inside AI answers and the potential recomputed on the impressions outside them (potentialExtraClicksOutsideAi). The list is ranked on that number whenever Google has AI data for the period." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(500).describe("Minimum impressions threshold"),
}, async ({ days, min_impressions }) => {
    const results = await (0, ctr_opportunities_js_1.ctrOpportunities)(days, min_impressions);
    const note = noteForAiLine(results.some((r) => r.aiShareOfImpressions !== undefined), [(0, analytics_js_1.getDateRange)(days)]);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "ctr_opportunities", { days, min_impressions }, undefined, note);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 3. Traffic Drops
server.tool("traffic_drops", "Find pages that lost the most traffic recently. Compares current period vs prior period and diagnoses whether each drop is a ranking loss, CTR collapse, demand decline, or a change in how much of the page's visibility is inside AI answers. aiAnswers on each row gives the share of impressions inside AI answers in both periods and how many of the lost clicks moved with it; click_loss_breakdown has the full split. Google counts an AI answer only when it links to the page, so a CTR collapse or an impression decline with a steady AI share can still be AI answers that leave the page out." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days per period to compare"),
}, async ({ days }) => {
    const results = await (0, traffic_drops_js_1.trafficDrops)(days);
    const note = noteForAiLine(results.some((r) => r.aiAnswers !== undefined), [(0, analytics_js_1.getPriorDateRange)(days), (0, analytics_js_1.getDateRange)(days)]);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "traffic_drops", { days }, undefined, note);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 4. Content Gaps
server.tool("content_gaps", "Find topics you should create content for. Returns queries where you get impressions but rank beyond position 20, meaning there is search demand but no real content targeting it." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(50).describe("Minimum impressions threshold"),
    min_position: zod_1.z.number().default(20).describe("Minimum position (queries ranking worse than this)"),
}, async ({ days, min_impressions, min_position }) => {
    const results = await (0, content_gaps_js_1.contentGaps)(days, min_impressions, min_position);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "content_gaps", { days, min_impressions, min_position });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 5. Site Snapshot
server.tool("site_snapshot", "Get a quick overview of how the site is performing. Returns total clicks, impressions, CTR, and position with a comparison to the prior period." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days per period"),
}, async ({ days }) => {
    const results = await (0, site_snapshot_js_1.siteSnapshot)(days);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "site_snapshot", { days });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 6. Inspect URL
server.tool("inspect_url", "Check if a URL is indexed and why or why not. Returns indexing status, last crawl date, canonical info, robots/noindex issues, and mobile usability in one answer. Websites only: Google has no URL Inspection for platform properties." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    url: zod_1.z.string().describe("The full URL to inspect"),
}, async ({ url }) => {
    const results = await (0, inspect_url_js_1.inspectUrlTool)(url);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "inspect_url", { url });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 7. Cannibalization Check
server.tool("cannibalization_check", "Find keywords where multiple pages from your site compete against each other. Shows which page ranks higher, the position gap, and combined impressions being split." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(50).describe("Minimum combined impressions for a query"),
}, async ({ days, min_impressions }) => {
    const results = await (0, cannibalization_check_js_1.cannibalizationCheck)(days, min_impressions);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "cannibalization_check", { days, min_impressions });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 8. Content Decay
server.tool("content_decay", "Find pages that are slowly dying with consistent traffic decline over three consecutive 30-day periods. One bad month is noise; three consecutive bad months is a problem. Each page also shows the share of its impressions that were inside AI answers in each period, and whether that share is rising." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {}, async () => {
    const results = await (0, content_decay_js_1.contentDecay)();
    // content_decay compares three periods of 30 days, the most recent ending yesterday.
    const note = noteForAiLine(results.some((r) => r.aiShareOfImpressions !== undefined), [{ startDate: (0, analytics_js_1.daysAgo)(90), endDate: (0, analytics_js_1.daysAgo)(1) }]);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "content_decay", {}, undefined, note);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 9. Topic Cluster Performance
server.tool("topic_cluster_performance", "See how a group of pages performs as a whole. Aggregates clicks, impressions, CTR, and position for all pages matching a URL path pattern, plus top 5 pages and queries." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    path_pattern: zod_1.z.string().describe("URL path pattern to match (e.g. /blog/seo)"),
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
}, async ({ path_pattern, days }) => {
    const results = await (0, topic_cluster_performance_js_1.topicClusterPerformance)(path_pattern, days);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "topic_cluster_performance", { path_pattern, days });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 10. CTR vs Benchmark
server.tool("ctr_vs_benchmark", "Compare your actual CTR per page against industry benchmarks by position. Flags pages significantly underperforming for their ranking position." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(200).describe("Minimum impressions threshold"),
}, async ({ days, min_impressions }) => {
    const results = await (0, ctr_vs_benchmark_js_1.ctrVsBenchmark)(days, min_impressions);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "ctr_vs_benchmark", { days, min_impressions });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 11. Verify Claim
server.tool("verify_claim", "Verify a specific numeric claim against live GSC data. Use this to self-check your analysis before presenting findings. Pass the claim text, the metric to check, the expected value, and optionally a URL or query to filter by. Returns whether the claim is verified and any discrepancy found.", {
    claim: zod_1.z.string().describe("The claim to verify, e.g. 'Homepage gets 500 clicks per month'"),
    metric: zod_1.z.enum(["clicks", "impressions", "ctr", "position"]).describe("Which metric to check"),
    expected_value: zod_1.z.number().describe("The numeric value you claimed"),
    url: zod_1.z.string().optional().describe("Filter to a specific URL"),
    query: zod_1.z.string().optional().describe("Filter to a specific search query"),
    days: zod_1.z.number().default(28).describe("Number of days to check"),
}, async ({ claim, metric, expected_value, url, query, days }) => {
    const results = await (0, verify_claim_js_1.verifyClaim)(claim, metric, expected_value, url, query, days);
    return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
});
// 12. Advanced Search Analytics
server.tool("advanced_search_analytics", "Run a custom search analytics query with flexible dimensions and filters. Supports country, device, query, page, searchAppearance and brandedClassification, multi-country / multi-device filter lists, search type (web/image/video/news/discover/googleNews/webMultimodal) and scope (overall, or generativeAi for links shown inside AI Overviews and AI Mode). Google rejects some combinations: brandedClassification cannot be combined with a query filter, webMultimodal cannot be grouped or filtered by query or brandedClassification, and scope generativeAi works with web, webMultimodal and discover only, has no query, searchAppearance or brandedClassification breakdown, and returns no position. For power users who need specific data cuts." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    dimensions: zod_1.z.array(zod_1.z.string()).optional().describe("Dimensions to group by: query, page, country, device, date, hour (about the last ten days only), searchAppearance, brandedClassification (BRANDED / NON_BRANDED, data from 2026-02-21, eligible top-level properties only). Defaults to query, or to page when scope is generativeAi, which has no queries"),
    filters: zod_1.z.array(zod_1.z.object({
        dimension: zod_1.z.string().describe("Dimension to filter: query, page, country, device, searchAppearance, brandedClassification (equals BRANDED or NON_BRANDED only)"),
        operator: zod_1.z.string().describe("Operator: contains, notContains, equals, notEquals, includingRegex, excludingRegex"),
        expression: zod_1.z.string().describe("Filter value"),
    })).default([]).describe("Dimension filters to apply"),
    row_limit: zod_1.z.number().default(100).describe("Maximum rows to return (max 500)"),
    order_by: zod_1.z.string().default("clicks").describe("Sort by: clicks, impressions, ctr, position"),
    order_direction: zod_1.z.string().default("descending").describe("Sort direction: ascending, descending"),
    search_type: zod_1.z.enum(["web", "image", "video", "news", "discover", "googleNews", "webMultimodal"]).optional().describe("Filter by GSC search surface. Defaults to web. Use 'image' for Google Images, 'webMultimodal' for Google Lens, Circle to Search and image uploads."),
    filter_lists: filterListsSchema,
    scope: zod_1.z.enum(["overall", "generativeAi"]).default("overall").describe("overall (default) is everything, AI answers included. generativeAi returns only clicks and impressions from links shown inside AI Overviews and AI Mode, a subset of overall, from 2026-05-18. With generativeAi use dimensions date, page, country, device or hour."),
}, async ({ days, dimensions: asked, filters, row_limit, order_by, order_direction, search_type, filter_lists, scope }) => {
    const dimensions = asked ?? (scope === "generativeAi" ? ["page"] : ["query"]);
    const results = await (0, advanced_search_analytics_js_1.advancedSearchAnalytics)(days, dimensions, filters, row_limit, order_by, order_direction, search_type, filter_lists, scope);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "advanced_search_analytics", { days, dimensions, filters, filter_lists, row_limit, order_by, search_type, scope });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 13. Check Alerts
server.tool("check_alerts", "Check for SEO alerts: position drops, CTR collapses, click losses, and pages that disappeared from search results. Returns severity-rated alerts so you know what needs attention first." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(7).describe("Number of days per period to compare"),
    position_drop_threshold: zod_1.z.number().default(20).describe("Alert if position drops more than this many spots"),
    ctr_drop_threshold: zod_1.z.number().default(50).describe("Alert if CTR drops more than this percentage"),
    click_drop_threshold: zod_1.z.number().default(30).describe("Alert if clicks drop more than this percentage"),
}, async ({ days, position_drop_threshold, ctr_drop_threshold, click_drop_threshold }) => {
    const results = await (0, check_alerts_js_1.checkAlerts)(days, position_drop_threshold, ctr_drop_threshold, click_drop_threshold);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "check_alerts", { days, position_drop_threshold, ctr_drop_threshold, click_drop_threshold });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 14. Content Recommendations
server.tool("content_recommendations", "Get actionable content recommendations by cross-referencing quick wins, content gaps, and cannibalisation data. Returns prioritised actions: pages to update, content to create, and pages to consolidate." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    max_recommendations: zod_1.z.number().default(10).describe("Maximum number of recommendations"),
}, async ({ days, max_recommendations }) => {
    const results = await (0, content_recommendations_js_1.contentRecommendations)(days, max_recommendations);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "content_recommendations", { days, max_recommendations });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 15. Generate Report
server.tool("generate_report", "Generate a comprehensive markdown performance report. Covers site snapshot, alerts, quick wins, traffic drops, content decay, and recommendations. Saves to disk for weekly reviews or scheduled reporting." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    output_path: zod_1.z.string().optional().describe("File path to save the report (default: ./gsc-report-{date}.md)"),
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    include_sections: zod_1.z.array(zod_1.z.string()).optional().describe("Sections: snapshot, alerts, quick_wins, traffic_drops, content_decay, recommendations"),
}, async ({ output_path, days, include_sections }) => {
    const results = await (0, generate_report_js_1.generateReport)(output_path, days, include_sections);
    return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
});
// 16. Multi-Site Dashboard
server.tool("multi_site_dashboard", "Health check across multiple GSC properties in one view. Shows clicks, impressions, CTR, and position for each site with period comparison and health status, plus the clicks and impressions that came through AI answers and their share of the total. Works for websites and platform properties (YouTube, Instagram, TikTok, X accounts), which are labelled with platform and handle. Agency essential." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    site_urls: zod_1.z.array(zod_1.z.string()).optional().describe("Array of GSC property URLs. Falls back to GSC_SITE_URLS env var."),
    days: zod_1.z.number().default(28).describe("Number of days per period"),
}, async ({ site_urls, days }) => {
    const results = await (0, multi_site_dashboard_js_1.multiSiteDashboard)(site_urls, days);
    const note = noteForAiLine(results.sites.some((s) => s.aiAnswers !== undefined), [(0, analytics_js_1.getDateRange)(days)]);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "multi_site_dashboard", { site_urls, days }, undefined, note);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 17. Submit URL for Indexing
server.tool("submit_url", "Submit a URL to Google's Indexing API to request crawling and indexing. Works for notifying Google of new or updated content. Note: Google officially supports this for JobPosting/BroadcastEvent schema but processes all page types." + guardrails_js_1.GUARDRAIL_SUFFIX, {
    url: zod_1.z.string().describe("The full URL to submit for indexing"),
    action: zod_1.z.enum(["URL_UPDATED", "URL_DELETED"]).default("URL_UPDATED").describe("URL_UPDATED for new/changed content, URL_DELETED for removed pages"),
}, async ({ url, action }) => {
    const results = await (0, submit_url_js_1.submitUrl)(url, action);
    return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
});
// 18. Batch Submit URLs
server.tool("submit_batch", "Submit up to 200 URLs to Google's Indexing API in one go. Daily quota is 200 URL notifications. Use for bulk indexing requests after publishing multiple pages or a site-wide update." + guardrails_js_1.GUARDRAIL_SUFFIX, {
    urls: zod_1.z.array(zod_1.z.string()).describe("Array of URLs to submit (max 200)"),
    action: zod_1.z.enum(["URL_UPDATED", "URL_DELETED"]).default("URL_UPDATED").describe("URL_UPDATED for new/changed content, URL_DELETED for removed pages"),
}, async ({ urls, action }) => {
    const results = await (0, submit_url_js_1.submitBatch)(urls, action);
    return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
});
// 19. Submit Sitemap
server.tool("submit_sitemap", "Notify Google of a new or updated sitemap. Triggers Google to recrawl the sitemap and discover new pages." + guardrails_js_1.GUARDRAIL_SUFFIX, {
    sitemap_url: zod_1.z.string().optional().describe("Full sitemap URL (defaults to {site_url}/sitemap.xml)"),
}, async ({ sitemap_url }) => {
    const results = await (0, submit_sitemap_js_1.submitSitemap)(sitemap_url);
    return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
});
// 20. List Sitemaps
server.tool("list_sitemaps", "List all sitemaps submitted for the site, with status, errors, warnings, and indexed page counts. Websites only." + guardrails_js_1.GUARDRAIL_SUFFIX, {}, async () => {
    const results = await (0, submit_sitemap_js_1.listSitemaps)();
    const wrapped = (0, guardrails_js_1.withMeta)(results, "list_sitemaps", {});
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// ---------------------------------------------------------------------------
// v2.3 IMAGE SEO TOOLS
//
// These tools all pass type=image to the GSC Search Analytics API, which most
// third-party tools never expose. Paired with the Image SEO technical guide
// on suganthan.com (link in README). All 7 reuse the existing fetchAllRows
// plumbing; the only meaningfully new logic is the join in compare_web_vs_image.
// ---------------------------------------------------------------------------
// 21. Image Keyword Overview
server.tool("image_keyword_overview", "Top image-search keywords for the site, sorted by impressions, clicks, or position. Filtered to type=image so it returns only what surfaces in Google Images, not web search." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse (image search is lower volume, default 90)"),
    min_impressions: zod_1.z.number().default(50).describe("Minimum impressions threshold"),
    row_limit: zod_1.z.number().default(50).describe("Maximum rows to return"),
    order_by: zod_1.z.enum(["impressions", "clicks", "position"]).default("impressions").describe("Sort field"),
}, async ({ days, min_impressions, row_limit, order_by }) => {
    const results = await (0, image_keyword_overview_js_1.imageKeywordOverview)(days, min_impressions, row_limit, order_by);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_keyword_overview", { days, min_impressions, row_limit, order_by });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 22. Image Search Quick Wins
server.tool("image_search_quick_wins", "Find image-search queries ranking at positions 4-15 with high impressions, sorted by estimated traffic gain if they reach position 3. Uses an image-search CTR baseline calibrated to the lower CTRs typical of Google Images." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(500).describe("Minimum impressions threshold"),
    max_position: zod_1.z.number().default(15).describe("Maximum position to include"),
}, async ({ days, min_impressions, max_position }) => {
    const results = await (0, image_search_quick_wins_js_1.imageSearchQuickWins)(days, min_impressions, max_position);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_search_quick_wins", { days, min_impressions, max_position });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 23. Compare Web vs Image
server.tool("compare_web_vs_image", "For each query, returns side-by-side performance across web and image search. Two GSC API calls joined on query, with an impressions ratio that surfaces where image search carries disproportionate volume relative to web." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse"),
    min_combined_impressions: zod_1.z.number().default(100).describe("Minimum combined (web + image) impressions to include the query"),
    row_limit: zod_1.z.number().default(50).describe("Maximum rows to return"),
}, async ({ days, min_combined_impressions, row_limit }) => {
    const results = await (0, compare_web_vs_image_js_1.compareWebVsImage)(days, min_combined_impressions, row_limit);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "compare_web_vs_image", { days, min_combined_impressions, row_limit });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 24. Image Pages Overview
server.tool("image_pages_overview", "Pages on the site ranked by image-search performance. Tells you which pages are actually surfacing in Google Images and which are not. Pairs with image_keyword_overview to map ranking queries back to the pages carrying them." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(100).describe("Minimum impressions threshold"),
    row_limit: zod_1.z.number().default(50).describe("Maximum rows to return"),
    order_by: zod_1.z.enum(["impressions", "clicks", "position"]).default("clicks").describe("Sort field"),
}, async ({ days, min_impressions, row_limit, order_by }) => {
    const results = await (0, image_pages_overview_js_1.imagePagesOverview)(days, min_impressions, row_limit, order_by);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_pages_overview", { days, min_impressions, row_limit, order_by });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 25. Image Keyword Trends
server.tool("image_keyword_trends", "Period-over-period trend for image-search queries. Two equal-length windows joined on query, with impressions and position deltas. Negative position delta means the query improved its average rank." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Length in days of each comparison window (current + prior)"),
    min_combined_impressions: zod_1.z.number().default(100).describe("Minimum combined impressions across both windows"),
    row_limit: zod_1.z.number().default(50).describe("Maximum rows to return"),
    order_by: zod_1.z.enum(["impressions_delta", "position_delta"]).default("impressions_delta").describe("Sort field"),
}, async ({ days, min_combined_impressions, row_limit, order_by }) => {
    const results = await (0, image_keyword_trends_js_1.imageKeywordTrends)(days, min_combined_impressions, row_limit, order_by);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_keyword_trends", { days, min_combined_impressions, row_limit, order_by });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 26. Image Impressions No Clicks
server.tool("image_impressions_no_clicks", "Surfaces query and page pairs that earn meaningful image-search impressions but effectively zero clicks. The textbook 'thumbnail is not converting' pattern. Defaults tuned for image search, which runs at much higher impression volumes per page than web." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse"),
    min_impressions: zod_1.z.number().default(500).describe("Minimum impressions threshold"),
    max_clicks: zod_1.z.number().default(2).describe("Maximum clicks (filter to pages stuck in the impressions-no-clicks pattern)"),
    row_limit: zod_1.z.number().default(50).describe("Maximum rows to return"),
}, async ({ days, min_impressions, max_clicks, row_limit }) => {
    const results = await (0, image_impressions_no_clicks_js_1.imageImpressionsNoClicks)(days, min_impressions, max_clicks, row_limit);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_impressions_no_clicks", { days, min_impressions, max_clicks, row_limit });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 27. Image Content Decay
server.tool("image_content_decay", "Image-search version of content_decay. Three 30-day windows, flags pages with a consistent decline across all three. Defaults to a lower minimum click threshold than the web equivalent because image search produces lower click volumes overall." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    min_period3_clicks: zod_1.z.number().default(5).describe("Minimum image-search clicks in the oldest 30-day window required for a page to be considered"),
}, async ({ min_period3_clicks }) => {
    const results = await (0, image_content_decay_js_1.imageContentDecay)(min_period3_clicks);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_content_decay", { min_period3_clicks });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 28. Generative AI Conversation Queries
server.tool("genai_conversation_queries", "Surface AI-conversation exhaust hiding in your regular query data: bare replies to Google's AI ('yes', 'go on'), 'what about X' pivot follow-ups, conversational questions, AI-visibility tracker probes, and full agent prompts logged as queries. Google counts every AI Mode follow-up as a new query and folds AI Mode/AI Overviews into the web search type, so these fragments carry real impressions, positions and clicks. Google's generative AI data has no query dimension; this is the only query-level AI evidence available anywhere. Classifies every match into seven buckets with landing pages, plus a monthly timeline showing when reply-artefacts first appeared on your site, and sets the pages these fragments reach beside Google's AI clicks and impressions for those pages. Treat probe and harness buckets as machine traffic, not demand." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(480).describe("Days to analyse (default 480, the full 16 months GSC retains)"),
    min_impressions: zod_1.z.number().default(1).describe("Minimum impressions for a query to be listed (single-impression rows are evidence, not noise, so the default keeps them)"),
    max_rows_per_bucket: zod_1.z.number().default(50).describe("Maximum rows returned per bucket; totals always cover everything"),
    include_timeline: zod_1.z.boolean().default(true).describe("Include the monthly artefact timeline (one extra API call)"),
}, async ({ days, min_impressions, max_rows_per_bucket, include_timeline }) => {
    const results = await (0, genai_conversation_queries_js_1.genaiConversationQueries)(days, min_impressions, max_rows_per_bucket, include_timeline);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "genai_conversation_queries", { days, min_impressions, max_rows_per_bucket, include_timeline });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 29. Image Page Audit
server.tool("image_page_audit", "Fetches pages from YOUR OWN site and audits every image on them for the on-page factors that drive image-search performance: missing/empty/generic/duplicate alt text, non-descriptive filenames, missing width/height attributes, lazy loading on the LCP candidate, srcset coverage, file format and weight, intrinsic dimensions vs Google's ~250x200 indexing minimum, ImageObject and licensable schema, max-image-preview, inline background images, and the metadata inside the image files (camera EXIF and GPS that should be stripped, IPTC Creator/Copyright/Caption that should survive, XMP DigitalSourceType on AI-generated images). Feed it URLs straight from image_impressions_no_clicks or image_search_quick_wins to turn 'which pages fail' into 'why they fail'. Only fetches the URLs given; no third-party service involved. Returns a per-image findings table, page-level checks, and an ordered top_fixes list." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    urls: zod_1.z.array(zod_1.z.string()).min(1).max(5).describe("Page URLs to audit (1-5, from your own site)"),
    fetch_metadata: zod_1.z.boolean().default(true).describe("Also read EXIF/IPTC/XMP metadata from the image files"),
    max_images_per_page: zod_1.z.number().default(12).describe("Maximum images fetched and weighed per page (HTML checks still cover all images)"),
    max_images_reported: zod_1.z.number().default(20).describe("Maximum per-image rows returned per page"),
}, async ({ urls, fetch_metadata, max_images_per_page, max_images_reported }) => {
    const results = await (0, image_page_audit_js_1.imagePageAudit)(urls, fetch_metadata, max_images_per_page, max_images_reported);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "image_page_audit", { urls, fetch_metadata, max_images_per_page, max_images_reported }, "Live fetch of the audited pages (the user's own site)", "All findings come from fetching and parsing the listed pages and image files at call time. Alt text, attributes, bytes, and dimensions are read values, not estimates. Base your analysis only on this data. An empty alt (alt=\"\") is correct for decorative images; do not report it as a defect.");
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 30. Branded vs Non-Branded
server.tool("branded_vs_non_branded", "Split search performance into branded and non-branded traffic using Google's own query classification. Returns clicks, impressions, CTR, position and share for each side, change against the previous period, a daily trend, and the top queries and pages on each side. Only top-level properties with enough query volume are classified, and only from 2026-02-21; when eligible is false the data is unavailable, not zero." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(28).describe("Number of days to analyse"),
    row_limit: zod_1.z.number().default(25).describe("Maximum top queries and pages to return per side"),
    filter_lists: filterListsSchema,
    include_trend: zod_1.z.boolean().default(true).describe("Include the daily branded / non-branded trend"),
    search_type: zod_1.z.enum(["web", "image", "video", "news", "discover", "googleNews"]).optional().describe("Search surface. Defaults to web. Multimodal search has no branded classification"),
}, async ({ days, row_limit, filter_lists, include_trend, search_type }) => {
    const results = await (0, branded_vs_non_branded_js_1.brandedVsNonBranded)(days, row_limit, filter_lists, include_trend, search_type);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "branded_vs_non_branded", { days, row_limit, filter_lists, include_trend, search_type });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 31. Multimodal Search Overview
server.tool("multimodal_search_overview", "Performance in multimodal search: Google Lens, Circle to Search on Android, and image uploads in Google Search. Returns totals with change against the previous period, the size of multimodal relative to web search, top pages, countries, devices and a daily trend. Google provides no queries for this surface, so there is no keyword breakdown." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse (multimodal is low volume, default 90)"),
    row_limit: zod_1.z.number().default(25).describe("Maximum pages and countries to return"),
    filter_lists: filterListsSchema,
}, async ({ days, row_limit, filter_lists }) => {
    const results = await (0, multimodal_search_overview_js_1.multimodalSearchOverview)(days, row_limit, filter_lists);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "multimodal_search_overview", { days, row_limit, filter_lists });
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// The v2.6 tools read Google's generative AI scope and subtract it from the
// overall numbers, so their provenance note says which numbers are which.
const GENAI_META_NOTE = "Clicks and impressions come directly from the Google Search Console API. Numbers inside AI answers use Google's generative AI scope " +
    "(AI Overviews and AI Mode together). Numbers outside AI answers are the overall number minus the AI number. Shares, click rates and " +
    "breakdown lines are arithmetic on those counts, not estimates. Google counts an AI answer only when it links to the property. An AI answer " +
    "that leaves the property out is a normal appearance in these numbers when it appeared above the property's result, and no appearance at all when " +
    "the property was not shown. So never report that a change was not caused by AI answers, only how much of it moved with the share inside them. " +
    "Base your analysis only on this data. Do not invent or assume additional context.";
const GENAI_META_SOURCE = "Google Search Console API (live data, overall and generativeAi scope)";
// 32. Generative AI Overview
server.tool("genai_overview", "How much of your Google traffic comes through AI answers. Splits web search clicks and impressions into links shown inside AI Overviews and AI Mode and everything else, with the trend by week or month, devices, countries, markets where AI answers switched on or off, and one line each for Discover and multimodal search. Uses Google's generative AI scope: data from 2026-05-18, AI Overviews and AI Mode reported together, no queries and no position." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse, ending yesterday. Generative AI data starts on 2026-05-18"),
    granularity: zod_1.z.enum(["auto", "week", "month"]).default("auto").describe("Trend buckets. auto uses weeks up to 120 days and months beyond"),
    country_limit: zod_1.z.number().default(15).describe("How many countries to return, largest first"),
}, async ({ days, granularity, country_limit }) => {
    const results = await (0, genai_overview_js_1.genaiOverview)(days, granularity, country_limit);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "genai_overview", { days, granularity, country_limit }, GENAI_META_SOURCE, GENAI_META_NOTE);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 33. Generative AI Pages
server.tool("genai_pages", "Which pages win or lose when they show up in AI answers. For each page: clicks, impressions and click rate from links inside AI Overviews and AI Mode beside everything else the page earned, the share of its clicks that came through AI answers, and a verdict (earns from AI, loses when AI shows it, shown and never clicked, hardly clicked anywhere, about the same, too little data, not in AI answers) with what to do about it. For the pages with the most AI impressions it also reports how many of those impressions must sit on searches whose query Google hides." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX + guardrails_js_1.POSITION_CAVEAT, {
    days: zod_1.z.number().default(90).describe("Number of days to analyse, ending yesterday. Generative AI data starts on 2026-05-18"),
    min_impressions: zod_1.z.number().default(500).describe("Minimum total impressions for a page to be listed"),
    row_limit: zod_1.z.number().default(50).describe("Maximum pages to return"),
    sort_by: zod_1.z.enum(["ai_impressions", "ai_clicks", "ai_share_of_impressions", "ai_share_of_clicks", "clicks"]).default("ai_impressions").describe("Sort field, largest first"),
    hidden_query_check: zod_1.z.number().default(10).describe("For this many pages (those with the most AI impressions) pull the page's visible queries to work out the hidden query minimum. One extra API call per page; 0 turns it off"),
}, async ({ days, min_impressions, row_limit, sort_by, hidden_query_check }) => {
    const results = await (0, genai_pages_js_1.genaiPages)(days, min_impressions, row_limit, sort_by, hidden_query_check);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "genai_pages", { days, min_impressions, row_limit, sort_by, hidden_query_check }, GENAI_META_SOURCE, GENAI_META_NOTE);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 34. Click Loss Breakdown
server.tool("click_loss_breakdown", "My clicks fell (or rose). How much of that moved with AI answers? Compares two periods and splits the change in clicks into four lines that add up exactly: appearing in more or fewer searches, more or fewer of those appearances being inside AI answers, the click rate outside AI answers, and the click rate inside them. Gives a verdict for the property and for each page that lost the most, or for one page. Google counts an AI answer only when it links to you, so an AI answer that leaves you out is counted in the other lines (a lower click rate outside AI answers, or fewer appearances): the split shows what moved with your links inside AI answers and cannot rule AI answers out. Defaults to the last 28 days against the 28 before; pass dates to compare any two periods on or after 2026-05-18, for example one month against the month before." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    days: zod_1.z.number().default(28).describe("Length of each period when no dates are given: the last N days against the N before"),
    start_date: zod_1.z.string().optional().describe("Start of the main (later) period, YYYY-MM-DD. Give with end_date"),
    end_date: zod_1.z.string().optional().describe("End of the main (later) period, YYYY-MM-DD"),
    compare_start_date: zod_1.z.string().optional().describe("Start of the comparison (earlier) period, YYYY-MM-DD. Omit both compare dates to use the same length of time immediately before the main period"),
    compare_end_date: zod_1.z.string().optional().describe("End of the comparison (earlier) period, YYYY-MM-DD"),
    page: zod_1.z.string().optional().describe("Break down one page only. The full URL exactly as Search Console shows it"),
    top_pages: zod_1.z.number().default(10).describe("How many pages to list, biggest click loss first"),
    include_gains: zod_1.z.boolean().default(false).describe("Also list the pages that gained the most clicks"),
}, async ({ days, start_date, end_date, compare_start_date, compare_end_date, page, top_pages, include_gains }) => {
    const results = await (0, click_loss_breakdown_js_1.clickLossBreakdown)({
        days,
        startDate: start_date,
        endDate: end_date,
        compareStartDate: compare_start_date,
        compareEndDate: compare_end_date,
        page,
        topPages: top_pages,
        includeGains: include_gains,
    });
    const wrapped = (0, guardrails_js_1.withMeta)(results, "click_loss_breakdown", { days, start_date, end_date, compare_start_date, compare_end_date, page, top_pages, include_gains }, GENAI_META_SOURCE, GENAI_META_NOTE);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 35. Generative AI Changes
server.tool("genai_changes", "What changed in AI answers between this period and the one before it: pages that entered AI Overviews and AI Mode, left them, at least doubled or at least halved their impressions there, and countries where AI answers switched on or off for the property." + guardrails_js_1.GUARDRAIL_SUFFIX + guardrails_js_1.VISUAL_SUFFIX, {
    days: zod_1.z.number().default(28).describe("Length of each period: the last N days against the N before"),
    min_impressions: zod_1.z.number().default(20).describe("Minimum impressions inside AI answers for a page to count as entered, left, doubled or halved"),
    row_limit: zod_1.z.number().default(25).describe("Maximum pages per list"),
}, async ({ days, min_impressions, row_limit }) => {
    const results = await (0, genai_changes_js_1.genaiChanges)(days, min_impressions, row_limit);
    const wrapped = (0, guardrails_js_1.withMeta)(results, "genai_changes", { days, min_impressions, row_limit }, GENAI_META_SOURCE, GENAI_META_NOTE);
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
// 36. List Properties
server.tool("list_properties", "List every Search Console property these credentials can see: websites (domain and URL prefix properties) and platform properties (YouTube, Instagram, TikTok and X accounts), with the platform, handle, permission level and whether it can be queried. Use it to find the site_url to pass to any other tool." + guardrails_js_1.GUARDRAIL_SUFFIX, {}, async () => {
    const results = await (0, list_properties_js_1.listProperties)();
    const wrapped = (0, guardrails_js_1.withMeta)(results, "list_properties", {});
    return {
        content: [{ type: "text", text: JSON.stringify(wrapped, null, 2) }],
    };
});
async function main() {
    const cmd = process.argv[2];
    if (cmd === "setup") {
        const { runSetup } = await import("./setup.js");
        const code = await runSetup(process.argv.slice(3));
        process.exit(code);
    }
    if (cmd === "--version" || cmd === "-v") {
        console.log(version_js_1.VERSION);
        process.exit(0);
    }
    const transport = new stdio_js_1.StdioServerTransport();
    await server.connect(transport);
    console.error(`GSC MCP server v${version_js_1.VERSION} running on stdio`);
}
main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
