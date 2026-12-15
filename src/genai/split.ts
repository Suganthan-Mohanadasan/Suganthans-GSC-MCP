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
  all: Counts & { ctr_pct: number };
  inside_ai: Counts & { ctr_pct: number };
  outside_ai: Counts & { ctr_pct: number };
  ai_share_of_clicks_pct: number;
  ai_share_of_impressions_pct: number;
}

export function round(value: number, places: number = 2): number {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

/** A share or rate as a percentage with two decimals. Zero when there is no base. */
export function pct(part: number, whole: number): number {
  return whole > 0 ? round((part / whole) * 100) : 0;
}

function rate(clicks: number, impressions: number): number {
  return impressions > 0 ? clicks / impressions : 0;
}

export function sumCounts(rows: Array<{ clicks: number; impressions: number }>): Counts {
  let clicks = 0;
  let impressions = 0;
  for (const r of rows) {
    clicks += r.clicks;
    impressions += r.impressions;
  }
  return { clicks, impressions };
}

/**
 * Overall and AI counts as three buckets. AI can never exceed overall in
 * Google's data; if it ever does (a request built with mismatched settings)
 * the outside bucket is held at zero and never goes negative.
 */
export function makeSplit(all: Counts, ai: Counts): Split {
  const outside = {
    clicks: Math.max(0, all.clicks - ai.clicks),
    impressions: Math.max(0, all.impressions - ai.impressions),
  };
  return {
    all: { ...all, ctr_pct: pct(all.clicks, all.impressions) },
    inside_ai: { ...ai, ctr_pct: pct(ai.clicks, ai.impressions) },
    outside_ai: { ...outside, ctr_pct: pct(outside.clicks, outside.impressions) },
    ai_share_of_clicks_pct: pct(ai.clicks, all.clicks),
    ai_share_of_impressions_pct: pct(ai.impressions, all.impressions),
  };
}

/**
 * Rounds each value to a whole number so that the rounded values still add
 * up to `total`. Values that add up to `total` leave less than one unit per
 * value to hand out. Anything beyond that means they do not add up, and the
 * surplus goes on the largest value in one step.
 */
export function roundToSum(values: number[], total: number): number[] {
  if (values.length === 0) return [];
  const out = values.map((v) => Math.floor(v));
  let remainder = Math.round(total) - out.reduce((s, v) => s + v, 0);
  const n = values.length;
  if (Math.abs(remainder) > n) {
    let biggest = 0;
    values.forEach((v, i) => {
      if (Math.abs(v) > Math.abs(values[biggest])) biggest = i;
    });
    out[biggest] += remainder;
    remainder = 0;
  }
  const order = values
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((x, y) => y.frac - x.frac);
  for (let k = 0; remainder > 0; k = (k + 1) % n, remainder--) out[order[k].i] += 1;
  for (let k = n - 1; remainder < 0; k = (k - 1 + n) % n, remainder++) out[order[k].i] -= 1;
  // Math.floor(-0) is -0; hand back a plain zero.
  return out.map((v) => (v === 0 ? 0 : v));
}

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
export type BreakdownVerdict =
  | "mostly_share_inside_ai"
  | "partly_share_inside_ai"
  | "not_share_inside_ai"
  | "unclear_share_inside_ai"
  | "no_ai_appearances"
  | "counts_do_not_fit"
  | "lines_cancel_out"
  | "too_small_to_read"
  | "no_change";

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
export const MIN_CLICK_CHANGE = 10;
export const MIN_PRIOR_IMPRESSIONS = 200;
/** The AI line is given as a range only when the AI share of impressions moved by at least this much. */
export const RANGE_MIN_SHARE_MOVE = 0.05;
/** The AI line has to be worth at least this many clicks before a verdict names it. */
export const MIN_AI_LINE_CLICKS = 5;
/** A share of fewer impressions than this is noise. content_decay uses it before reading a trend in the AI share. */
export const MIN_RATE_BASE = 200;
/** When the net change is under this share of everything the four lines moved, the lines mostly cancel out. */
export const CANCEL_OUT_RATIO = 0.1;

/** What Google's AI numbers leave out. Every AI tool lists it under what it cannot see. */
export const UNLINKED_AI_NOTE =
  "AI answers that did not link to you. Google counts an AI answer only when your link is inside it. Where one showed above your normal result, " +
  "that search is a normal appearance in this data and what it cost you is counted in the click rate outside AI answers. Where you were not shown at all, " +
  "as in an AI Mode answer that leaves you out, there is nothing to count and the loss shows up as fewer appearances.";

/** The same limit in short, added to a verdict about a loss that the share inside AI answers does not explain. */
const UNLINKED_AI_VERDICT_SENTENCE =
  "Google counts an AI answer only when it links to you. One that leaves you out is not on the AI line. It shows up as a lower click rate " +
  "outside AI answers when it appears above your result, and as fewer appearances when you are not shown at all, so this does not rule AI answers out.";

const LINE_LABELS: Record<keyof Breakdown["lines"], [string, string]> = {
  appearances: ["you appeared in fewer searches", "you appeared in more searches"],
  more_or_fewer_inside_ai_answers: [
    "the share of your appearances inside AI answers moved against you",
    "the share of your appearances inside AI answers moved in your favour",
  ],
  click_rate_outside_ai_answers: [
    "your click rate outside AI answers fell",
    "your click rate outside AI answers rose",
  ],
  click_rate_inside_ai_answers: [
    "your click rate inside AI answers fell",
    "your click rate inside AI answers rose",
  ],
};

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
export function breakdown(prior: PeriodCounts, current: PeriodCounts): Breakdown {
  const I1 = prior.all.impressions;
  const I2 = current.all.impressions;
  const C1 = prior.all.clicks;
  const C2 = current.all.clicks;
  // AI never exceeds overall in Google's data. If it ever does, hold it there.
  const Ia1 = Math.min(prior.ai.impressions, I1);
  const Ia2 = Math.min(current.ai.impressions, I2);
  const Ca1 = Math.min(prior.ai.clicks, C1);
  const Ca2 = Math.min(current.ai.clicks, C2);
  const In1 = I1 - Ia1;
  const In2 = I2 - Ia2;
  const Cn1 = C1 - Ca1;
  const Cn2 = C2 - Ca2;

  // Share of impressions inside AI answers. A period with no impressions borrows the other's.
  let s1 = I1 > 0 ? Ia1 / I1 : NaN;
  let s2 = I2 > 0 ? Ia2 / I2 : NaN;
  if (Number.isNaN(s1)) s1 = Number.isNaN(s2) ? 0 : s2;
  if (Number.isNaN(s2)) s2 = s1;

  // A click rate as the chance of a click, so never above 1. A side with no
  // impressions needs no rate: nothing can have moved out of it or into it.
  const chance = (clicks: number, impressions: number) => (impressions > 0 ? Math.min(1, clicks / impressions) : 0);

  // Appearances only one period has.
  const extra = I2 - I1;
  const perAppearance = (clicks1: number, clicks2: number) =>
    extra >= 0 ? (I2 > 0 ? clicks2 / I2 : 0) : clicks1 / I1;
  const appearancesInside = extra * perAppearance(Ca1, Ca2);
  const appearancesOutside = extra * perAppearance(Cn1, Cn2);

  // Appearances that moved between the two sides, at the volume both periods
  // share. Positive means they moved inside AI answers.
  const moved = Math.min(I1, I2) * (s2 - s1);
  const mixInside = moved * (moved >= 0 ? chance(Ca2, Ia2) : chance(Ca1, Ia1));
  const mixOutside = -moved * (moved >= 0 ? chance(Cn1, In1) : chance(Cn2, In2));

  const change = C2 - C1;
  const [appearances, mix, outsideRate, insideRate] = roundToSum(
    [
      appearancesInside + appearancesOutside,
      mixInside + mixOutside,
      // What is left of each side's own change in clicks is what its click rate did.
      Cn2 - Cn1 - appearancesOutside - mixOutside,
      Ca2 - Ca1 - appearancesInside - mixInside,
    ],
    change
  );

  // The counting rule (see COUNTING_NOTE) pushes the click rate outside AI
  // answers up when the AI share rises and down when it falls, against the
  // mix line. Where that is what the two lines show, and the share moved by
  // five points or more, the AI line is given as a range.
  let range: [number, number] | null = null;
  let farEnd = mix;
  if (
    Math.abs(s2 - s1) >= RANGE_MIN_SHARE_MOVE - 1e-9 &&
    mix !== 0 && outsideRate !== 0 &&
    Math.sign(outsideRate) === Math.sign(s2 - s1) &&
    Math.sign(mix) !== Math.sign(outsideRate)
  ) {
    // The far end of the range is the net of the two lines, held at zero so
    // the range never claims the opposite effect.
    const net = mix + outsideRate;
    farEnd = Math.sign(net) === Math.sign(mix) ? net : 0;
    range = [Math.min(mix, farEnd), Math.max(mix, farEnd)];
  }

  const lines = {
    appearances,
    more_or_fewer_inside_ai_answers: mix,
    click_rate_outside_ai_answers: outsideRate,
    click_rate_inside_ai_answers: insideRate,
  };
  const keys = Object.keys(lines) as Array<keyof typeof lines>;
  const label = (k: keyof typeof lines) => `${LINE_LABELS[k][lines[k] < 0 ? 0 : 1]} (${Math.abs(lines[k])} clicks)`;
  const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const gross = keys.reduce((s, k) => s + Math.abs(lines[k]), 0);
  const biggest = keys.reduce((m, k) => Math.max(m, Math.abs(lines[k])), 0);
  const shareWent =
    I2 > 0
      ? `went from ${pct(Ia1, I1)}% to ${pct(Ia2, I2)}% of appearances`
      : `was ${pct(Ia1, I1)}% of appearances, and the second period has none`;
  const shareMove = `It ${shareWent}`;
  // More clicks than impressions outside AI answers, by enough to matter here.
  const overfull = [
    { clicks: Cn1, impressions: In1, period: "first" },
    { clicks: Cn2, impressions: In2, period: "second" },
  ]
    .filter((o) => o.clicks - o.impressions >= Math.max(MIN_AI_LINE_CLICKS, CANCEL_OUT_RATIO * Math.abs(change)))
    .sort((x, y) => (y.clicks - y.impressions) - (x.clicks - x.impressions))[0];

  let verdict: BreakdownVerdict;
  let verdictText: string;
  if (change === 0 && biggest < MIN_CLICK_CHANGE) {
    verdict = "no_change";
    verdictText = "Clicks did not change between the two periods.";
  } else if (I1 < MIN_PRIOR_IMPRESSIONS) {
    verdict = "too_small_to_read";
    verdictText =
      `The first period has ${I1} impressions, which is too few to split a change of ${signed(change)} clicks against.`;
  } else if (biggest >= MIN_CLICK_CHANGE && Math.abs(change) < CANCEL_OUT_RATIO * gross) {
    // A small net change on top of large lines. A verdict taken from the
    // ratio of one line to the net would flip with the sign of a few clicks.
    const down = keys.filter((k) => lines[k] < 0).sort((x, y) => lines[x] - lines[y])[0];
    const up = keys.filter((k) => lines[k] > 0).sort((x, y) => lines[y] - lines[x])[0];
    verdict = "lines_cancel_out";
    verdictText =
      `${change === 0 ? "Clicks did not change" : `Clicks changed by only ${signed(change)}`}, the net of larger lines that pull against each other. ` +
      `The largest are that ${label(down)} and that ${label(up)}. ` +
      `The share inside AI answers ${shareWent}, which is worth ${signed(mix)} clicks.`;
  } else if (Math.abs(change) < MIN_CLICK_CHANGE) {
    verdict = "too_small_to_read";
    verdictText = `A change of ${signed(change)} clicks is too small to split with any confidence.`;
  } else if (overfull) {
    // The outside click rate is not a rate here, so nothing is called the cause.
    verdict = "counts_do_not_fit";
    verdictText =
      `Google filed more clicks outside AI answers than impressions there (${overfull.clicks} clicks on ${overfull.impressions} impressions in the ${overfull.period} period). ` +
      "Its counting rule does that on a page that is almost always inside AI answers (see how_to_read). " +
      "The four lines add up, but the split between them is rough here, so no line is called the cause. " +
      `The share inside AI answers ${shareWent}.`;
  } else {
    const others = keys
      .filter((k) => k !== "more_or_fewer_inside_ai_answers")
      .filter((k) => Math.sign(lines[k]) === Math.sign(change))
      .sort((x, y) => Math.abs(lines[y]) - Math.abs(lines[x]));
    // Only lines that pull the same way as the change can explain it, and the text says so.
    const otherText = others[0] ? label(others[0]) : "";
    // How much of the change moved with the AI mix: at least half is "mostly",
    // at least 15% is "partly". A handful of clicks on the AI line is not
    // worth either, whatever share of a small change it happens to be.
    const classOf = (clicks: number): "mostly" | "partly" | "not" => {
      const part = clicks / change;
      if (Math.abs(clicks) >= MIN_AI_LINE_CLICKS && part >= 0.5) return "mostly";
      if (Math.abs(clicks) >= MIN_AI_LINE_CLICKS && part >= 0.15) return "partly";
      return "not";
    };
    // With a range, both ends have to agree before the verdict commits.
    const near = classOf(mix);
    const far = classOf(farEnd);
    const worth = range ? `between ${signed(range[0])} and ${signed(range[1])} clicks` : `${signed(mix)} clicks`;
    if (I2 === 0) {
      verdict = "not_share_inside_ai";
      verdictText =
        `There were no appearances at all in the second period, so the whole change is that you appeared in fewer searches (${Math.abs(appearances)} clicks).`;
    } else if (Ia1 === 0 && Ia2 === 0) {
      verdict = "no_ai_appearances";
      verdictText =
        "Google recorded no appearances inside AI answers in either period, so the AI line is zero." +
        (otherText ? ` The largest line pulling the same way is that ${otherText}.` : "");
    } else if (near !== far) {
      verdict = "unclear_share_inside_ai";
      verdictText =
        `How much of this is the share inside AI answers cannot be pinned down. ${shareMove}, which is worth ${worth} of the ${signed(change)} total, ` +
        "depending on how Google's counting of a page shown both ways is read (see how_to_read)." +
        (otherText ? ` The largest other line pulling the same way is that ${otherText}.` : "");
    } else if (near === "mostly") {
      verdict = "mostly_share_inside_ai";
      verdictText =
        `Mostly the share inside AI answers. ${shareMove}, which is worth ${worth} against a total change of ${signed(change)}.`;
    } else if (near === "partly") {
      verdict = "partly_share_inside_ai";
      verdictText =
        `Partly the share inside AI answers. ${shareMove}, which is worth ${worth} of the ${signed(change)} total.` +
        (otherText ? ` The largest other line pulling the same way is that ${otherText}.` : "");
    } else {
      verdict = "not_share_inside_ai";
      // "Little" when the AI line pulls the same way as the change, "None" when it is zero or pulls against it.
      const lead = mix !== 0 && Math.sign(mix) === Math.sign(change) ? "Little of this is" : "None of this is";
      verdictText =
        `${lead} the share inside AI answers. ${shareMove}, which is worth ${worth} of the ${signed(change)} total.` +
        (otherText ? ` The largest line pulling the same way is that ${otherText}.` : "");
    }
    // An AI answer that leaves the page out hides in two other lines: the
    // click rate outside AI answers (it appeared above the page's result) and
    // appearances (the page was not shown at all). When a loss is on either,
    // the verdict says AI answers are not ruled out.
    if (verdict !== "mostly_share_inside_ai" && change < 0 && (outsideRate < 0 || appearances < 0)) {
      verdictText += " " + UNLINKED_AI_VERDICT_SENTENCE;
    }
  }

  return {
    clicks_prior: C1,
    clicks_current: C2,
    change,
    lines,
    ai_answers_range: range,
    verdict,
    verdict_text: verdictText,
    inputs: {
      prior: {
        impressions: I1,
        ai_share_of_impressions_pct: pct(Ia1, I1),
        ctr_inside_ai_pct: pct(Ca1, Ia1),
        ctr_outside_ai_pct: pct(Cn1, In1),
        ai_clicks: Ca1,
      },
      current: {
        impressions: I2,
        ai_share_of_impressions_pct: pct(Ia2, I2),
        ctr_inside_ai_pct: pct(Ca2, Ia2),
        ctr_outside_ai_pct: pct(Cn2, In2),
        ai_clicks: Ca2,
      },
    },
  };
}

export type PageVerdict =
  | "earns_from_ai"
  | "loses_when_ai_shows_it"
  | "shown_never_clicked"
  | "hardly_clicked_anywhere"
  | "about_the_same"
  | "too_little_ai_data"
  | "not_in_ai_answers";

/** Fewer AI impressions than this and a page's AI click rate is noise. */
export const MIN_AI_IMPRESSIONS_FOR_VERDICT = 200;
/** A click rate under this on both sides means the page is hardly clicked at all, so comparing the two rates says nothing. */
export const HARDLY_CLICKED_RATE = 0.002;
/**
 * The gap between the two click rates has to be worth at least this many
 * clicks on the page's AI impressions. Without it one or two clicks decide
 * the verdict.
 */
export const MIN_CLICK_GAP_FOR_VERDICT = 3;

export const PAGE_VERDICT_RULES: Record<PageVerdict, string> = {
  earns_from_ai:
    `At least ${MIN_AI_IMPRESSIONS_FOR_VERDICT} impressions inside AI answers and the same outside, the click rate inside AI answers is at least 1.5 times the rate outside, and that gap is worth at least ${MIN_CLICK_GAP_FOR_VERDICT} clicks.`,
  loses_when_ai_shows_it:
    `At least ${MIN_AI_IMPRESSIONS_FOR_VERDICT} impressions inside AI answers and the same outside, the click rate inside AI answers is at most half the rate outside, and that gap is worth at least ${MIN_CLICK_GAP_FOR_VERDICT} clicks.`,
  shown_never_clicked:
    `At least ${MIN_AI_IMPRESSIONS_FOR_VERDICT} impressions inside AI answers and the same outside, not one click from inside AI answers, and a click rate elsewhere that would have earned at least ${MIN_CLICK_GAP_FOR_VERDICT} there.`,
  hardly_clicked_anywhere:
    `Enough impressions on both sides, and a click rate under ${HARDLY_CLICKED_RATE * 100}% inside AI answers and outside them.`,
  about_the_same: "Enough data on both sides, and the two click rates are within the bands above.",
  too_little_ai_data:
    `Fewer than ${MIN_AI_IMPRESSIONS_FOR_VERDICT} impressions inside AI answers, too few outside to compare, a gap between the two click rates worth fewer than ${MIN_CLICK_GAP_FOR_VERDICT} clicks, or more clicks than impressions outside AI answers (Google's counting rule on a page that is almost always inside them).`,
  not_in_ai_answers: "No impressions inside AI answers in the period.",
};

export function pageVerdict(all: Counts, ai: Counts): PageVerdict {
  if (ai.impressions <= 0) return "not_in_ai_answers";
  if (ai.impressions < MIN_AI_IMPRESSIONS_FOR_VERDICT) return "too_little_ai_data";
  const outsideImpressions = all.impressions - ai.impressions;
  if (outsideImpressions < MIN_AI_IMPRESSIONS_FOR_VERDICT) return "too_little_ai_data";
  const outsideClicks = Math.max(0, all.clicks - ai.clicks);
  // More clicks than impressions outside AI answers is the counting rule at
  // work on a page that is almost always inside them (see COUNTING_NOTE).
  // There is no outside click rate to compare with.
  if (outsideClicks > outsideImpressions) return "too_little_ai_data";
  const inside = rate(ai.clicks, ai.impressions);
  const outside = rate(outsideClicks, outsideImpressions);
  if (inside < HARDLY_CLICKED_RATE && outside < HARDLY_CLICKED_RATE) return "hardly_clicked_anywhere";
  // What the page's AI impressions would have earned at its click rate elsewhere.
  const expected = outside * ai.impressions;
  // The tolerances keep a value that sits exactly on a threshold on the right side of it.
  const clearGap = Math.abs(ai.clicks - expected) >= MIN_CLICK_GAP_FOR_VERDICT - 1e-9;
  const higher = inside >= 1.5 * outside - 1e-12;
  const lower = inside <= 0.5 * outside + 1e-12;
  if (!higher && !lower) return "about_the_same";
  if (!clearGap) return "too_little_ai_data";
  if (higher) return "earns_from_ai";
  return ai.clicks === 0 ? "shown_never_clicked" : "loses_when_ai_shows_it";
}

/**
 * How many of a page's AI impressions must sit on searches whose query Google
 * hides. Every AI impression on a visible query is also counted in that
 * query's impressions, so AI impressions beyond the page's visible query
 * impressions cannot come from any query Search Console shows. Zero means
 * nothing can be proven either way, not that there are none.
 */
export function hiddenQueryMinimum(aiImpressions: number, visibleQueryImpressions: number): {
  ai_impressions: number;
  pct_of_ai_impressions: number;
} {
  const hidden = Math.max(0, aiImpressions - visibleQueryImpressions);
  return { ai_impressions: hidden, pct_of_ai_impressions: pct(hidden, aiImpressions) };
}

/**
 * When AI answers count as having switched on or off for a property in a
 * country, comparing an earlier and a later stretch of time.
 */
export const MARKET_RULE = {
  onBefore: 0.02,
  onAfter: 0.05,
  offBefore: 0.05,
  offAfter: 0.01,
  minImpressions: 300,
  minAiImpressions: 100,
};

export const MARKET_RULE_TEXT =
  `On: AI share of impressions under ${MARKET_RULE.onBefore * 100}% in the earlier stretch and ${MARKET_RULE.onAfter * 100}% or more in the later one, with at least ${MARKET_RULE.minAiImpressions} AI impressions in the later one. ` +
  `Off: ${MARKET_RULE.offBefore * 100}% or more, then under ${MARKET_RULE.offAfter * 100}%, with at least ${MARKET_RULE.minAiImpressions} AI impressions in the earlier one. ` +
  `A country needs ${MARKET_RULE.minImpressions} impressions in each stretch.`;

export function marketDirection(
  before: { all: Counts; ai: Counts },
  after: { all: Counts; ai: Counts }
): "on" | "off" | null {
  if (before.all.impressions < MARKET_RULE.minImpressions || after.all.impressions < MARKET_RULE.minImpressions) return null;
  const s1 = before.ai.impressions / before.all.impressions;
  const s2 = after.ai.impressions / after.all.impressions;
  if (s1 < MARKET_RULE.onBefore && s2 >= MARKET_RULE.onAfter && after.ai.impressions >= MARKET_RULE.minAiImpressions) return "on";
  if (s1 >= MARKET_RULE.offBefore && s2 < MARKET_RULE.offAfter && before.ai.impressions >= MARKET_RULE.minAiImpressions) return "off";
  return null;
}

/** Section links (a URL with a #fragment) repeat their page's appearance, so page level splits leave them out. */
export function isSectionLink(url: string): boolean {
  return url.includes("#");
}

export const COUNTING_NOTE =
  "When a page shows inside an AI answer and as a normal result in the same search, Google counts one impression and files it under AI, " +
  "while a click on the normal result is filed outside AI. So the click rate outside AI answers reads a little high when the AI share is rising.";
