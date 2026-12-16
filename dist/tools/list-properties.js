"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listSitesFromApi = void 0;
exports.describeProperty = describeProperty;
exports.listProperties = listProperties;
const auth_js_1 = require("../auth.js");
const platform_js_1 = require("../platform.js");
/** sites.list through the configured credentials. */
const listSitesFromApi = async () => {
    const client = await (0, auth_js_1.getSearchConsoleClient)();
    const response = await client.sites.list({});
    // googleapis' typings predate platformProperty; the field is in the response.
    return (response.data.siteEntry || []);
};
exports.listSitesFromApi = listSitesFromApi;
function describeProperty(entry) {
    if (!entry.siteUrl)
        return null;
    const type = (0, platform_js_1.propertyType)(entry.siteUrl);
    const platform = (0, platform_js_1.platformName)(entry.platformProperty?.platform || undefined);
    const handle = entry.platformProperty?.handle || undefined;
    const permission = entry.permissionLevel || "unknown";
    const label = type === "platform"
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
async function listProperties(lister = exports.listSitesFromApi) {
    const entries = (await lister())
        .map(describeProperty)
        .filter((e) => e !== null);
    const order = { domain: 0, url_prefix: 1, platform: 2 };
    entries.sort((a, b) => order[a.type] - order[b.type] || a.site_url.localeCompare(b.site_url));
    const websites = entries.filter((e) => e.type !== "platform");
    const platforms = entries.filter((e) => e.type === "platform");
    const unverified = entries.filter((e) => !e.can_query);
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const summary = `${plural(entries.length, "property", "properties")}: ${plural(websites.length, "website", "websites")} and ${plural(platforms.length, "platform property", "platform properties")}` +
        (platforms.length ? ` (${platforms.map((p) => p.label).join(", ")})` : "") +
        "." +
        (unverified.length
            ? ` ${unverified.length} listed but not verified, so Google returns no data for ${unverified.length === 1 ? "it" : "them"}: ${unverified.map((u) => u.label).join(", ")}.`
            : "");
    return {
        summary,
        total: entries.length,
        properties: entries,
        how_to_use: "Pass a site_url from this list to any tool that takes one. Platform properties work with the search performance tools " +
            "(queries, pages, countries, devices, AI answers). URL Inspection and sitemaps are for websites only.",
    };
}
