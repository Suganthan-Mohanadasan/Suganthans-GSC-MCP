import { GenAiRow, QueryParams, SearchAnalyticsRow } from "../analytics.js";
/**
 * What the generative AI tools need from the outside world. Tests pass
 * their own, so every tool can run against made up rows and a fixed date.
 */
export interface GenAiDeps {
    fetchAllRows: (params: QueryParams) => Promise<SearchAnalyticsRow[]>;
    fetchGenAiRows: (params: QueryParams) => Promise<GenAiRow[]>;
    now: () => Date;
}
export declare const defaultDeps: GenAiDeps;
export interface DateRange {
    startDate: string;
    endDate: string;
}
/** The last `days` days ending yesterday, the same window getDateRange() gives. */
export declare function lastDays(days: number, now: Date): DateRange;
/** The range of the same length that ends the day before `range` starts. */
export declare function periodBefore(range: DateRange): DateRange;
/** Monday of the week a date falls in. */
export declare function weekStart(date: string): string;
export declare function monthKey(date: string): string;
/** Last day of the month a date falls in. */
export declare function monthEnd(date: string): string;
