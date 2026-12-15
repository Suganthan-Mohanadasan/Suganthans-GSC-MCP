/**
 * Dated problems in Google's own data that would otherwise read as real
 * movement. Taken from Google's "Data anomalies in Search Console" page
 * (support.google.com/webmasters/answer/6211453), which lists them as they
 * happen. This is a snapshot: the page is the source, and it will have
 * entries this list does not.
 */
export declare const KNOWN_ISSUES_CHECKED_ON = "2026-12-15";
export type IssueSurface = "ai_search" | "ai_discover" | "branded";
/**
 * The notes that apply to a set of date ranges. A dated issue applies when
 * any range overlaps it. A change that runs from a date onwards applies when
 * the ranges together reach both sides of it, since data wholly before or
 * wholly after is consistent with itself.
 */
export declare function knownIssueNotes(ranges: Array<{
    startDate: string;
    endDate: string;
}>, surfaces: IssueSurface[]): string[];
