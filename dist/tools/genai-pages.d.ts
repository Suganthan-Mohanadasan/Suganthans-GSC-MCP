import { PageVerdict } from "../genai/split.js";
import { DateRange, GenAiDeps } from "../genai/deps.js";
export type PageSort = "ai_impressions" | "ai_clicks" | "ai_share_of_impressions" | "ai_share_of_clicks" | "clicks";
interface PageRow {
    page: string;
    verdict: PageVerdict;
    clicks: number;
    impressions: number;
    ctr_pct: number;
    position: number;
    ai_clicks: number;
    ai_impressions: number;
    ctr_inside_ai_pct: number;
    clicks_outside_ai: number;
    impressions_outside_ai: number;
    ctr_outside_ai_pct: number;
    ai_share_of_clicks_pct: number;
    ai_share_of_impressions_pct: number;
    hidden_query_minimum: null | {
        ai_impressions: number;
        pct_of_ai_impressions: number;
        visible_query_impressions: number;
    };
}
export declare function genaiPages(days?: number, minImpressions?: number, rowLimit?: number, sortBy?: PageSort, hiddenQueryCheck?: number, deps?: GenAiDeps): Promise<{
    summary: string;
    has_data: boolean;
    period: DateRange;
    what_this_cannot_see: string[];
    data_notes?: undefined;
    verdict_counts?: undefined;
    verdict_rules?: undefined;
    what_to_do?: undefined;
    total_pages?: undefined;
    pages?: undefined;
} | {
    summary: string;
    has_data: boolean;
    period: DateRange;
    data_notes: string[];
    verdict_counts: Record<PageVerdict, number>;
    verdict_rules: Record<PageVerdict, string>;
    what_to_do: Record<PageVerdict, string>;
    total_pages: number;
    pages: PageRow[];
    what_this_cannot_see: string[];
}>;
export {};
