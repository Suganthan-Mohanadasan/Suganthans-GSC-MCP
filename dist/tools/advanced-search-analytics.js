"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.advancedSearchAnalytics = advancedSearchAnalytics;
const analytics_js_1 = require("../analytics.js");
const HOURLY_NOTE = "Google keeps hourly data for about the last ten days, so earlier days in the period have no rows. Each hour is given in Pacific time.";
const isHourly = (dimensions) => dimensions.some((d) => d.toLowerCase() === "hour");
async function advancedSearchAnalytics(days = 28, dimensions = ["query"], filters = [], rowLimit = 100, orderBy = "clicks", orderDirection = "descending", searchType, filterLists = [], scope = "overall") {
    const requested = (0, analytics_js_1.getDateRange)(days);
    const dimensionFilterGroups = (0, analytics_js_1.buildFilterGroups)(filters, filterLists);
    if (scope === "generativeAi") {
        return generativeAiQuery(requested, dimensions, filters, filterLists, dimensionFilterGroups, rowLimit, orderBy, orderDirection, searchType);
    }
    const { startDate, endDate } = requested;
    const rows = await (0, analytics_js_1.fetchAllRows)({
        startDate,
        endDate,
        dimensions,
        dimensionFilterGroups,
        type: searchType,
    });
    // Sort
    const sortKey = orderBy;
    const multiplier = orderDirection === "ascending" ? 1 : -1;
    rows.sort((a, b) => {
        const aVal = typeof a[sortKey] === "number" ? a[sortKey] : 0;
        const bVal = typeof b[sortKey] === "number" ? b[sortKey] : 0;
        return (aVal - bVal) * multiplier;
    });
    const limited = rows.slice(0, Math.min(rowLimit, 500));
    return {
        rows: limited.map((r) => ({
            keys: r.keys,
            clicks: r.clicks,
            impressions: r.impressions,
            ctr: Math.round(r.ctr * 10000) / 100,
            position: Math.round(r.position * 10) / 10,
        })),
        totalRows: rows.length,
        dimensions,
        period: { startDate, endDate },
        filtersApplied: filters,
        filterListsApplied: filterLists,
        searchType: searchType || "web",
        scope: "overall",
        ...(isHourly(dimensions) ? { note: HOURLY_NOTE } : {}),
    };
}
/**
 * The same query for links shown inside AI Overviews and AI Mode
 * (scope=generativeAi). Rows carry clicks, impressions and CTR only.
 */
async function generativeAiQuery(requested, dimensions, filters, filterLists, dimensionFilterGroups, rowLimit, orderBy, orderDirection, searchType) {
    const range = (0, analytics_js_1.clampToGenAiStart)(requested);
    const period = { startDate: range.startDate, endDate: range.endDate };
    const notes = [];
    if (range.clamped)
        notes.push(`Generative AI data starts on ${analytics_js_1.GENAI_DATA_START}, so the period was shortened to begin there.`);
    if (range.empty)
        notes.push(`Generative AI data starts on ${analytics_js_1.GENAI_DATA_START}, after this period ends.`);
    if (orderBy === "position")
        notes.push("Google returns no position for generative AI data, so rows are sorted by clicks.");
    if (isHourly(dimensions))
        notes.push(HOURLY_NOTE);
    const rows = range.empty
        ? []
        : await (0, analytics_js_1.fetchGenAiRows)({ ...period, dimensions, dimensionFilterGroups, type: searchType });
    const sortKey = (orderBy === "impressions" || orderBy === "ctr" ? orderBy : "clicks");
    const multiplier = orderDirection === "ascending" ? 1 : -1;
    rows.sort((a, b) => (a[sortKey] - b[sortKey]) * multiplier);
    notes.push("These rows are a subset of the overall rows for the same request. Run it again without scope to compare.");
    return {
        rows: rows.slice(0, Math.min(rowLimit, 500)).map((r) => ({
            keys: r.keys,
            clicks: r.clicks,
            impressions: r.impressions,
            ctr: Math.round(r.ctr * 10000) / 100,
        })),
        totalRows: rows.length,
        dimensions,
        period,
        filtersApplied: filters,
        filterListsApplied: filterLists,
        searchType: searchType || "web",
        scope: "generativeAi",
        note: notes.join(" "),
    };
}
