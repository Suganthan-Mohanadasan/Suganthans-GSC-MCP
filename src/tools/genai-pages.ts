import { clampToGenAiStart, GENAI_DATA_START } from "../analytics.js";
import {
  COUNTING_NOTE,
  Counts,
  PAGE_VERDICT_RULES,
  PageVerdict,
  UNLINKED_AI_NOTE,
  hiddenQueryMinimum,
  isSectionLink,
  makeSplit,
  pageVerdict,
  round,
} from "../genai/split.js";
import { DateRange, GenAiDeps, defaultDeps, lastDays } from "../genai/deps.js";
import { knownIssueNotes } from "../genai/known-issues.js";

/**
 * genai_pages (v2.6): which pages win or lose when they show up in AI
 * answers.
 *
 * For each page it sets the clicks and impressions from links inside AI
 * Overviews and AI Mode beside everything else the page earned, and gives a
 * verdict. For the pages with the most AI impressions it also works out how
 * many of those impressions must sit on searches whose query Google hides.
 */

const WHAT_TO_DO: Record<PageVerdict, string> = {
  earns_from_ai:
    "People click through from AI answers more readily than from the page's other results. Keep the answer current, because this is a page AI answers send people to.",
  loses_when_ai_shows_it:
    "When this page shows inside an AI answer it is clicked far less than elsewhere. Part of that gap can be Google's counting: a click on the page's normal result, in a search that also showed it inside the AI answer, is filed outside AI answers. Give people a reason to click that an answer cannot hold (a tool, a download, data), and watch its AI share with click_loss_breakdown.",
  shown_never_clicked:
    "The page is linked inside AI answers and nobody clicks through, though people do click it elsewhere. Treat the AI appearances as exposure, not traffic.",
  hardly_clicked_anywhere:
    "Almost nobody clicks this page inside AI answers or outside them, so its links inside AI answers are not the difference. Check genai_conversation_queries: impressions like these are often AI trackers and agents, not people.",
  about_the_same: "The page is clicked at about the same rate inside AI answers as outside them.",
  too_little_ai_data: "Not enough impressions inside AI answers to judge.",
  not_in_ai_answers:
    "Google recorded no appearance of this page inside an AI answer. That covers links only: an AI answer shown above the page without linking to it counts as a normal appearance.",
};

const CANNOT_SEE = [
  "Queries. Google gives no query breakdown for AI answers. genai_conversation_queries finds the AI conversation fragments that do show up in ordinary query data.",
  "AI Overviews and AI Mode separately, or where in the answer the link sat.",
  "Whether a page was shown inside an AI answer and as a normal result in the same search.",
  UNLINKED_AI_NOTE,
];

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
  hidden_query_minimum: null | { ai_impressions: number; pct_of_ai_impressions: number; visible_query_impressions: number };
}

export async function genaiPages(
  days: number = 90,
  minImpressions: number = 500,
  rowLimit: number = 50,
  sortBy: PageSort = "ai_impressions",
  hiddenQueryCheck: number = 10,
  deps: GenAiDeps = defaultDeps
) {
  const clamped = clampToGenAiStart(lastDays(days, deps.now()));
  const period: DateRange = { startDate: clamped.startDate, endDate: clamped.endDate };
  if (clamped.empty) {
    return {
      summary: `Google has generative AI data from ${GENAI_DATA_START} only, and the requested period ends before that.`,
      has_data: false,
      period,
      what_this_cannot_see: CANNOT_SEE,
    };
  }

  const [webPages, aiPages] = await Promise.all([
    deps.fetchAllRows({ ...period, dimensions: ["page"], type: "web" }),
    deps.fetchGenAiRows({ ...period, dimensions: ["page"], type: "web" }),
  ]);

  let sectionLinks = 0;
  let sectionLinkImpressions = 0;
  const aiByPage = new Map<string, Counts>();
  for (const r of aiPages) {
    if (isSectionLink(r.keys[0])) continue;
    aiByPage.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions });
  }

  const rows: PageRow[] = [];
  for (const r of webPages) {
    const page = r.keys[0];
    if (isSectionLink(page)) {
      sectionLinks++;
      sectionLinkImpressions += r.impressions;
      continue;
    }
    if (r.impressions < minImpressions) continue;
    const all = { clicks: r.clicks, impressions: r.impressions };
    const inside = aiByPage.get(page) || { clicks: 0, impressions: 0 };
    const split = makeSplit(all, inside);
    const verdict = pageVerdict(all, inside);
    rows.push({
      page,
      verdict,
      clicks: all.clicks,
      impressions: all.impressions,
      ctr_pct: split.all.ctr_pct,
      position: round(r.position, 1),
      ai_clicks: inside.clicks,
      ai_impressions: inside.impressions,
      ctr_inside_ai_pct: split.inside_ai.ctr_pct,
      clicks_outside_ai: split.outside_ai.clicks,
      impressions_outside_ai: split.outside_ai.impressions,
      ctr_outside_ai_pct: split.outside_ai.ctr_pct,
      ai_share_of_clicks_pct: split.ai_share_of_clicks_pct,
      ai_share_of_impressions_pct: split.ai_share_of_impressions_pct,
      hidden_query_minimum: null,
    });
  }

  const sorters: Record<PageSort, (r: PageRow) => number> = {
    ai_impressions: (r) => r.ai_impressions,
    ai_clicks: (r) => r.ai_clicks,
    ai_share_of_impressions: (r) => r.ai_share_of_impressions_pct,
    ai_share_of_clicks: (r) => r.ai_share_of_clicks_pct,
    clicks: (r) => r.clicks,
  };
  const key = sorters[sortBy] || sorters.ai_impressions;
  rows.sort((a, b) => key(b) - key(a) || b.impressions - a.impressions);

  // For the pages with the most AI impressions, pull the page's visible
  // queries. AI impressions beyond that total cannot belong to any query
  // Search Console shows.
  const toCheck = [...rows]
    .filter((r) => r.ai_impressions > 0)
    .sort((a, b) => b.ai_impressions - a.ai_impressions)
    .slice(0, Math.max(0, Math.floor(hiddenQueryCheck)));
  await Promise.all(
    toCheck.map(async (row) => {
      try {
        const queries = await deps.fetchAllRows({
          ...period,
          dimensions: ["query"],
          dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: row.page }] }],
          type: "web",
        });
        const visible = queries.reduce((s, q) => s + q.impressions, 0);
        row.hidden_query_minimum = {
          ...hiddenQueryMinimum(row.ai_impressions, visible),
          visible_query_impressions: visible,
        };
      } catch {
        // Leave it null. The split above does not depend on this check.
      }
    })
  );

  const counts = {} as Record<PageVerdict, number>;
  for (const v of Object.keys(PAGE_VERDICT_RULES) as PageVerdict[]) counts[v] = 0;
  for (const r of rows) counts[r.verdict]++;

  const best = rows.filter((r) => r.verdict === "earns_from_ai").sort((a, b) => b.ai_clicks - a.ai_clicks)[0];
  const worst = rows.filter((r) => r.verdict === "loses_when_ai_shows_it").sort((a, b) => b.ai_impressions - a.ai_impressions)[0];
  const withAi = rows.filter((r) => r.ai_impressions > 0).length;
  const summary = rows.length === 0
    ? `No page reached ${minImpressions} impressions between ${period.startDate} and ${period.endDate}.`
    : `${withAi} of ${rows.length} pages with at least ${minImpressions} impressions were shown inside AI answers between ${period.startDate} and ${period.endDate}. ` +
      `By verdict: earns a higher click rate from AI answers ${counts.earns_from_ai}, clicked far less when AI shows it ${counts.loses_when_ai_shows_it}, shown and never clicked ${counts.shown_never_clicked}, hardly clicked anywhere ${counts.hardly_clicked_anywhere}.` +
      (best ? ` Strongest earner: ${best.page} (${best.ai_share_of_clicks_pct}% of its clicks from ${best.ai_share_of_impressions_pct}% of its impressions).` : "") +
      (worst ? ` Biggest loser: ${worst.page} (${worst.ctr_inside_ai_pct}% clicked inside AI answers, ${worst.ctr_outside_ai_pct}% outside).` : "");

  return {
    summary,
    has_data: withAi > 0,
    period,
    data_notes: [
      ...(clamped.clamped ? [`Generative AI data starts on ${GENAI_DATA_START}, so the period was shortened to begin there.`] : []),
      ...knownIssueNotes([period], ["ai_search"]),
      `${sectionLinks} section link URLs (a page address with a #fragment, ${sectionLinkImpressions} impressions) were left out. They repeat their page's own appearance and almost never appear in AI data.`,
      "Numbers are counted per page, so they do not add up to the property totals in genai_overview.",
      "Position is the page's blended average, including its placements inside AI answers, which Google does not report separately.",
      COUNTING_NOTE,
      "hidden_query_minimum: AI impressions beyond the page's total impressions on visible queries must come from searches whose query Google hides. Zero means nothing can be proven either way.",
    ],
    verdict_counts: counts,
    verdict_rules: PAGE_VERDICT_RULES,
    what_to_do: WHAT_TO_DO,
    total_pages: rows.length,
    pages: rows.slice(0, Math.max(1, rowLimit)),
    what_this_cannot_see: CANNOT_SEE,
  };
}
