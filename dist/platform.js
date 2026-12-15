"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLATFORM_PREFIX = void 0;
exports.isPlatformProperty = isPlatformProperty;
exports.propertyType = propertyType;
exports.platformName = platformName;
exports.pickerRank = pickerRank;
exports.explainPropertyError = explainPropertyError;
exports.assertNotPlatformProperty = assertNotPlatformProperty;
/**
 * Platform properties: the YouTube, Instagram, TikTok and X accounts that
 * Search Console lists beside websites. The API has supported them since
 * 9 December 2026 under the `sc-creator-profile:` prefix. Search Analytics
 * works on them like on any property. URL Inspection and the Sitemaps API
 * answer 400.
 */
const auth_js_1 = require("./auth.js");
exports.PLATFORM_PREFIX = "sc-creator-profile:";
function isPlatformProperty(siteUrl) {
    return !!siteUrl && siteUrl.startsWith(exports.PLATFORM_PREFIX);
}
function propertyType(siteUrl) {
    if (isPlatformProperty(siteUrl))
        return "platform";
    if (siteUrl.startsWith("sc-domain:"))
        return "domain";
    return "url_prefix";
}
const PLATFORM_NAMES = {
    youtube: "YouTube",
    instagram: "Instagram",
    tiktok: "TikTok",
    x: "X",
};
/** "YouTube" for "youtube" or "YOUTUBE"; the raw value for anything new. */
function platformName(platform) {
    if (!platform)
        return undefined;
    return PLATFORM_NAMES[platform.toLowerCase()] || platform;
}
/**
 * Where a property goes in a list to choose from: verified websites first,
 * then verified platform properties, then anything listed but not verified
 * (which returns no data). The first entry is what setup offers as default.
 */
function pickerRank(siteUrl, permissionLevel) {
    if (permissionLevel === "siteUnverifiedUser")
        return 2;
    return isPlatformProperty(siteUrl) ? 1 : 0;
}
/**
 * Google answers 403 for a platform property that is listed in Search
 * Console but not verified, with a message that reads like a wrong address.
 * This adds what is actually going on and where to look. Any other error,
 * and any error on a website property, comes back untouched.
 */
function explainPropertyError(err, siteUrl) {
    if (!isPlatformProperty(siteUrl))
        return err;
    const e = err;
    const message = typeof e?.message === "string" ? e.message : "";
    const status = Number(e?.code ?? e?.status ?? e?.response?.status);
    if (status !== 403 && !/sufficient permission/i.test(message))
        return err;
    return new Error(`Google refused access to ${siteUrl}. A platform property can be listed in Search Console before the account is verified, ` +
        "and an unverified one returns no data. Run list_properties to see which of your properties can be queried." +
        (message ? ` Google's message: ${message}` : ""));
}
/**
 * Stops a tool that cannot work on a platform property before it calls
 * Google, with a sentence that says why. `what` names the feature, for
 * example "URL Inspection".
 */
function assertNotPlatformProperty(what) {
    const { siteUrl } = (0, auth_js_1.getConfig)();
    if (isPlatformProperty(siteUrl)) {
        throw new Error(`${what} is not available for platform properties (YouTube, Instagram, TikTok, X). ` +
            `${siteUrl} supports the search performance tools only. Pass a website property in site_url to use this tool.`);
    }
}
