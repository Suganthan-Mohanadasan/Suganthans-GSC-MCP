import { getSearchConsoleClient } from "../auth.js";
import { PropertyType, platformName, propertyType } from "../platform.js";

/**
 * list_properties (v2.6): every Search Console property the credentials can
 * see, including platform properties (YouTube, Instagram, TikTok and X
 * accounts), which the API has returned since 9 December 2026.
 */

export interface PropertyEntry {
  site_url: string;
  type: PropertyType;
  /** YouTube, Instagram, TikTok or X. Platform properties only. */
  platform?: string;
  /** The account handle, when Google has one. Platform properties only. */
  handle?: string;
  permission: string;
  /** False when the account is listed but not verified, so Google returns no data for it. */
  can_query: boolean;
  label: string;
}

export type SitesLister = () => Promise<Array<{
  siteUrl?: string | null;
  permissionLevel?: string | null;
  platformProperty?: { platform?: string | null; handle?: string | null } | null;
}>>;

/** sites.list through the configured credentials. */
export const listSitesFromApi: SitesLister = async () => {
  const client = await getSearchConsoleClient();
  const response = await client.sites.list({});
  // googleapis' typings predate platformProperty; the field is in the response.
  return (response.data.siteEntry || []) as Awaited<ReturnType<SitesLister>>;
};

export function describeProperty(entry: Awaited<ReturnType<SitesLister>>[number]): PropertyEntry | null {
  if (!entry.siteUrl) return null;
  const type = propertyType(entry.siteUrl);
  const platform = platformName(entry.platformProperty?.platform || undefined);
  const handle = entry.platformProperty?.handle || undefined;
  const permission = entry.permissionLevel || "unknown";
  const label =
    type === "platform"
      ? `${platform || "Platform"}${handle ? ` @${handle}` : ""}`
      : entry.siteUrl.replace(/^sc-domain:/, "");
  return {
    site_url: entry.siteUrl,
    type,
    ...(platform ? { platform } : {}),
    ...(handle ? { handle } : {}),
    permission,
    can_query: permission !== "siteUnverifiedUser",
    label,
  };
}

export async function listProperties(lister: SitesLister = listSitesFromApi) {
  const entries = (await lister())
    .map(describeProperty)
    .filter((e): e is PropertyEntry => e !== null);
  const order: Record<PropertyType, number> = { domain: 0, url_prefix: 1, platform: 2 };
  entries.sort((a, b) => order[a.type] - order[b.type] || a.site_url.localeCompare(b.site_url));

  const websites = entries.filter((e) => e.type !== "platform");
  const platforms = entries.filter((e) => e.type === "platform");
  const unverified = entries.filter((e) => !e.can_query);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const summary =
    `${plural(entries.length, "property", "properties")}: ${plural(websites.length, "website", "websites")} and ${plural(platforms.length, "platform property", "platform properties")}` +
    (platforms.length ? ` (${platforms.map((p) => p.label).join(", ")})` : "") +
    "." +
    (unverified.length
      ? ` ${unverified.length} listed but not verified, so Google returns no data for ${unverified.length === 1 ? "it" : "them"}: ${unverified.map((u) => u.label).join(", ")}.`
      : "");

  return {
    summary,
    total: entries.length,
    properties: entries,
    how_to_use:
      "Pass a site_url from this list to any tool that takes one. Platform properties work with the search performance tools " +
      "(queries, pages, countries, devices, AI answers). URL Inspection and sitemaps are for websites only.",
  };
}
