import {
  CAL, RISE_MS, layout, level, dayISO, longDate, shortDate, rangeLabel, monthLabels,
  stats, weekDelay, riseOf, risenTotal, plural,
} from "@/lib/contribCalendar";
import snapshot from "@/lib/contributions.json";

test("the snapshot is a year of daily counts from a Sunday", () => {
  expect(snapshot.user).toBe("DDC-endpoint");
  expect(new Date(`${snapshot.start}T00:00:00Z`).getUTCDay()).toBe(0);
  expect(snapshot.counts.length).toBeGreaterThanOrEqual(365);
  expect(snapshot.counts.length).toBeLessThanOrEqual(371);
  expect(snapshot.counts.every((c) => Number.isInteger(c) && c >= 0)).toBe(true);
});

test("layout: weeks as columns, weekdays as rows", () => {
  const { days, max, weeks } = layout({ start: "2025-11-30", counts: [0, 3, 0, 0, 0, 0, 0, 9] });
  expect(days).toHaveLength(8);
  expect(days[1]).toEqual({ i: 1, week: 0, dow: 1, count: 3 });
  expect(days[7]).toEqual({ i: 7, week: 1, dow: 0, count: 9 });
  expect(max).toBe(9);
  expect(weeks).toBe(2);
});

test("layout: a calendar not starting on Sunday is offset to its weekday", () => {
  expect(layout({ start: "2025-12-03", counts: [1, 1] }).days[0]).toMatchObject({ week: 0, dow: 3 });
});

test("layout: a year of zeros doesn't divide by zero", () => {
  expect(layout({ start: "2025-11-30", counts: [0, 0] }).max).toBe(1);
});

test("levels 0-4 on a square-root scale", () => {
  expect(level(0, 100)).toBe(0);
  expect(level(1, 100)).toBe(1);
  expect(level(25, 100)).toBe(3);
  expect(level(99, 100)).toBe(4);
  expect(level(100, 100)).toBe(4);
});

test("dates are UTC days", () => {
  expect(dayISO("2025-11-30", 2)).toBe("2025-12-02");
  expect(longDate("2026-07-28")).toBe("Tue 28 Jul 2026");
  expect(shortDate("2026-07-28")).toBe("28 Jul");
  expect(rangeLabel("2025-11-30", 365)).toBe("30 Nov 2025 → 29 Nov 2026");
});

test("month labels sit over the first week whose Sunday is in the month", () => {
  const labels = monthLabels("2025-11-30", 53);
  // Dec 2025's first Sunday is the 7th: week 1. Nov 2026's is the 1st: week 48.
  expect(labels[0]).toEqual({ week: 1, label: "Dec" });
  expect(labels.find((l) => l.label === "Jan")).toEqual({ week: 5, label: "Jan" });
  expect(labels[labels.length - 1]).toEqual({ week: 48, label: "Nov" });
  expect(labels.map((l) => l.label)).toEqual(["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]);
  for (let k = 1; k < labels.length; k++) expect(labels[k].week - labels[k - 1].week).toBeGreaterThanOrEqual(3);
});

test("the first column keeps its month only with room before the next label", () => {
  // Starts Sun 7 Dec 2025: Jan's first Sunday (4 Jan) is week 4, so Dec gets week 0.
  expect(monthLabels("2025-12-07", 10)[0]).toEqual({ week: 0, label: "Dec" });
});

test("stats: total, streaks, active days, best day", () => {
  const s = stats({ start: "2025-11-30", counts: [1, 2, 0, 4, 5, 6, 0, 9, 3] });
  expect(s).toEqual({ total: 30, longest: 3, current: 2, activeDays: 7, best: { count: 9, date: "2025-12-07" } });
});

test("an empty last day (today) doesn't break the current streak", () => {
  expect(stats({ start: "2025-11-30", counts: [1, 1, 1, 0] }).current).toBe(3);
  expect(stats({ start: "2025-11-30", counts: [1, 0, 0] }).current).toBe(0);
});

test("the reveal: a left-to-right wave that ends at RISE_MS", () => {
  expect(weekDelay(0, 53)).toBe(0);
  expect(weekDelay(52, 53)).toBe(CAL.SPREAD);
  expect(riseOf(0, 53, 0)).toBe(0);
  expect(riseOf(0, 53, CAL.DUR)).toBe(1);
  expect(riseOf(52, 53, CAL.SPREAD)).toBe(0);
  expect(riseOf(52, 53, RISE_MS)).toBe(1);
  expect(riseOf(10, 53, 500)).toBeGreaterThan(riseOf(30, 53, 500));
  expect(weekDelay(0, 1)).toBe(0);
});

test("the counter counts each day in as its column reveals", () => {
  const { days, weeks } = layout(snapshot);
  const { total } = stats(snapshot);
  expect(risenTotal(days, weeks, 0)).toBe(0);
  expect(risenTotal(days, weeks, RISE_MS)).toBe(total);
  const mid = risenTotal(days, weeks, RISE_MS / 2);
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(total);
});

test("plural", () => {
  expect(plural(1, "day", "days")).toBe("1 day");
  expect(plural(15, "day", "days")).toBe("15 days");
  expect(plural(1200, "contribution", "contributions")).toBe("1,200 contributions");
});
