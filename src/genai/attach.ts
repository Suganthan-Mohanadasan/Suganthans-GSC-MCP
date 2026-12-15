import { fetchGenAiRows, GENAI_DATA_START, GenAiRow, QueryParams } from "../analytics.js";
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
export const noAiLine: GenAiFetcher = () => Promise.reject(new Error("The AI line was not asked for."));

/** AI clicks and impressions per page for a period, or null when unavailable. */
export async function aiCountsByPage(
  range: { startDate: string; endDate: string },
  fetcher: GenAiFetcher = fetchGenAiRows
): Promise<Map<string, Counts> | null> {
  // A period that starts before the data does would compare a full period
  // of web data with part of a period of AI data.
  if (range.startDate < GENAI_DATA_START) return null;
  try {
    const rows = await fetcher({ ...range, dimensions: ["page"], type: "web" });
    // Keyed by the exact address, section links (#fragment) included. The
    // older tools list those as rows of their own, so each has to meet its
    // own AI numbers and not read as zero.
    const map = new Map<string, Counts>();
    for (const r of rows) {
      map.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions });
    }
    return map;
  } catch {
    return null;
  }
}

/** AI clicks and impressions for the whole property over a period, or null when unavailable. */
export async function aiCountsForProperty(
  range: { startDate: string; endDate: string },
  fetcher: GenAiFetcher = fetchGenAiRows
): Promise<Counts | null> {
  if (range.startDate < GENAI_DATA_START) return null;
  try {
    const rows = await fetcher({ ...range, dimensions: ["date"], type: "web" });
    let clicks = 0;
    let impressions = 0;
    for (const r of rows) {
      clicks += r.clicks;
      impressions += r.impressions;
    }
    // Nothing to count means Google has no AI data for this property and
    // period. It sends a row of zeros for each day in that case, not an empty list.
    if (clicks === 0 && impressions === 0) return null;
    return { clicks, impressions };
  } catch {
    return null;
  }
}
