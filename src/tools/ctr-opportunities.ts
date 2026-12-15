import { fetchAllRows, fetchGenAiRows, getDateRange } from "../analytics.js";
import { aiCountsByPage } from "../genai/attach.js";
import { pct } from "../genai/split.js";

const EXPECTED_CTR = [0.285, 0.157, 0.110, 0.080, 0.072, 0.051, 0.040, 0.032, 0.028, 0.025];

function expectedCtrAtPosition(pos: number): number {
  if (pos <= 0) return 0.285;
  if (pos <= 10) return EXPECTED_CTR[Math.floor(pos) - 1];
  return Math.max(0.005, 0.025 - (pos - 10) * 0.002);
}

interface CtrOpportunity {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  expectedCtr: number;
  ctrGap: number;
  potentialExtraClicks: number;
  // v2.6: a title or description rewrite does nothing for an impression
  // inside an AI answer, where neither is shown. These fields redo the sum
  // on the impressions outside AI answers. Absent when Google has no AI data
  // for the period (it starts on 2026-05-18).
  aiShareOfImpressions?: number;
  impressionsOutsideAi?: number;
  ctrOutsideAi?: number;
  potentialExtraClicksOutsideAi?: number;
}

export interface CtrOpportunitiesDeps {
  fetchAllRows: typeof fetchAllRows;
  fetchGenAiRows: typeof fetchGenAiRows;
}

export async function ctrOpportunities(
  days: number = 28,
  minImpressions: number = 500,
  deps: CtrOpportunitiesDeps = { fetchAllRows, fetchGenAiRows }
): Promise<CtrOpportunity[]> {
  const { startDate, endDate } = getDateRange(days);

  const [rows, aiPull] = await Promise.all([
    deps.fetchAllRows({
      startDate,
      endDate,
      dimensions: ["page"],
    }),
    aiCountsByPage({ startDate, endDate }, deps.fetchGenAiRows),
  ]);
  // No rows at all means Google has no AI data for the property, and the list goes out as before.
  const aiByPage = aiPull && aiPull.size > 0 ? aiPull : null;

  const opportunities: CtrOpportunity[] = [];

  for (const row of rows) {
    if (row.impressions < minImpressions) continue;
    if (row.position > 20) continue; // only care about pages that rank somewhat

    const expected = expectedCtrAtPosition(row.position);
    const gap = expected - row.ctr;

    if (gap <= 0.01) continue; // CTR is at or above benchmark

    const opportunity: CtrOpportunity = {
      page: row.keys[0],
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: Math.round(row.ctr * 10000) / 100,
      position: Math.round(row.position * 10) / 10,
      expectedCtr: Math.round(expected * 10000) / 100,
      ctrGap: Math.round(gap * 10000) / 100,
      potentialExtraClicks: Math.round(row.impressions * gap),
    };

    if (aiByPage) {
      const ai = aiByPage.get(row.keys[0]) || { clicks: 0, impressions: 0 };
      const outsideImpressions = Math.max(0, row.impressions - ai.impressions);
      const outsideClicks = Math.max(0, row.clicks - ai.clicks);
      const outsideCtr = outsideImpressions > 0 ? outsideClicks / outsideImpressions : 0;
      opportunity.aiShareOfImpressions = pct(ai.impressions, row.impressions);
      opportunity.impressionsOutsideAi = outsideImpressions;
      opportunity.ctrOutsideAi = Math.round(outsideCtr * 10000) / 100;
      opportunity.potentialExtraClicksOutsideAi = Math.round(outsideImpressions * Math.max(0, expected - outsideCtr));
    }

    opportunities.push(opportunity);
  }

  // With AI data the list is ranked on what a rewrite can actually reach.
  const rank = (o: CtrOpportunity) => o.potentialExtraClicksOutsideAi ?? o.potentialExtraClicks;
  opportunities.sort((a, b) => rank(b) - rank(a) || b.potentialExtraClicks - a.potentialExtraClicks);
  return opportunities.slice(0, 50);
}
