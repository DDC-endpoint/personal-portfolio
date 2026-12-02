import { readFileSync } from "node:fs";
const ev = JSON.parse(readFileSync(process.argv[2], "utf8"));
const ult = ev.filter((e) => e.name === "UpdateLayoutTree" && e.dur);
const counts = ult.map((e) => e.args?.elementCount || 0);
console.log("UpdateLayoutTree n", ult.length, "total ms", (ult.reduce((a, e) => a + e.dur, 0) / 1000).toFixed(0), "median el", counts.sort((a, b) => a - b)[counts.length >> 1], "max", counts.at(-1));
const inv = {};
for (const e of ev) if (e.name === "StyleRecalcInvalidationTracking" || e.name === "StyleInvalidatorInvalidationTracking" || e.name === "LayoutInvalidationTracking") { const d = e.args?.data || {}; const k = `${e.name.replace("InvalidationTracking", "")} | ${d.reason || ""} | ${(d.nodeName || "").slice(0, 110)} | ${d.changedClass || d.changedAttribute || d.changedPseudo || d.changedId || ""} ${d.extraData || ""}`; inv[k] = (inv[k] || 0) + 1; }
for (const [k, n] of Object.entries(inv).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(n, k);
