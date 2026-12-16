import { PropertyEntry } from "./list-properties.js";
interface SiteHealth {
    siteUrl: string;
    property?: Pick<PropertyEntry, "type" | "platform" | "handle" | "label">;
    aiAnswers?: {
        clicks: number;
        impressions: number;
        shareOfClicks: number;
        shareOfImpressions: number;
    };
    current: {
        clicks: number;
        impressions: number;
        ctr: number;
        position: number;
    };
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
export declare function multiSiteDashboard(siteUrls?: string[], days?: number): Promise<MultiSiteDashboardResult>;
export {};
