import { fetchAllRows, fetchGenAiRows } from "../analytics.js";
interface QuickWin {
    query: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
    opportunity: number;
    topPage?: string;
    topPageAiShareOfImpressions?: number;
}
export interface QuickWinsDeps {
    fetchAllRows: typeof fetchAllRows;
    fetchGenAiRows: typeof fetchGenAiRows;
}
/** Escapes a query for Search Console's RE2 regex filters. */
export declare function escapeForRegex(value: string): string;
/**
 * Regex filters matching whole queries, split so that no filter passes
 * Search Console's 4096 character limit.
 */
export declare function wholeQueryFilters(queries: string[], maxChars?: number): string[];
export declare function quickWins(days?: number, minImpressions?: number, maxPosition?: number, deps?: QuickWinsDeps): Promise<QuickWin[]>;
export {};
