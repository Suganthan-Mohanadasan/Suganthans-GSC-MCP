import { daysAgo, fetchAllRows } from "../analytics.js";

interface DecayingImagePage {
  page: string;
  period1Clicks: number;
  period2Clicks: number;
  period3Clicks: number;
  totalClickLoss: number;
  period1Impressions: number;
  period2Impressions: number;
  period3Impressions: number;
  period1Position: number;
  period2Position: number;
  period3Position: number;
  positionTrend: string;
}

/**
 * Image-search version of content-decay. Three 30-day windows running
 * back from yesterday. Pages with a consistent decline across all three
 * periods (clicks p3 > p2 > p1) are flagged, sorted by total click loss.
 *
 * Default minimum p3 clicks is lower than the web equivalent because image
 * search produces lower click volumes overall.
 */
export async function imageContentDecay(
  minPeriod3Clicks: number = 5
): Promise<DecayingImagePage[]> {
  // Three periods of 30 days. The most recent ends yesterday.
  const range1 = { startDate: daysAgo(30), endDate: daysAgo(1) };
  const range2 = { startDate: daysAgo(60), endDate: daysAgo(31) };
  const range3 = { startDate: daysAgo(90), endDate: daysAgo(61) };

  const [rows1, rows2, rows3] = await Promise.all([
    fetchAllRows({
      ...range1,
      dimensions: ["page"],
      type: "image",
    }),
    fetchAllRows({
      ...range2,
      dimensions: ["page"],
      type: "image",
    }),
    fetchAllRows({
      ...range3,
      dimensions: ["page"],
      type: "image",
    }),
  ]);

  interface PageStats {
    clicks: number;
    impressions: number;
    position: number;
  }

  const toMap = (rows: typeof rows1): Map<string, PageStats> => {
    const map = new Map<string, PageStats>();
    for (const r of rows) {
      map.set(r.keys[0], {
        clicks: r.clicks,
        impressions: r.impressions,
        position: r.position,
      });
    }
    return map;
  };

  const map1 = toMap(rows1);
  const map2 = toMap(rows2);
  const map3 = toMap(rows3);

  const decaying: DecayingImagePage[] = [];

  for (const [page, p3] of map3) {
    const p2 = map2.get(page);
    const p1 = map1.get(page);

    if (!p2 || !p1) continue;

    // Consistent downward trend in image-search clicks
    if (p3.clicks <= p2.clicks || p2.clicks <= p1.clicks) continue;
    if (p3.clicks < minPeriod3Clicks) continue;

    const totalClickLoss = p3.clicks - p1.clicks;

    let positionTrend: string;
    if (p1.position > p3.position + 2) {
      positionTrend = "Image-search rankings declining";
    } else if (p1.position < p3.position - 2) {
      positionTrend =
        "Rankings improved but image-search clicks still dropped (thumbnail or CTR issue)";
    } else {
      positionTrend =
        "Rankings stable (likely thumbnail performance or query demand decline)";
    }

    decaying.push({
      page,
      period1Clicks: p1.clicks,
      period2Clicks: p2.clicks,
      period3Clicks: p3.clicks,
      totalClickLoss,
      period1Impressions: p1.impressions,
      period2Impressions: p2.impressions,
      period3Impressions: p3.impressions,
      period1Position: Math.round(p1.position * 10) / 10,
      period2Position: Math.round(p2.position * 10) / 10,
      period3Position: Math.round(p3.position * 10) / 10,
      positionTrend,
    });
  }

  decaying.sort((a, b) => b.totalClickLoss - a.totalClickLoss);
  return decaying.slice(0, 50);
}
