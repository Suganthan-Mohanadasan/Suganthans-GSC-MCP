import { getSearchConsoleClient, getConfig } from "./auth.js";

export interface SearchAnalyticsRow {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface DimensionFilter {
  dimension: string;
  operator: string;
  expression: string;
}

// Multi-value filter (API field `filterLists`, added November 2026). A row
// matches when its value equals ANY of the expressions. Google accepts only
// `country` and `device` here, and rejects a request that filters the same
// dimension in both `filters` and `filterLists`.
export interface DimensionFilterList {
  dimension: string;
  expressions: string[];
}

export type SearchType =
  | "web"
  | "image"
  | "video"
  | "news"
  | "discover"
  | "googleNews"
  | "webMultimodal";

// First date with branded / non-branded data in the API.
export const BRANDED_DATA_START = "2026-02-21";

// Generative AI scope (API field `scope`, added 9 December 2026). With
// scope=generativeAi the API returns clicks, impressions and CTR for links
// shown inside AI Overviews and AI Mode (and the AI features in Discover).
// Those numbers are a subset of the overall numbers for the same request, so
// overall minus AI is everything outside AI answers.
export type Scope = "overall" | "generativeAi";

// First date with generative AI data. Earlier dates return no rows.
export const GENAI_DATA_START = "2026-05-18";

// Search types the AI scope accepts. Google answers 400 for the rest.
export const GENAI_SEARCH_TYPES: SearchType[] = ["web", "webMultimodal", "discover"];

// Dimensions Google refuses under the AI scope, as a grouping or a filter.
export const GENAI_BLOCKED_DIMENSIONS = ["query", "searchAppearance", "brandedClassification"];

/** A row from the AI scope. Google returns no position here, so there is none. */
export interface GenAiRow {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
}

export interface QueryParams {
  startDate: string;
  endDate: string;
  dimensions: string[];
  dimensionFilterGroups?: Array<{
    filters?: DimensionFilter[];
    filterLists?: DimensionFilterList[];
  }>;
  rowLimit?: number;
  // GSC Search Analytics `type` filter. Defaults server-side to web.
  // `webMultimodal` (Google Lens, Circle to Search, image uploads) cannot be
  // grouped or filtered by query or brandedClassification.
  type?: SearchType;
}

/**
 * Builds the single AND filter group the API supports from single-value
 * filters and multi-value filter lists. Country codes are lower-cased and
 * device names upper-cased in filter lists, which is the form the API matches.
 */
export function buildFilterGroups(
  filters: DimensionFilter[] = [],
  filterLists: DimensionFilterList[] = []
): QueryParams["dimensionFilterGroups"] {
  if (filters.length === 0 && filterLists.length === 0) return undefined;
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
              expressions: l.expressions.map((e) =>
                l.dimension === "device" ? e.toUpperCase() : e.toLowerCase()
              ),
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
export function daysAgo(n: number, now: Date = new Date()): string {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(today - n * DAY_MS).toISOString().slice(0, 10);
}

/** A period length as a whole number of days, at least one, so a fraction or a zero cannot give two periods of different lengths. */
export function wholeDays(days: number): number {
  return Number.isFinite(days) ? Math.max(1, Math.floor(days)) : 1;
}

/** The last `days` days, ending yesterday (the latest day with data). */
export function getDateRange(days: number, now: Date = new Date()): { startDate: string; endDate: string } {
  const n = wholeDays(days);
  return { startDate: daysAgo(n, now), endDate: daysAgo(1, now) };
}

/** The `days` days immediately before the window getDateRange() gives. */
export function getPriorDateRange(days: number, now: Date = new Date()): { startDate: string; endDate: string } {
  const n = wholeDays(days);
  return { startDate: daysAgo(2 * n, now), endDate: daysAgo(n + 1, now) };
}

/** True for a YYYY-MM-DD date that exists in the calendar. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Adds days to a YYYY-MM-DD date (negative to go back). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Inclusive length of a date range in days. */
export function rangeLength(range: { startDate: string; endDate: string }): number {
  const ms = Date.parse(`${range.endDate}T00:00:00Z`) - Date.parse(`${range.startDate}T00:00:00Z`);
  return Math.round(ms / 86400000) + 1;
}

/**
 * Moves the start of a range up to the first day with generative AI data.
 * `empty` is true when the whole range ends before that day.
 */
export function clampToGenAiStart(range: { startDate: string; endDate: string }): {
  startDate: string;
  endDate: string;
  clamped: boolean;
  empty: boolean;
} {
  if (range.endDate < GENAI_DATA_START) return { ...range, clamped: false, empty: true };
  if (range.startDate < GENAI_DATA_START) {
    return { startDate: GENAI_DATA_START, endDate: range.endDate, clamped: true, empty: false };
  }
  return { ...range, clamped: false, empty: false };
}

/**
 * Says in plain words why Google would refuse this request under the AI
 * scope, or returns null when it is fine. Checked before the call so the
 * caller gets a sentence instead of a 400.
 */
export function genAiRequestProblem(params: QueryParams): string | null {
  const type = params.type || "web";
  if (!GENAI_SEARCH_TYPES.includes(type)) {
    return (
      `Generative AI data exists for ${GENAI_SEARCH_TYPES.join(", ")} only, not for "${type}".`
    );
  }
  const blocked = (name: string) =>
    GENAI_BLOCKED_DIMENSIONS.find((d) => d.toLowerCase() === name.toLowerCase());
  for (const dim of params.dimensions) {
    if (blocked(dim)) {
      return (
        `Google does not break generative AI data down by ${dim}. ` +
        "It can be grouped by date, page, country or device."
      );
    }
  }
  for (const group of params.dimensionFilterGroups || []) {
    for (const f of [...(group.filters || []), ...(group.filterLists || [])]) {
      if (blocked(f.dimension)) {
        return (
          `Google does not allow a ${f.dimension} filter on generative AI data. ` +
          "It can be filtered by page, country or device."
        );
      }
    }
  }
  return null;
}

interface RawRow {
  keys: string[];
  clicks: number;
  impressions: number;
  ctr: number;
  position?: number;
}

/**
 * One paginated Search Analytics pull. Uses dataState: 'all' so data matches
 * the GSC dashboard exactly, and 'hourlyAll' when the request groups by hour,
 * which Google serves from a separate store covering about the last ten
 * days. `scope` is only sent for the AI scope, so every request the older
 * tools make is byte for byte what it was before.
 */
async function queryAllRows(params: QueryParams, scope: Scope): Promise<RawRow[]> {
  const client = await getSearchConsoleClient();
  const { siteUrl } = getConfig();
  const allRows: RawRow[] = [];
  const pageSize = params.rowLimit || 25000;
  let startRow = 0;

  while (true) {
    const requestBody: Record<string, unknown> = {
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
    const response = await client.searchanalytics.query({ siteUrl, requestBody } as never);

    const rows = (response as { data: { rows?: Array<Record<string, unknown>> } }).data.rows;
    if (!rows || rows.length === 0) break;

    for (const row of rows) {
      allRows.push({
        keys: (row.keys as string[]) || [],
        clicks: (row.clicks as number) || 0,
        impressions: (row.impressions as number) || 0,
        ctr: (row.ctr as number) || 0,
        position: typeof row.position === "number" ? row.position : undefined,
      });
    }

    if (rows.length < pageSize) break;
    startRow += pageSize;
  }

  return allRows;
}

/**
 * Fetches all rows from the Search Analytics API with automatic pagination.
 * Uses dataState: 'all' so data matches the GSC dashboard exactly.
 */
export async function fetchAllRows(params: QueryParams): Promise<SearchAnalyticsRow[]> {
  const rows = await queryAllRows(params, "overall");
  return rows.map((r) => ({ ...r, position: r.position || 0 }));
}

/**
 * Fetches all rows for links shown inside generative AI features (AI
 * Overviews and AI Mode on Search, the AI features in Discover). Same
 * pagination and data state as fetchAllRows, so the two can be subtracted.
 * Rows carry no position because Google returns none for this scope.
 */
export async function fetchGenAiRows(params: QueryParams): Promise<GenAiRow[]> {
  const problem = genAiRequestProblem(params);
  if (problem) throw new Error(problem);
  const rows = await queryAllRows(params, "generativeAi");
  return rows.map((r) => ({ keys: r.keys, clicks: r.clicks, impressions: r.impressions, ctr: r.ctr }));
}
