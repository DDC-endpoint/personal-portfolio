// Self time by event name on the threads matching a name, between two user-timing marks.
import { readFileSync } from "node:fs";
const [f, thr = "CrGpuMain", from = "vt-ready", to = "vt-end"] = process.argv.slice(2);
const ev = JSON.parse(readFileSync(f, "utf8"));
const mk = (n) => ev.filter((e) => e.name === n).map((e) => e.ts).at(-1);
const a = mk(from), b = mk(to) ?? Infinity;
const names = {}; for (const e of ev) if (e.name === "thread_name") names[e.pid + ":" + e.tid] = e.args?.name;
const sel = ev.filter((e) => e.ph === "X" && e.dur && (names[e.pid + ":" + e.tid] || "").includes(thr)).sort((x, y) => x.ts - y.ts || y.dur - x.dur);
const st = [], self = {};
for (const e of sel) { while (st.length && st.at(-1).ts + st.at(-1).dur <= e.ts) st.pop(); if (st.length) st.at(-1).c = (st.at(-1).c || 0) + e.dur; st.push(e); }
for (const e of sel) { if (e.ts < a || e.ts > b) continue; self[e.name] = (self[e.name] || 0) + e.dur - (e.c || 0); }
console.log(`${thr} ${from}->${to} (${((b - a) / 1000).toFixed(0)} ms):`, Object.entries(self).sort((x, y) => y[1] - x[1]).slice(0, 25).map(([n, d]) => `${n} ${(d / 1000).toFixed(1)}`).join("; "));
