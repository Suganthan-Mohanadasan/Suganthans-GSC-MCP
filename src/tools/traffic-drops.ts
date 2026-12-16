import { fetchAllRows, fetchGenAiRows, getDateRange, getPriorDateRange } from "../analytics.js";
import { aiCountsByPage } from "../genai/attach.js";
import { breakdown, BreakdownVerdict, Counts } from "../genai/split.js";

interface TrafficDrop {
  page: string;
  currentClicks: number;
  priorClicks: number;
  clickChange: number;
  currentPosition: number;
  priorPosition: number;
  positionChange: number;
  diagnosis: string;
  // v2.6: how much of the drop moved with the share of the page's
  // appearances that were inside AI answers. Absent when Google has no AI
  // data for the two periods (it starts on 2026-05-18).
  aiAnswers?: {
    priorShareOfImpressions: number;
    currentShareOfImpressions: number;
    clicksMovedWithAiShare: number;
    verdict: BreakdownVerdict;
  };
}

export const AI_ANSWERS_DIAGNOSIS =
  "AI answers (more of this page's appearances were inside AI answers, where it is clicked less)";
// The same finding the other way round: the page is clicked more inside AI
// answers and was shown there less.
export const AI_ANSWERS_DIAGNOSIS_FEWER =
  "AI answers (fewer of this page's appearances were inside AI answers, where it is clicked more)";

export interface TrafficDropsDeps {
  fetchAllRows: typeof fetchAllRows;
  fetchGenAiRows: typeof fetchGenAiRows;
}

export async function trafficDrops(
  days: number = 28,
  deps: TrafficDropsDeps = { fetchAllRows, fetchGenAiRows }
): Promise<TrafficDrop[]> {
  const current = getDateRange(days);
  const prior = getPriorDateRange(days);

  const [currentRows, priorRows] = await Promise.all([
    deps.fetchAllRows({ startDate: current.startDate, endDate: current.endDate, dimensions: ["page"] }),
    deps.fetchAllRows({ startDate: prior.startDate, endDate: prior.endDate, dimensions: ["page"] }),
  ]);

  const priorMap = new Map<string, { clicks: number; impressions: number; position: number; ctr: number }>();
  for (const row of priorRows) {
    priorMap.set(row.keys[0], {
      clicks: row.clicks,
      impressions: row.impressions,
      position: row.position,
      ctr: row.ctr,
    });
  }
  const currentImpressions = new Map<string, number>();
  for (const row of currentRows) currentImpressions.set(row.keys[0], row.impressions);

  const drops: TrafficDrop[] = [];

  for (const row of currentRows) {
    const page = row.keys[0];
    const prior = priorMap.get(page);
    if (!prior) continue;

    const clickChange = row.clicks - prior.clicks;
    if (clickChange >= 0) continue; // only care about drops

    const positionChange = row.position - prior.position;

    let diagnosis: string;
    if (positionChange > 2) {
      diagnosis = "Ranking loss";
    } else if (row.ctr < prior.ctr * 0.7) {
      diagnosis = "CTR collapse (rankings stable, fewer clicks)";
    } else {
      diagnosis = "Impression decline (possible search demand drop)";
    }

    drops.push({
      page,
      currentClicks: row.clicks,
      priorClicks: prior.clicks,
      clickChange,
      currentPosition: Math.round(row.position * 10) / 10,
      priorPosition: Math.round(prior.position * 10) / 10,
      positionChange: Math.round(positionChange * 10) / 10,
      diagnosis,
    });
  }

  // Also flag pages that existed in prior but have zero/no data in current
  for (const [page, prior] of priorMap) {
    if (!currentRows.find((r) => r.keys[0] === page) && prior.clicks > 5) {
      drops.push({
        page,
        currentClicks: 0,
        priorClicks: prior.clicks,
        clickChange: -prior.clicks,
        currentPosition: 0,
        priorPosition: Math.round(prior.position * 10) / 10,
        positionChange: 0,
        diagnosis: "Page disappeared from search results",
      });
    }
  }

  drops.sort((a, b) => a.clickChange - b.clickChange); // most negative first
  const top = drops.slice(0, 50);

  // v2.6: split each drop into AI answers and everything else. Two extra
  // calls; when either is unavailable the rows go out as they always did.
  const [aiPrior, aiCurrent] = await Promise.all([
    aiCountsByPage(prior, deps.fetchGenAiRows),
    aiCountsByPage(current, deps.fetchGenAiRows),
  ]);
  // Nothing in either period means Google has no AI data for the property, and the rows go out as before.
  if (aiPrior && aiCurrent && aiPrior.size + aiCurrent.size > 0) {
    const zero: Counts = { clicks: 0, impressions: 0 };
    for (const drop of top) {
      const before = priorMap.get(drop.page);
      const nowImpressions = currentImpressions.get(drop.page);
      if (!before || nowImpressions === undefined) continue; // disappeared pages keep their own diagnosis
      const b = breakdown(
        { all: { clicks: before.clicks, impressions: before.impressions }, ai: aiPrior.get(drop.page) || zero },
        { all: { clicks: drop.currentClicks, impressions: nowImpressions }, ai: aiCurrent.get(drop.page) || zero }
      );
      drop.aiAnswers = {
        priorShareOfImpressions: b.inputs.prior.ai_share_of_impressions_pct,
        currentShareOfImpressions: b.inputs.current.ai_share_of_impressions_pct,
        clicksMovedWithAiShare: b.lines.more_or_fewer_inside_ai_answers,
        verdict: b.verdict,
      };
      if (b.verdict === "mostly_share_inside_ai") {
        drop.diagnosis =
          b.inputs.current.ai_share_of_impressions_pct >= b.inputs.prior.ai_share_of_impressions_pct
            ? AI_ANSWERS_DIAGNOSIS
            : AI_ANSWERS_DIAGNOSIS_FEWER;
      }
    }
  }

  return top;
}
