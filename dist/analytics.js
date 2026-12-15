"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GENAI_BLOCKED_DIMENSIONS = exports.GENAI_SEARCH_TYPES = exports.GENAI_DATA_START = exports.BRANDED_DATA_START = void 0;
exports.buildFilterGroups = buildFilterGroups;
exports.daysAgo = daysAgo;
exports.wholeDays = wholeDays;
exports.getDateRange = getDateRange;
exports.getPriorDateRange = getPriorDateRange;
exports.isIsoDate = isIsoDate;
exports.addDays = addDays;
exports.rangeLength = rangeLength;
exports.clampToGenAiStart = clampToGenAiStart;
exports.genAiRequestProblem = genAiRequestProblem;
exports.fetchAllRows = fetchAllRows;
exports.fetchGenAiRows = fetchGenAiRows;
const auth_js_1 = require("./auth.js");
// First date with branded / non-branded data in the API.
exports.BRANDED_DATA_START = "2026-02-21";
// First date with generative AI data. Earlier dates return no rows.
exports.GENAI_DATA_START = "2026-05-18";
// Search types the AI scope accepts. Google answers 400 for the rest.
exports.GENAI_SEARCH_TYPES = ["web", "webMultimodal", "discover"];
// Dimensions Google refuses under the AI scope, as a grouping or a filter.
exports.GENAI_BLOCKED_DIMENSIONS = ["query", "searchAppearance", "brandedClassification"];
/**
 * Builds the single AND filter group the API supports from single-value
 * filters and multi-value filter lists. Country codes are lower-cased and
 * device names upper-cased in filter lists, which is the form the API matches.
 */
function buildFilterGroups(filters = [], filterLists = []) {
    if (filters.length === 0 && filterLists.length === 0)
        return undefined;
    return [
        {
            ...(filters.length > 0
                ? {
                    filters: filters.map((f) => ({
                        dimension: f.dimension,
                        operator: f.operator,
                        expression: f.expression,
                    })),
                }
                : {}),
            ...(filterLists.length > 0
                ? {
                    filterLists: filterLists.map((l) => ({
                        dimension: l.dimension,
                        expressions: l.expressions.map((e) => l.dimension === "device" ? e.toUpperCase() : e.toLowerCase()),
                    })),
                }
                : {}),
        },
    ];
}
const DAY_MS = 86_400_000;
/**
 * The date `n` days before today, as YYYY-MM-DD. Every window is worked out
 * on UTC calendar dates. Stepping a local clock back day by day and then
 * printing it in UTC gave a window one day too long or too short for an hour
 * a day whenever it spanned a clock change.
 */
function daysAgo(n, now = new Date()) {
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return new Date(today - n * DAY_MS).toISOString().slice(0, 10);
}
/** A period length as a whole number of days, at least one, so a fraction or a zero cannot give two periods of different lengths. */
function wholeDays(days) {
    return Number.isFinite(days) ? Math.max(1, Math.floor(days)) : 1;
}
/** The last `days` days, ending yesterday (the latest day with data). */
function getDateRange(days, now = new Date()) {
    const n = wholeDays(days);
    return { startDate: daysAgo(n, now), endDate: daysAgo(1, now) };
}
/** The `days` days immediately before the window getDateRange() gives. */
function getPriorDateRange(days, now = new Date()) {
    const n = wholeDays(days);
    return { startDate: daysAgo(2 * n, now), endDate: daysAgo(n + 1, now) };
}
/** True for a YYYY-MM-DD date that exists in the calendar. */
function isIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
/** Adds days to a YYYY-MM-DD date (negative to go back). */
function addDays(date, days) {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
/** Inclusive length of a date range in days. */
function rangeLength(range) {
    const ms = Date.parse(`${range.endDate}T00:00:00Z`) - Date.parse(`${range.startDate}T00:00:00Z`);
    return Math.round(ms / 86400000) + 1;
}
/**
 * Moves the start of a range up to the first day with generative AI data.
 * `empty` is true when the whole range ends before that day.
 */
function clampToGenAiStart(range) {
    if (range.endDate < exports.GENAI_DATA_START)
        return { ...range, clamped: false, empty: true };
    if (range.startDate < exports.GENAI_DATA_START) {
        return { startDate: exports.GENAI_DATA_START, endDate: range.endDate, clamped: true, empty: false };
    }
    return { ...range, clamped: false, empty: false };
}
/**
 * Says in plain words why Google would refuse this request under the AI
 * scope, or returns null when it is fine. Checked before the call so the
 * caller gets a sentence instead of a 400.
 */
function genAiRequestProblem(params) {
    const type = params.type || "web";
    if (!exports.GENAI_SEARCH_TYPES.includes(type)) {
        return (`Generative AI data exists for ${exports.GENAI_SEARCH_TYPES.join(", ")} only, not for "${type}".`);
    }
    const blocked = (name) => exports.GENAI_BLOCKED_DIMENSIONS.find((d) => d.toLowerCase() === name.toLowerCase());
    for (const dim of params.dimensions) {
        if (blocked(dim)) {
            return (`Google does not break generative AI data down by ${dim}. ` +
                "It can be grouped by date, page, country or device.");
        }
    }
    for (const group of params.dimensionFilterGroups || []) {
        for (const f of [...(group.filters || []), ...(group.filterLists || [])]) {
            if (blocked(f.dimension)) {
                return (`Google does not allow a ${f.dimension} filter on generative AI data. ` +
                    "It can be filtered by page, country or device.");
            }
        }
    }
    return null;
}
/**
 * One paginated Search Analytics pull. Uses dataState: 'all' so data matches
 * the GSC dashboard exactly, and 'hourlyAll' when the request groups by hour,
 * which Google serves from a separate store covering about the last ten
 * days. `scope` is only sent for the AI scope, so every request the older
 * tools make is byte for byte what it was before.
 */
async function queryAllRows(params, scope) {
    const client = await (0, auth_js_1.getSearchConsoleClient)();
    const { siteUrl } = (0, auth_js_1.getConfig)();
    const allRows = [];
    const pageSize = params.rowLimit || 25000;
    let startRow = 0;
    while (true) {
        const requestBody = {
            startDate: params.startDate,
            endDate: params.endDate,
            dimensions: params.dimensions,
            dimensionFilterGroups: params.dimensionFilterGroups,
            rowLimit: pageSize,
            startRow,
            dataState: params.dimensions.some((d) => d.toLowerCase() === "hour") ? "hourlyAll" : "all",
            // Pass through the type filter when provided. Defaults server-side to
            // `web` when omitted, matching prior behaviour.
            ...(params.type ? { type: params.type } : {}),
            ...(scope === "generativeAi" ? { scope: "generativeAi" } : {}),
        };
        // googleapis' typings predate `scope` and `filterLists`; the client sends
        // the body as it is.
        const response = await client.searchanalytics.query({ siteUrl, requestBody });
        const rows = response.data.rows;
        if (!rows || rows.length === 0)
            break;
        for (const row of rows) {
            allRows.push({
                keys: row.keys || [],
                clicks: row.clicks || 0,
                impressions: row.impressions || 0,
                ctr: row.ctr || 0,
                position: typeof row.position === "number" ? row.position : undefined,
            });
        }
        if (rows.length < pageSize)
            break;
        startRow += pageSize;
    }
    return allRows;
}
/**
 * Fetches all rows from the Search Analytics API with automatic pagination.
 * Uses dataState: 'all' so data matches the GSC dashboard exactly.
 */
async function fetchAllRows(params) {
    const rows = await queryAllRows(params, "overall");
    return rows.map((r) => ({ ...r, position: r.position || 0 }));
}
/**
 * Fetches all rows for links shown inside generative AI features (AI
 * Overviews and AI Mode on Search, the AI features in Discover). Same
 * pagination and data state as fetchAllRows, so the two can be subtracted.
 * Rows carry no position because Google returns none for this scope.
 */
async function fetchGenAiRows(params) {
    const problem = genAiRequestProblem(params);
    if (problem)
        throw new Error(problem);
    const rows = await queryAllRows(params, "generativeAi");
    return rows.map((r) => ({ keys: r.keys, clicks: r.clicks, impressions: r.impressions, ctr: r.ctr }));
}
