// Interleaved Lighthouse (desktop preset by default) over many pages: the runs
// go round the pages in turn (run 1 of every page, then run 2, ...), so a
// slow spell of the machine lands on every page alike. Per page it prints the
// median score, LCP, TBT and CLS, and from the median-score run the LCP
// element and the failing insights / opportunities / diagnostics.
//
// usage: node lh-pages.mjs <base-url> [runs=3] [paths=/,/portfolio,...]
// env:   LH_CLI   path to lighthouse's cli/index.js (default: `npx lighthouse`)
//        CHROME_PATH  the Chrome to drive (Playwright's Chromium is fine)
//        FORM=mobile  the mobile preset instead of desktop
//        LH_OUT   folder for the JSON reports (default: OS temp dir)
// Throttling is "devtools" (applied in the browser), as in the 2026-10 pass:
// Lantern's simulation misjudges localhost.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [baseA, runsA = "3", pathsA] = process.argv.slice(2);
const base = baseA.replace(/\/$/, "");
const runs = +runsA;
const paths = (pathsA || "/,/portfolio,/services,/privacy").split(",");
const form = process.env.FORM === "mobile" ? "mobile" : "desktop";
const out = process.env.LH_OUT || join(tmpdir(), "lh-pages");
mkdirSync(out, { recursive: true });
const slug = (p) => (p === "/" ? "home" : p.replace(/^\//, "").replace(/\//g, "_"));

function runLh(url, file) {
  const args = [url, "--only-categories=performance", "--throttling-method=devtools", "--output=json", `--output-path=${file}`, "--quiet", "--chrome-flags=--headless=new"];
  if (form === "desktop") args.push("--preset=desktop");
  if (process.env.LH_CLI) execFileSync(process.execPath, [process.env.LH_CLI, ...args], { stdio: "ignore" });
  else execFileSync("npx", ["--no-install", "lighthouse", ...args], { stdio: "ignore", shell: true });
}

for (let i = 1; i <= runs; i++) {
  for (const p of paths) {
    const file = join(out, `${form}-${slug(p)}-${i}.json`);
    if (process.env.REUSE && existsSync(file)) continue;
    const t0 = Date.now();
    try { runLh(base + p, file); } catch (e) { console.error(`run ${i} ${p} failed: ${e.message.split("\n")[0]}`); continue; }
    console.error(`run ${i} ${p} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}

const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
// The LCP element: Lighthouse 13 reports it in the LCP breakdown insight; older ones in its own audit.
function lcpNode(j) {
  for (const id of ["lcp-breakdown-insight", "largest-contentful-paint-element", "lcp-discovery-insight"]) {
    const find = (d) => {
      if (!d || typeof d !== "object") return null;
      if (d.type === "node" && (d.selector || d.snippet)) return d;
      for (const v of Array.isArray(d) ? d : Object.values(d)) { const r = find(v); if (r) return r; }
      return null;
    };
    const n = find(j.audits[id]?.details);
    if (n) return `${n.nodeLabel ? n.nodeLabel.slice(0, 50) + " " : ""}<${(n.snippet || "").replace(/\s+/g, " ").slice(1, 90)}`;
  }
  return "?";
}
function findings(j) {
  const refs = j.categories.performance.auditRefs.filter((r) => !r.group || !["metrics", "hidden"].includes(r.group));
  const list = [];
  for (const r of refs) {
    const a = j.audits[r.id];
    if (!a || a.scoreDisplayMode === "notApplicable" || a.scoreDisplayMode === "manual") continue;
    if (a.score === null && a.scoreDisplayMode !== "informative") continue;
    if (a.score !== null && a.score >= 0.9) continue;
    const sav = a.metricSavings ? Object.entries(a.metricSavings).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${Math.round(v)}`).join(", ") : "";
    const bytes = a.details?.overallSavingsBytes ? `${Math.round(a.details.overallSavingsBytes / 1024)} KiB` : "";
    if (a.scoreDisplayMode === "informative" && !a.displayValue && !sav && !bytes) continue;
    list.push(`${r.id}${a.displayValue ? ` (${a.displayValue})` : ""}${sav ? ` [saves ${sav}]` : ""}${bytes ? ` [${bytes}]` : ""}`);
  }
  return list;
}

const rows = [];
for (const p of paths) {
  const js = [];
  for (let i = 1; i <= runs; i++) {
    const f = join(out, `${form}-${slug(p)}-${i}.json`);
    if (existsSync(f)) js.push(JSON.parse(readFileSync(f, "utf8")));
  }
  if (!js.length) continue;
  const m = js.map((j) => ({
    j,
    score: Math.round(j.categories.performance.score * 100),
    fcp: j.audits["first-contentful-paint"].numericValue,
    lcp: j.audits["largest-contentful-paint"].numericValue,
    tbt: j.audits["total-blocking-time"].numericValue,
    cls: j.audits["cumulative-layout-shift"].numericValue,
    si: j.audits["speed-index"].numericValue,
    bytes: j.audits["total-byte-weight"]?.numericValue,
  }));
  const byScore = [...m].sort((a, b) => a.score - b.score)[Math.floor(m.length / 2)];
  rows.push({
    path: p,
    n: m.length,
    scores: m.map((x) => x.score).join(","),
    score: med(m.map((x) => x.score)),
    fcp: Math.round(med(m.map((x) => x.fcp))),
    lcp: Math.round(med(m.map((x) => x.lcp))),
    tbt: Math.round(med(m.map((x) => x.tbt))),
    cls: med(m.map((x) => x.cls)).toFixed(3),
    si: Math.round(med(m.map((x) => x.si))),
    kb: Math.round(med(m.map((x) => x.bytes)) / 1024),
    lcpEl: lcpNode(byScore.j),
    findings: findings(byScore.j),
  });
}
console.log(`| page | score (runs) | FCP | LCP | TBT | CLS | SI | KiB |`);
console.log(`|---|---|---|---|---|---|---|---|`);
for (const r of rows) console.log(`| ${r.path} | ${r.score} (${r.scores}) | ${r.fcp} | ${r.lcp} | ${r.tbt} | ${r.cls} | ${r.si} | ${r.kb} |`);
console.log("");
for (const r of rows) {
  console.log(`${r.path}: LCP element ${r.lcpEl}`);
  for (const f of r.findings) console.log(`   - ${f}`);
}
