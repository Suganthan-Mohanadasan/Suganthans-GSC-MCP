"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultDeps = void 0;
exports.lastDays = lastDays;
exports.periodBefore = periodBefore;
exports.weekStart = weekStart;
exports.monthKey = monthKey;
exports.monthEnd = monthEnd;
const analytics_js_1 = require("../analytics.js");
exports.defaultDeps = {
    fetchAllRows: analytics_js_1.fetchAllRows,
    fetchGenAiRows: analytics_js_1.fetchGenAiRows,
    now: () => new Date(),
};
/** The last `days` days ending yesterday, the same window getDateRange() gives. */
function lastDays(days, now) {
    const endDate = (0, analytics_js_1.daysAgo)(1, now);
    return { startDate: (0, analytics_js_1.addDays)(endDate, -((0, analytics_js_1.wholeDays)(days) - 1)), endDate };
}
/** The range of the same length that ends the day before `range` starts. */
function periodBefore(range) {
    const endDate = (0, analytics_js_1.addDays)(range.startDate, -1);
    return { startDate: (0, analytics_js_1.addDays)(endDate, -((0, analytics_js_1.rangeLength)(range) - 1)), endDate };
}
/** Monday of the week a date falls in. */
function weekStart(date) {
    const d = new Date(`${date}T00:00:00Z`);
    const day = d.getUTCDay(); // 0 Sunday .. 6 Saturday
    return (0, analytics_js_1.addDays)(date, -((day + 6) % 7));
}
function monthKey(date) {
    return date.slice(0, 7);
}
/** Last day of the month a date falls in. */
function monthEnd(date) {
    const [y, m] = date.split("-").map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
