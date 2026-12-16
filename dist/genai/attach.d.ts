import { GenAiRow, QueryParams } from "../analytics.js";
import { Counts } from "./split.js";
/**
 * Helpers for the older tools, which now add a line about AI answers to
 * their results. Each returns null instead of throwing: the AI line is an
 * extra, and a tool that worked before 2.6 must keep working when Google has
 * no AI data for the period or the call fails.
 *
 * Google answers a property it has no AI data for with nothing to count: no
 * rows when a request groups by page, and a row of zeros for every day when
 * it groups by date (checked against the live API on 15 December 2026). That
 * is not the same as "shown in AI answers zero times" unless another period
 * has numbers, so callers add their AI fields only when at least one of the
 * periods they pulled has some.
 */
export type GenAiFetcher = (params: QueryParams) => Promise<GenAiRow[]>;
/**
 * For callers that never read the AI line (the report and the
 * recommendations tool). It makes no request, so the tool it is handed to
 * gives its plain answer at the cost it had before 2.6.
 */
export declare const noAiLine: GenAiFetcher;
/** AI clicks and impressions per page for a period, or null when unavailable. */
export declare function aiCountsByPage(range: {
    startDate: string;
    endDate: string;
}, fetcher?: GenAiFetcher): Promise<Map<string, Counts> | null>;
/** AI clicks and impressions for the whole property over a period, or null when unavailable. */
export declare function aiCountsForProperty(range: {
    startDate: string;
    endDate: string;
}, fetcher?: GenAiFetcher): Promise<Counts | null>;
