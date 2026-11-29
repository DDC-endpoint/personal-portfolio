// § 03's GitHub contribution calendar: every number it shows, kept pure so
// it can be unit-tested (tests/unit/contribCalendar.test.js). The component
// (components/skills/Contributions.jsx) only lays out what this returns. The
// data is the snapshot in lib/contributions.json (`npm run contributions`).
//
// The grid is GitHub's: one column a week, one row a weekday (Sunday on
// top), one cell a day, shaded 0-4 by how busy the day was.

// The reveal: week columns start one after another across SPREAD ms, each
// fading and growing in for DUR ms, so a wave runs left to right in RISE_MS.
// DUR and the easing match the cells' CSS transition.
export const CAL = { SPREAD: 900, DUR: 500 };
export const RISE_MS = CAL.SPREAD + CAL.DUR;

const DAY_MS = 86400000;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const utc = (iso) => new Date(`${iso}T00:00:00Z`);

export function dayISO(start, i) {
  return new Date(utc(start).getTime() + i * DAY_MS).toISOString().slice(0, 10);
}

// One cell per day of the snapshot, in calendar order.
export function layout({ start, counts }) {
  const lead = utc(start).getUTCDay(); // the calendar starts on a Sunday, but don't rely on it
  const max = Math.max(1, ...counts);
  const days = counts.map((count, i) => {
    const slot = i + lead;
    return { i, week: Math.floor(slot / 7), dow: slot % 7, count };
  });
  return { days, max, weeks: days[days.length - 1].week + 1 };
}

// 0 for no contributions, then 1-4 on a square-root scale, so one very busy
// day doesn't leave the rest of the year pale.
export function level(count, max) {
  if (count <= 0) return 0;
  return Math.min(4, 1 + Math.floor(Math.sqrt(count / max) * 4));
}

// Dates, in UTC so the visitor's time zone can't shift a day.
// "Tue 28 Jul 2026" (the tooltip)
export function longDate(iso) {
  const d = utc(iso);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
// "28 Jul" (the best day)
export function shortDate(iso) {
  const d = utc(iso);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
// "30 Nov 2025 → 29 Nov 2026" (the header)
export function rangeLabel(start, days) {
  const full = (iso) => `${shortDate(iso)} ${utc(iso).getUTCFullYear()}`;
  return `${full(start)} → ${full(dayISO(start, days - 1))}`;
}

// Month names over the grid, GitHub's way: a month is labelled over the
// first week whose Sunday falls in it. The first column keeps its own month
// only if the next label is at least MIN_GAP weeks away, so names never
// collide.
const MIN_GAP = 3;
export function monthLabels(start, weeks) {
  const lead = utc(start).getUTCDay();
  const sunday = (w) => utc(dayISO(start, w * 7 - lead));
  const out = [];
  for (let w = 1; w < weeks; w++) {
    const m = sunday(w).getUTCMonth();
    if (m !== sunday(w - 1).getUTCMonth()) out.push({ week: w, label: MON[m] });
  }
  if (!out.length || out[0].week >= MIN_GAP) {
    out.unshift({ week: 0, label: MON[utc(start).getUTCMonth()] });
  }
  return out;
}

export function stats({ start, counts }) {
  let total = 0;
  let longest = 0;
  let run = 0;
  let best = 0;
  for (let i = 0; i < counts.length; i++) {
    total += counts[i];
    run = counts[i] > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
    if (counts[i] > counts[best]) best = i;
  }
  // The current streak runs back from the last day; like GitHub's, an empty
  // last day (today, not over yet) doesn't break it.
  let current = 0;
  let i = counts.length - 1;
  if (i >= 0 && counts[i] === 0) i--;
  while (i >= 0 && counts[i] > 0) {
    current++;
    i--;
  }
  return {
    total,
    longest,
    current,
    activeDays: counts.filter((c) => c > 0).length,
    best: { count: counts[best], date: dayISO(start, best) },
  };
}

// When week `week`'s column starts its reveal, in ms.
export const weekDelay = (week, weeks) => (weeks > 1 ? Math.round((week / (weeks - 1)) * CAL.SPREAD) : 0);

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

// How far week `week` has revealed, 0..1, `ms` after the reveal began.
export function riseOf(week, weeks, ms) {
  const t = Math.min(1, Math.max(0, (ms - weekDelay(week, weeks)) / CAL.DUR));
  return easeOutCubic(t);
}

// The counter follows the cells: each day counts in as far as its column has
// revealed, so the number and the grid finish together.
export function risenTotal(days, weeks, ms) {
  let sum = 0;
  for (const d of days) sum += d.count * riseOf(d.week, weeks, ms);
  return Math.round(sum);
}

export const plural = (n, one, many) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
