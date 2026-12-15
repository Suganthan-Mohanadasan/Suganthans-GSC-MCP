import {
  fetchAllRows,
  fetchGenAiRows,
  addDays,
  daysAgo,
  rangeLength,
  wholeDays,
  GenAiRow,
  QueryParams,
  SearchAnalyticsRow,
} from "../analytics.js";

/**
 * What the generative AI tools need from the outside world. Tests pass
 * their own, so every tool can run against made up rows and a fixed date.
 */
export interface GenAiDeps {
  fetchAllRows: (params: QueryParams) => Promise<SearchAnalyticsRow[]>;
  fetchGenAiRows: (params: QueryParams) => Promise<GenAiRow[]>;
  now: () => Date;
}

export const defaultDeps: GenAiDeps = {
  fetchAllRows,
  fetchGenAiRows,
  now: () => new Date(),
};

export interface DateRange {
  startDate: string;
  endDate: string;
}

/** The last `days` days ending yesterday, the same window getDateRange() gives. */
export function lastDays(days: number, now: Date): DateRange {
  const endDate = daysAgo(1, now);
  return { startDate: addDays(endDate, -(wholeDays(days) - 1)), endDate };
}

/** The range of the same length that ends the day before `range` starts. */
export function periodBefore(range: DateRange): DateRange {
  const endDate = addDays(range.startDate, -1);
  return { startDate: addDays(endDate, -(rangeLength(range) - 1)), endDate };
}

/** Monday of the week a date falls in. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay(); // 0 Sunday .. 6 Saturday
  return addDays(date, -((day + 6) % 7));
}

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

/** Last day of the month a date falls in. */
export function monthEnd(date: string): string {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
