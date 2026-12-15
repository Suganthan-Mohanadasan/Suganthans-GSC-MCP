/**
 * The arithmetic behind the generative AI tools. No API calls in here.
 *
 * Google's AI numbers are a subset of the overall numbers for the same
 * request, so "overall minus AI" is everything outside AI answers. Every
 * function below works on those two buckets.
 */
export interface Counts {
    clicks: number;
    impressions: number;
}
export interface Split {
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
}
export declare function round(value: number, places?: number): number;
/** A share or rate as a percentage with two decimals. Zero when there is no base. */
export declare function pct(part: number, whole: number): number;
export declare function sumCounts(rows: Array<{
    clicks: number;
    impressions: number;
}>): Counts;
/**
 * Overall and AI counts as three buckets. AI can never exceed overall in
 * Google's data; if it ever does (a request built with mismatched settings)
 * the outside bucket is held at zero and never goes negative.
 */
export declare function makeSplit(all: Counts, ai: Counts): Split;
/**
 * Rounds each value to a whole number so that the rounded values still add
 * up to `total`. Values that add up to `total` leave less than one unit per
 * value to hand out. Anything beyond that means they do not add up, and the
 * surplus goes on the largest value in one step.
 */
export declare function roundToSum(values: number[], total: number): number[];
export interface PeriodCounts {
    all: Counts;
    ai: Counts;
}
/**
 * How much of a click change moved with the share of appearances inside AI
 * answers. The names say "share inside AI" on purpose. Google counts an AI
 * answer only when it links to the property, so this data can show that a
 * change moved with that share and can never show that a change had nothing
 * to do with AI answers. See UNLINKED_AI_NOTE.
 */
export type BreakdownVerdict = "mostly_share_inside_ai" | "partly_share_inside_ai" | "not_share_inside_ai" | "unclear_share_inside_ai" | "no_ai_appearances" | "counts_do_not_fit" | "lines_cancel_out" | "too_small_to_read" | "no_change";
export interface Breakdown {
    clicks_prior: number;
    clicks_current: number;
    change: number;
    /** The four lines. They add up to `change` exactly. Negative means clicks lost. */
    lines: {
        appearances: number;
        more_or_fewer_inside_ai_answers: number;
        click_rate_outside_ai_answers: number;
        click_rate_inside_ai_answers: number;
    };
    /**
     * The AI line read as a range, lowest to highest, when the line and the
     * click rate outside AI answers pull in opposite directions. See the
     * counting note in the tool output. Null when there is nothing to offset.
     */
    ai_answers_range: [number, number] | null;
    verdict: BreakdownVerdict;
    verdict_text: string;
    inputs: {
        prior: {
            impressions: number;
            ai_share_of_impressions_pct: number;
            ctr_inside_ai_pct: number;
            ctr_outside_ai_pct: number;
            ai_clicks: number;
        };
        current: {
            impressions: number;
            ai_share_of_impressions_pct: number;
            ctr_inside_ai_pct: number;
            ctr_outside_ai_pct: number;
            ai_clicks: number;
        };
    };
}
/** Below these, a change is noise and gets no verdict. */
export declare const MIN_CLICK_CHANGE = 10;
export declare const MIN_PRIOR_IMPRESSIONS = 200;
/** The AI line is given as a range only when the AI share of impressions moved by at least this much. */
export declare const RANGE_MIN_SHARE_MOVE = 0.05;
/** The AI line has to be worth at least this many clicks before a verdict names it. */
export declare const MIN_AI_LINE_CLICKS = 5;
/** A share of fewer impressions than this is noise. content_decay uses it before reading a trend in the AI share. */
export declare const MIN_RATE_BASE = 200;
/** When the net change is under this share of everything the four lines moved, the lines mostly cancel out. */
export declare const CANCEL_OUT_RATIO = 0.1;
/** What Google's AI numbers leave out. Every AI tool lists it under what it cannot see. */
export declare const UNLINKED_AI_NOTE: string;
/**
 * Splits the change in clicks between two periods into four lines that add
 * up exactly. Every appearance is treated one of three ways.
 *
 *   Appearances that only one period has. Extra appearances are valued at
 *   what an appearance earns in the later period, missing ones at what one
 *   earned in the earlier period. That is the appearances line.
 *
 *   Appearances that moved between the two sides (inside AI answers and
 *   outside them), counted at the volume both periods share. Each is valued
 *   at what it earned where it was before and what it earns where it is
 *   now. That is the "more or fewer inside AI answers" line.
 *
 *   Appearances that stayed on their side. What is left of each side's own
 *   change in clicks is what its click rate did. Those are the two click
 *   rate lines.
 *
 * With V the smaller of the two periods' impressions, s the share of
 * impressions inside AI answers and M = V x (s2 - s1) the appearances that
 * moved inside, consistent counts give
 *
 *   more inside (M > 0)    M x (AI rate now - outside rate before)
 *   fewer inside (M < 0)   M x (AI rate before - outside rate now)
 *   click rate outside     V x (share outside that stayed) x change in the outside rate
 *   click rate inside      V x (share inside that stayed) x change in the AI rate
 *
 * Two things keep every line in proportion to the clicks involved. Each rate
 * that values the movers is measured on at least as many impressions as
 * moved, so one stray click cannot swing the line. And a click rate is never
 * taken above 100%, which Google's counts can show outside AI answers on a
 * page that is almost always inside them (see COUNTING_NOTE).
 *
 * Each click rate line is its side's remainder, so the four lines add up
 * even when the counts do not fit the model.
 */
export declare function breakdown(prior: PeriodCounts, current: PeriodCounts): Breakdown;
export type PageVerdict = "earns_from_ai" | "loses_when_ai_shows_it" | "shown_never_clicked" | "hardly_clicked_anywhere" | "about_the_same" | "too_little_ai_data" | "not_in_ai_answers";
/** Fewer AI impressions than this and a page's AI click rate is noise. */
export declare const MIN_AI_IMPRESSIONS_FOR_VERDICT = 200;
/** A click rate under this on both sides means the page is hardly clicked at all, so comparing the two rates says nothing. */
export declare const HARDLY_CLICKED_RATE = 0.002;
/**
 * The gap between the two click rates has to be worth at least this many
 * clicks on the page's AI impressions. Without it one or two clicks decide
 * the verdict.
 */
export declare const MIN_CLICK_GAP_FOR_VERDICT = 3;
export declare const PAGE_VERDICT_RULES: Record<PageVerdict, string>;
export declare function pageVerdict(all: Counts, ai: Counts): PageVerdict;
/**
 * How many of a page's AI impressions must sit on searches whose query Google
 * hides. Every AI impression on a visible query is also counted in that
 * query's impressions, so AI impressions beyond the page's visible query
 * impressions cannot come from any query Search Console shows. Zero means
 * nothing can be proven either way, not that there are none.
 */
export declare function hiddenQueryMinimum(aiImpressions: number, visibleQueryImpressions: number): {
    ai_impressions: number;
    pct_of_ai_impressions: number;
};
/**
 * When AI answers count as having switched on or off for a property in a
 * country, comparing an earlier and a later stretch of time.
 */
export declare const MARKET_RULE: {
    onBefore: number;
    onAfter: number;
    offBefore: number;
    offAfter: number;
    minImpressions: number;
    minAiImpressions: number;
};
export declare const MARKET_RULE_TEXT: string;
export declare function marketDirection(before: {
    all: Counts;
    ai: Counts;
}, after: {
    all: Counts;
    ai: Counts;
}): "on" | "off" | null;
/** Section links (a URL with a #fragment) repeat their page's appearance, so page level splits leave them out. */
export declare function isSectionLink(url: string): boolean;
export declare const COUNTING_NOTE: string;
