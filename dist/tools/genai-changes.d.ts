import { Counts } from "../genai/split.js";
import { DateRange, GenAiDeps } from "../genai/deps.js";
interface PageChange {
    page: string;
    ai_impressions_prior: number;
    ai_impressions_current: number;
    ai_clicks_prior: number;
    ai_clicks_current: number;
}
export declare function genaiChanges(days?: number, minImpressions?: number, rowLimit?: number, deps?: GenAiDeps): Promise<{
    summary: string;
    available: boolean;
    periods: {
        prior: DateRange;
        current: DateRange;
    };
    what_this_cannot_see: string[];
    rules?: undefined;
    data_notes?: undefined;
    ai_totals?: undefined;
    counts?: undefined;
    entered?: undefined;
    left?: undefined;
    doubled?: undefined;
    halved?: undefined;
    countries_switching?: undefined;
} | {
    summary: string;
    available: boolean;
    periods: {
        prior: DateRange;
        current: DateRange;
    };
    rules: string;
    data_notes: string[];
    ai_totals: {
        prior: Counts;
        current: Counts;
    };
    counts: {
        entered: number;
        left: number;
        doubled: number;
        halved: number;
    };
    entered: PageChange[];
    left: PageChange[];
    doubled: PageChange[];
    halved: PageChange[];
    countries_switching: {
        country: string;
        direction: "on" | "off";
        ai_share_of_impressions_prior_pct: number;
        ai_share_of_impressions_current_pct: number;
        ai_clicks_current: number;
    }[];
    what_this_cannot_see: string[];
}>;
export {};
