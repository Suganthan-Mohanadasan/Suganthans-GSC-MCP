/**
 * Dated problems in Google's own data that would otherwise read as real
 * movement. Taken from Google's "Data anomalies in Search Console" page
 * (support.google.com/webmasters/answer/6211453), which lists them as they
 * happen. This is a snapshot: the page is the source, and it will have
 * entries this list does not.
 */

export const KNOWN_ISSUES_CHECKED_ON = "2026-12-15";

export type IssueSurface = "ai_search" | "ai_discover" | "branded";

interface KnownIssue {
  surface: IssueSurface;
  startDate: string;
  /** Last affected day, or null when the change applies from startDate onwards. */
  endDate: string | null;
  note: string;
}

const KNOWN_ISSUES: KnownIssue[] = [
  {
    surface: "ai_search",
    startDate: "2026-11-09",
    endDate: "2026-11-11",
    note:
      "Google logged too few impressions inside AI answers from 9 to 11 November 2026 (a logging error on its side), so the AI share of impressions reads low for those days and the click rate inside AI answers reads high.",
  },
  {
    surface: "ai_discover",
    startDate: "2026-06-24",
    endDate: "2026-06-24",
    note: "Google logged too few Discover clicks and impressions on 24 June 2026, including impressions in Discover's AI features (a logging error on its side).",
  },
  {
    surface: "ai_discover",
    startDate: "2026-08-13",
    endDate: "2026-08-13",
    note: "Google logged too few Discover clicks and impressions on 13 August 2026, including impressions in Discover's AI features (a logging error on its side).",
  },
  {
    surface: "branded",
    startDate: "2026-12-05",
    endDate: null,
    note:
      "Google changed how it classifies branded queries on 5 December 2026, and branded clicks and impressions can be lower from that day. A comparison across that date mixes the relabelling with real movement.",
  },
];

/**
 * The notes that apply to a set of date ranges. A dated issue applies when
 * any range overlaps it. A change that runs from a date onwards applies when
 * the ranges together reach both sides of it, since data wholly before or
 * wholly after is consistent with itself.
 */
export function knownIssueNotes(
  ranges: Array<{ startDate: string; endDate: string }>,
  surfaces: IssueSurface[]
): string[] {
  if (ranges.length === 0) return [];
  const earliest = ranges.map((r) => r.startDate).sort()[0];
  const latest = ranges.map((r) => r.endDate).sort().reverse()[0];
  const notes: string[] = [];
  for (const issue of KNOWN_ISSUES) {
    if (!surfaces.includes(issue.surface)) continue;
    const applies =
      issue.endDate === null
        ? earliest < issue.startDate && latest >= issue.startDate
        : ranges.some((r) => r.startDate <= issue.endDate! && r.endDate >= issue.startDate);
    if (applies) notes.push(issue.note);
  }
  return notes;
}
