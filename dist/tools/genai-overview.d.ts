import { Counts } from "../genai/split.js";
import { DateRange, GenAiDeps } from "../genai/deps.js";
export declare function genaiOverview(days?: number, granularity?: "auto" | "week" | "month", countryLimit?: number, deps?: GenAiDeps): Promise<{
    summary: string;
    has_data: boolean;
    period: DateRange;
    what_this_cannot_see: string[];
    data_notes?: undefined;
    totals?: undefined;
    trend_unit?: undefined;
    trend?: undefined;
    by_device?: undefined;
    by_country?: undefined;
    markets_switching?: undefined;
    markets_switching_rule?: undefined;
    other_surfaces?: undefined;
} | {
    summary: string;
    has_data: boolean;
    period: DateRange;
    data_notes: string[];
    totals: import("../genai/split.js").Split;
    trend_unit: string;
    trend: {
        [x: string]: string | number | boolean;
        partial: boolean;
        clicks: number;
        impressions: number;
        ai_clicks: number;
        ai_impressions: number;
        ai_share_of_clicks_pct: number;
        ai_share_of_impressions_pct: number;
        ctr_inside_ai_pct: number;
        ctr_outside_ai_pct: number;
    }[];
    by_device: {
        all: Counts & {
            ctr_pct: number;
        };
        inside_ai: Counts & {
            ctr_pct: number;
        };
        outside_ai: Counts & {
            ctr_pct: number;
        };
        ai_share_of_clicks_pct: number;
        ai_share_of_impressions_pct: number;
        device: string;
    }[];
    by_country: {
        all: Counts & {
            ctr_pct: number;
        };
        inside_ai: Counts & {
            ctr_pct: number;
        };
        outside_ai: Counts & {
            ctr_pct: number;
        };
        ai_share_of_clicks_pct: number;
        ai_share_of_impressions_pct: number;
        country: string;
    }[];
    markets_switching: {
        country: string;
        direction: "on" | "off";
        earlier_ai_share_of_impressions_pct: number;
        later_ai_share_of_impressions_pct: number;
        later_ai_impressions: number;
        later_ai_clicks: number;
    }[];
    markets_switching_rule: string;
    other_surfaces: {
        discover: {
            available: false;
            note: string;
            all?: undefined;
        } | {
            available: false;
            all: {
                ctr_pct: number;
                clicks: number;
                impressions: number;
            };
            note: string;
        } | {
            note: string | undefined;
            all: Counts & {
                ctr_pct: number;
            };
            inside_ai: Counts & {
                ctr_pct: number;
            };
            outside_ai: Counts & {
                ctr_pct: number;
            };
            ai_share_of_clicks_pct: number;
            ai_share_of_impressions_pct: number;
            available: true;
        };
        multimodal: {
            available: false;
            note: string;
            all?: undefined;
        } | {
            available: false;
            all: {
                ctr_pct: number;
                clicks: number;
                impressions: number;
            };
            note: string;
        } | {
            note: string | undefined;
            all: Counts & {
                ctr_pct: number;
            };
            inside_ai: Counts & {
                ctr_pct: number;
            };
            outside_ai: Counts & {
                ctr_pct: number;
            };
            ai_share_of_clicks_pct: number;
            ai_share_of_impressions_pct: number;
            available: true;
        };
    };
    what_this_cannot_see: string[];
}>;
