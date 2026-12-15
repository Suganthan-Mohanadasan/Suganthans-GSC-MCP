// A fake Search Console for the generative AI tools. It holds made up daily
// rows and answers the two fetchers the tools use, grouping by whatever
// dimensions a request asks for, the way the API does.
//
// Row: { date, page, country, device, query, clicks, impressions, position,
//        aiClicks, aiImpressions }
// The AI numbers are a subset of the overall numbers, as in Google's data.
// Options: `failAi` makes every AI call throw. `emptyAi` makes every AI call
// succeed with no rows, which is how Google answers a property it has no AI
// data for.
// `query: null` stands for an anonymised query: it counts towards every total
// and is left out when a request groups or filters by query.

export function fakeSearchConsole(rows, { failAi = false, emptyAi = false } = {}) {
  const calls = { overall: [], ai: [] };

  function select(params, scope) {
    const filters = (params.dimensionFilterGroups || []).flatMap((g) => g.filters || []);
    const wantsQuery = params.dimensions.includes("query") || filters.some((f) => f.dimension === "query");
    const picked = rows.filter((r) => {
      if (r.date < params.startDate || r.date > params.endDate) return false;
      if ((params.type || "web") !== (r.type || "web")) return false;
      if (wantsQuery && r.query == null) return false;
      for (const f of filters) {
        const value = String(r[f.dimension] ?? "");
        if (f.operator === "equals" && value !== f.expression) return false;
        if (f.operator === "contains" && !value.includes(f.expression)) return false;
        if (f.operator === "includingRegex" && !new RegExp(f.expression, "i").test(value)) return false;
      }
      return true;
    });
    const groups = new Map();
    for (const r of picked) {
      const keys = params.dimensions.map((d) => String(r[d]));
      const k = keys.join("\u0000");
      const g = groups.get(k) || { keys, clicks: 0, impressions: 0, weight: 0 };
      const clicks = scope === "ai" ? r.aiClicks || 0 : r.clicks;
      const impressions = scope === "ai" ? r.aiImpressions || 0 : r.impressions;
      g.clicks += clicks;
      g.impressions += impressions;
      g.weight += (r.position || 1) * impressions;
      groups.set(k, g);
    }
    const found = [...groups.values()]
      .filter((g) => g.impressions > 0 || g.clicks > 0)
      .map((g) => ({
        keys: g.keys,
        clicks: g.clicks,
        impressions: g.impressions,
        ctr: g.impressions ? g.clicks / g.impressions : 0,
        ...(scope === "ai" ? {} : { position: g.impressions ? g.weight / g.impressions : 0 }),
      }));
    return zeroFill(params, scope, found);
  }

  // The live API never leaves a hole in two kinds of request. Grouped by date
  // alone it sends a row for every day of the range, zeros where there is
  // nothing. With no dimensions it sends one row, zeros when there is nothing.
  // Grouped by anything else, nothing means no rows.
  function zeroFill(params, scope, found) {
    const zero = (keys) => ({ keys, clicks: 0, impressions: 0, ctr: 0, ...(scope === "ai" ? {} : { position: 0 }) });
    if (scope === "ai" && params.endDate < "2026-05-18") return found; // before the AI data starts there are no rows at all
    if (params.dimensions.length === 0) return found.length ? found : [zero([])];
    if (params.dimensions.length === 1 && params.dimensions[0] === "date") {
      const have = new Map(found.map((r) => [r.keys[0], r]));
      const out = [];
      for (let d = new Date(`${params.startDate}T00:00:00Z`); d.toISOString().slice(0, 10) <= params.endDate; d.setUTCDate(d.getUTCDate() + 1)) {
        const day = d.toISOString().slice(0, 10);
        out.push(have.get(day) || zero([day]));
      }
      return out;
    }
    return found;
  }

  return {
    calls,
    fetchAllRows: async (params) => {
      calls.overall.push(params);
      return select(params, "overall");
    },
    fetchGenAiRows: async (params) => {
      calls.ai.push(params);
      if (failAi) throw new Error("Google said no");
      if (emptyAi) return zeroFill(params, "ai", []);
      return select(params, "ai");
    },
  };
}

/** One row per day between two dates (inclusive) with the same numbers each day. */
export function daily(from, to, row) {
  const out = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push({ country: "usa", device: "DESKTOP", query: "a query", position: 5, aiClicks: 0, aiImpressions: 0, ...row, date: d.toISOString().slice(0, 10) });
  }
  return out;
}
