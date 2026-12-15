import { fetchAllRows, getDateRange, getPriorDateRange } from "../analytics.js";
import { getConfig, withSiteUrl } from "../auth.js";
import { aiCountsForProperty } from "../genai/attach.js";
import { pct } from "../genai/split.js";
import { explainPropertyError } from "../platform.js";
import { PropertyEntry, describeProperty, listSitesFromApi } from "./list-properties.js";

interface SiteHealth {
  siteUrl: string;
  // v2.6: what kind of property this is. Platform properties (YouTube,
  // Instagram, TikTok, X accounts) carry the platform and handle.
  property?: Pick<PropertyEntry, "type" | "platform" | "handle" | "label">;
  // v2.6: clicks and impressions from links inside AI answers in the current
  // period, and their share of the totals (percentages). Absent when Google
  // has no AI data for the period or the property.
  aiAnswers?: {
    clicks: number;
    impressions: number;
    shareOfClicks: number;
    shareOfImpressions: number;
  };
  current: { clicks: number; impressions: number; ctr: number; position: number };
  change: {
    clicksPercent: number;
    impressionsPercent: number;
    ctr: number;
    position: number;
  };
  health: "healthy" | "warning" | "declining";
}

interface MultiSiteDashboardResult {
  periodDays: number;
  sites: SiteHealth[];
  summary: string;
}

async function siteSnapshotForUrl(
  siteUrl: string,
  days: number
): Promise<SiteHealth> {
  const current = getDateRange(days);
  const prior = getPriorDateRange(days);

  const [currentRows, priorRows, ai] = await withSiteUrl(siteUrl, () => Promise.all([
    fetchAllRows({ startDate: current.startDate, endDate: current.endDate, dimensions: ["date"] }),
    fetchAllRows({ startDate: prior.startDate, endDate: prior.endDate, dimensions: ["date"] }),
    aiCountsForProperty(current),
  ])).catch((err) => {
    // A platform account that is listed but not verified answers 403. Say which one, and why.
    throw explainPropertyError(err, siteUrl);
  });

  const sum = (rows: typeof currentRows) => {
    let clicks = 0, impressions = 0, posWeight = 0;
    for (const r of rows) {
      clicks += r.clicks;
      impressions += r.impressions;
      // Each row's position is already impression-weighted within the row, so
      // weighting by impressions here reproduces the true period-wide average
      posWeight += r.position * r.impressions;
    }
    return {
      clicks,
      impressions,
      ctr: impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0,
      position: impressions > 0 ? Math.round((posWeight / impressions) * 10) / 10 : 0,
    };
  };

  const c = sum(currentRows);
  const p = sum(priorRows);

  const clicksPercent = p.clicks > 0
    ? Math.round(((c.clicks - p.clicks) / p.clicks) * 10000) / 100
    : 0;

  let health: "healthy" | "warning" | "declining";
  if (clicksPercent >= 0) {
    health = "healthy";
  } else if (clicksPercent > -20) {
    health = "warning";
  } else {
    health = "declining";
  }

  return {
    siteUrl,
    ...(ai
      ? {
          aiAnswers: {
            clicks: ai.clicks,
            impressions: ai.impressions,
            shareOfClicks: pct(ai.clicks, c.clicks),
            shareOfImpressions: pct(ai.impressions, c.impressions),
          },
        }
      : {}),
    current: c,
    change: {
      clicksPercent,
      impressionsPercent: p.impressions > 0
        ? Math.round(((c.impressions - p.impressions) / p.impressions) * 10000) / 100
        : 0,
      ctr: Math.round((c.ctr - p.ctr) * 100) / 100,
      position: Math.round((c.position - p.position) * 10) / 10,
    },
    health,
  };
}

export async function multiSiteDashboard(
  siteUrls?: string[],
  days: number = 28
): Promise<MultiSiteDashboardResult> {
  const config = getConfig();

  const urls = siteUrls && siteUrls.length > 0
    ? siteUrls
    : config.siteUrls.length > 0
      ? config.siteUrls
      : [config.siteUrl];

  if (urls.length === 0) {
    throw new Error(
      "No site URLs provided. Pass site_urls parameter or set GSC_SITE_URLS environment variable."
    );
  }

  // Run all site snapshots in parallel, and look the properties up once so
  // platform properties can be named. The lookup is an extra: if it fails the
  // dashboard goes out without the labels.
  const [sites, entries] = await Promise.all([
    Promise.all(urls.map((url) => siteSnapshotForUrl(url, days))),
    listSitesFromApi().catch(() => []),
  ]);
  const described = new Map<string, PropertyEntry>();
  for (const entry of entries) {
    const d = describeProperty(entry);
    if (d) described.set(d.site_url, d);
  }
  for (const site of sites) {
    const d = described.get(site.siteUrl);
    if (d) site.property = { type: d.type, platform: d.platform, handle: d.handle, label: d.label };
  }

  const healthyCount = sites.filter((s) => s.health === "healthy").length;
  const warningCount = sites.filter((s) => s.health === "warning").length;
  const decliningCount = sites.filter((s) => s.health === "declining").length;

  const summary =
    `${sites.length} sites analysed over ${days} days. ` +
    `${healthyCount} healthy, ${warningCount} warning, ${decliningCount} declining.`;

  return {
    periodDays: days,
    sites,
    summary,
  };
}
