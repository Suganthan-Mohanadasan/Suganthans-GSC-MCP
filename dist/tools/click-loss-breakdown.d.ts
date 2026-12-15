import { Breakdown } from "../genai/split.js";
import { DateRange, GenAiDeps } from "../genai/deps.js";
export interface ClickLossOptions {
    days?: number;
    startDate?: string;
    endDate?: string;
    compareStartDate?: string;
    compareEndDate?: string;
    page?: string;
    topPages?: number;
    includeGains?: boolean;
}
export declare function clickLossBreakdown(opts?: ClickLossOptions, deps?: GenAiDeps): Promise<{
    summary: string;
    available: boolean;
    periods: {
        prior: DateRange;
        current: DateRange;
    };
    what_this_cannot_see: string[];
} | {
    how_to_read: string[];
    what_this_cannot_see: string[];
    pages_that_gained_most?: ({
        page: string;
    } & Breakdown)[] | undefined;
    pages_with_gains?: number | undefined;
    pages_that_lost_most?: ({
        page: string;
    } & Breakdown)[] | undefined;
    pages_with_losses?: number | undefined;
    summary: string;
    available: boolean;
    periods: {
        prior: DateRange;
        current: DateRange;
    };
    data_notes: string[];
}>;
