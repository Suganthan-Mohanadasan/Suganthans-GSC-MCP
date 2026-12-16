import { PropertyType } from "../platform.js";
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
    platformProperty?: {
        platform?: string | null;
        handle?: string | null;
    } | null;
}>>;
/** sites.list through the configured credentials. */
export declare const listSitesFromApi: SitesLister;
export declare function describeProperty(entry: Awaited<ReturnType<SitesLister>>[number]): PropertyEntry | null;
export declare function listProperties(lister?: SitesLister): Promise<{
    summary: string;
    total: number;
    properties: PropertyEntry[];
    how_to_use: string;
}>;
