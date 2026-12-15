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
export interface DimensionFilterList {
    dimension: string;
    expressions: string[];
}
export type SearchType = "web" | "image" | "video" | "news" | "discover" | "googleNews" | "webMultimodal";
export declare const BRANDED_DATA_START = "2026-02-21";
export type Scope = "overall" | "generativeAi";
export declare const GENAI_DATA_START = "2026-05-18";
export declare const GENAI_SEARCH_TYPES: SearchType[];
export declare const GENAI_BLOCKED_DIMENSIONS: string[];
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
    type?: SearchType;
}
/**
 * Builds the single AND filter group the API supports from single-value
 * filters and multi-value filter lists. Country codes are lower-cased and
 * device names upper-cased in filter lists, which is the form the API matches.
 */
export declare function buildFilterGroups(filters?: DimensionFilter[], filterLists?: DimensionFilterList[]): QueryParams["dimensionFilterGroups"];
/**
 * The date `n` days before today, as YYYY-MM-DD. Every window is worked out
 * on UTC calendar dates. Stepping a local clock back day by day and then
 * printing it in UTC gave a window one day too long or too short for an hour
 * a day whenever it spanned a clock change.
 */
export declare function daysAgo(n: number, now?: Date): string;
/** A period length as a whole number of days, at least one, so a fraction or a zero cannot give two periods of different lengths. */
export declare function wholeDays(days: number): number;
/** The last `days` days, ending yesterday (the latest day with data). */
export declare function getDateRange(days: number, now?: Date): {
    startDate: string;
    endDate: string;
};
/** The `days` days immediately before the window getDateRange() gives. */
export declare function getPriorDateRange(days: number, now?: Date): {
    startDate: string;
    endDate: string;
};
/** True for a YYYY-MM-DD date that exists in the calendar. */
export declare function isIsoDate(value: string): boolean;
/** Adds days to a YYYY-MM-DD date (negative to go back). */
export declare function addDays(date: string, days: number): string;
/** Inclusive length of a date range in days. */
export declare function rangeLength(range: {
    startDate: string;
    endDate: string;
}): number;
/**
 * Moves the start of a range up to the first day with generative AI data.
 * `empty` is true when the whole range ends before that day.
 */
export declare function clampToGenAiStart(range: {
    startDate: string;
    endDate: string;
}): {
    startDate: string;
    endDate: string;
    clamped: boolean;
    empty: boolean;
};
/**
 * Says in plain words why Google would refuse this request under the AI
 * scope, or returns null when it is fine. Checked before the call so the
 * caller gets a sentence instead of a 400.
 */
export declare function genAiRequestProblem(params: QueryParams): string | null;
/**
 * Fetches all rows from the Search Analytics API with automatic pagination.
 * Uses dataState: 'all' so data matches the GSC dashboard exactly.
 */
export declare function fetchAllRows(params: QueryParams): Promise<SearchAnalyticsRow[]>;
/**
 * Fetches all rows for links shown inside generative AI features (AI
 * Overviews and AI Mode on Search, the AI features in Discover). Same
 * pagination and data state as fetchAllRows, so the two can be subtracted.
 * Rows carry no position because Google returns none for this scope.
 */
export declare function fetchGenAiRows(params: QueryParams): Promise<GenAiRow[]>;
