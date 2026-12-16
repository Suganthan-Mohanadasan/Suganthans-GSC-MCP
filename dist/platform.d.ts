export declare const PLATFORM_PREFIX = "sc-creator-profile:";
export declare function isPlatformProperty(siteUrl: string | undefined): boolean;
export type PropertyType = "domain" | "url_prefix" | "platform";
export declare function propertyType(siteUrl: string): PropertyType;
/** "YouTube" for "youtube" or "YOUTUBE"; the raw value for anything new. */
export declare function platformName(platform: string | undefined): string | undefined;
/**
 * Where a property goes in a list to choose from: verified websites first,
 * then verified platform properties, then anything listed but not verified
 * (which returns no data). The first entry is what setup offers as default.
 */
export declare function pickerRank(siteUrl: string, permissionLevel: string | null | undefined): number;
/**
 * Google answers 403 for a platform property that is listed in Search
 * Console but not verified, with a message that reads like a wrong address.
 * This adds what is actually going on and where to look. Any other error,
 * and any error on a website property, comes back untouched.
 */
export declare function explainPropertyError(err: unknown, siteUrl: string | undefined): unknown;
/**
 * Stops a tool that cannot work on a platform property before it calls
 * Google, with a sentence that says why. `what` names the feature, for
 * example "URL Inspection".
 */
export declare function assertNotPlatformProperty(what: string): void;
