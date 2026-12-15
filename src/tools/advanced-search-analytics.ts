import {
  fetchAllRows,
  fetchGenAiRows,
  getDateRange,
  buildFilterGroups,
  clampToGenAiStart,
  DimensionFilterList,
  GENAI_DATA_START,
  Scope,
  SearchAnalyticsRow,
  SearchType,
} from "../analytics.js";

interface Filter {
  dimension: string;
  operator: string;
  expression: string;
}

interface AdvancedSearchResult {
  rows: Array<{
    keys: string[];
    clicks: number;
    impressions: number;
    ctr: number;
    // Absent under scope=generativeAi: Google returns no position there.
    position?: number;
  }>;
  totalRows: number;
  dimensions: string[];
  period: { startDate: string; endDate: string };
  filtersApplied: Filter[];
}

const HOURLY_NOTE =
  "Google keeps hourly data for about the last ten days, so earlier days in the period have no rows. Each hour is given in Pacific time.";
const isHourly = (dimensions: string[]) => dimensions.some((d) => d.toLowerCase() === "hour");

export async function advancedSearchAnalytics(
  days: number = 28,
  dimensions: string[] = ["query"],
  filters: Filter[] = [],
  rowLimit: number = 100,
  orderBy: string = "clicks",
  orderDirection: string = "descending",
  searchType?: SearchType,
  filterLists: DimensionFilterList[] = [],
  scope: Scope = "overall"
): Promise<AdvancedSearchResult & { searchType: string; filterListsApplied: DimensionFilterList[]; scope: Scope; note?: string }> {
  const requested = getDateRange(days);
  const dimensionFilterGroups = buildFilterGroups(filters, filterLists);

  if (scope === "generativeAi") {
    return generativeAiQuery(requested, dimensions, filters, filterLists, dimensionFilterGroups, rowLimit, orderBy, orderDirection, searchType);
  }

  const { startDate, endDate } = requested;
  const rows = await fetchAllRows(
    {
      startDate,
      endDate,
      dimensions,
      dimensionFilterGroups,
      type: searchType,
    }
  );

  // Sort
  const sortKey = orderBy as keyof SearchAnalyticsRow;
  const multiplier = orderDirection === "ascending" ? 1 : -1;
  rows.sort((a, b) => {
    const aVal = typeof a[sortKey] === "number" ? (a[sortKey] as number) : 0;
    const bVal = typeof b[sortKey] === "number" ? (b[sortKey] as number) : 0;
    return (aVal - bVal) * multiplier;
  });

  const limited = rows.slice(0, Math.min(rowLimit, 500));

  return {
    rows: limited.map((r) => ({
      keys: r.keys,
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: Math.round(r.ctr * 10000) / 100,
      position: Math.round(r.position * 10) / 10,
    })),
    totalRows: rows.length,
    dimensions,
    period: { startDate, endDate },
    filtersApplied: filters,
    filterListsApplied: filterLists,
    searchType: searchType || "web",
    scope: "overall",
    ...(isHourly(dimensions) ? { note: HOURLY_NOTE } : {}),
  };
}

/**
 * The same query for links shown inside AI Overviews and AI Mode
 * (scope=generativeAi). Rows carry clicks, impressions and CTR only.
 */
async function generativeAiQuery(
  requested: { startDate: string; endDate: string },
  dimensions: string[],
  filters: Filter[],
  filterLists: DimensionFilterList[],
  dimensionFilterGroups: ReturnType<typeof buildFilterGroups>,
  rowLimit: number,
  orderBy: string,
  orderDirection: string,
  searchType?: SearchType
) {
  const range = clampToGenAiStart(requested);
  const period = { startDate: range.startDate, endDate: range.endDate };
  const notes: string[] = [];
  if (range.clamped) notes.push(`Generative AI data starts on ${GENAI_DATA_START}, so the period was shortened to begin there.`);
  if (range.empty) notes.push(`Generative AI data starts on ${GENAI_DATA_START}, after this period ends.`);
  if (orderBy === "position") notes.push("Google returns no position for generative AI data, so rows are sorted by clicks.");
  if (isHourly(dimensions)) notes.push(HOURLY_NOTE);

  const rows = range.empty
    ? []
    : await fetchGenAiRows({ ...period, dimensions, dimensionFilterGroups, type: searchType });

  const sortKey = (orderBy === "impressions" || orderBy === "ctr" ? orderBy : "clicks") as "clicks" | "impressions" | "ctr";
  const multiplier = orderDirection === "ascending" ? 1 : -1;
  rows.sort((a, b) => (a[sortKey] - b[sortKey]) * multiplier);

  notes.push("These rows are a subset of the overall rows for the same request. Run it again without scope to compare.");
  return {
    rows: rows.slice(0, Math.min(rowLimit, 500)).map((r) => ({
      keys: r.keys,
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: Math.round(r.ctr * 10000) / 100,
    })),
    totalRows: rows.length,
    dimensions,
    period,
    filtersApplied: filters,
    filterListsApplied: filterLists,
    searchType: searchType || "web",
    scope: "generativeAi" as Scope,
    note: notes.join(" "),
  };
}
