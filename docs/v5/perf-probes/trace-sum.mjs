export function summarise(ev, opts = {}) {
  const mk = (n) => ev.filter((e) => e.name === n && (e.cat || "").includes("user_timing")).map((e) => e.ts).at(-1);
  const t0 = mk(opts.start || "flick-start");
  const marks = Object.fromEntries(["vt-call", "vt-update", "vt-update-end", "vt-ready", ...(opts.extra || []), "vt-end"].map((n) => [n, mk(n) ? +((mk(n) - t0) / 1000).toFixed(1) : null]));
  const end = (opts.end ? mk(opts.end) : mk("vt-end")) ?? t0 + (opts.window || 1400) * 1e3;
  // the renderer main thread: the thread of the user-timing marks
  const pid = ev.find((e) => e.name === (opts.start || "flick-start"))?.pid;
  const tn = ev.filter((e) => e.name === "thread_name" && e.pid === pid);
  const mainTid = tn.find((e) => e.args?.name === "CrRendererMain")?.tid;
  const main = ev.filter((e) => e.pid === pid && e.tid === mainTid && e.ph === "X" && e.ts >= t0 - 5e3 && e.ts <= end + 50e3).sort((a, c) => a.ts - c.ts || c.dur - a.dur);
  // top-level tasks
  const tasks = main.filter((e) => e.name === "RunTask" || e.name === "ThreadControllerImpl::RunTask");
  const kids = (t) => main.filter((e) => e !== t && e.ts >= t.ts && e.ts + (e.dur || 0) <= t.ts + t.dur + 1);
  // self time per event name inside the window, via a stack walk
  const self = {};
  const byScript = {};
  const stack = [];
  for (const e of main) {
    while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop();
    const d = e.dur || 0;
    if (stack.length) { const p = stack.at(-1); p.__child = (p.__child || 0) + d; }
    e.__parent = stack.at(-1);
    stack.push(e);
  }
  for (const e of main) {
    if (e.ts < t0 || e.ts > end) continue;
    const s = (e.dur || 0) - (e.__child || 0);
    if (e.name === "RunTask" || e.name === "ThreadControllerImpl::RunTask") continue;
    self[e.name] = (self[e.name] || 0) + s;
    if (e.name === "FunctionCall" || e.name === "EvaluateScript" || e.name === "V8.Execute" || e.name === "FireAnimationFrame" || e.name === "TimerFire" || e.name === "EventDispatch") {
      // attribute script self-time to the nearest FunctionCall's url:line:col
      let f = e; while (f && f.name !== "FunctionCall") f = f.__parent;
      const d = f?.args?.data;
      const key = d ? `${(d.url || "").split("/").pop()}:${d.lineNumber}:${d.columnNumber} ${d.functionName || ""}` : e.name;
      byScript[key] = (byScript[key] || 0) + s;
    }
  }
  const lines = [];
  for (const t of tasks) {
    if (t.ts + t.dur < t0 || t.ts > end) continue;
    if (t.dur < 3000) continue;
    const ks = kids(t);
    const agg = {};
    for (const k of ks) {
      const s = (k.dur || 0) - (k.__child || 0);
      let label = k.name;
      if (k.name === "FunctionCall") { const d = k.args?.data || {}; label = `FunctionCall ${(d.url || "").split("/").pop()}:${d.lineNumber}:${d.columnNumber} ${d.functionName || ""}`; }
      if (k.name === "EventDispatch") label = `EventDispatch ${k.args?.data?.type}`;
      if (k.name === "UpdateLayoutTree") label = `UpdateLayoutTree`;
      agg[label] = (agg[label] || 0) + s;
    }
    const ult = ks.filter((k) => k.name === "UpdateLayoutTree").map((k) => `${((k.dur) / 1000).toFixed(1)}ms/${k.args?.elementCount ?? k.args?.beginData?.elementCount ?? "?"}el${k.args?.beginData?.stackTrace ? "(forced by " + (k.dur > 5000 ? k.args.beginData.stackTrace.slice(0, 4).map((f) => `${f.functionName || "?"}@${(f.url || "").split("/").pop()}:${f.lineNumber}:${f.columnNumber}`).join(" < ") : "") + ")" : ""}`);
    const top = Object.entries(agg).sort((a, c) => c[1] - a[1]).slice(0, 7).map(([n, s]) => `${n} ${(s / 1000).toFixed(1)}`);
    lines.push({ at: +((t.ts - t0) / 1000).toFixed(1), dur: +(t.dur / 1000).toFixed(1), top, style: ult });
  }
  // presented frames (viz) and main-thread frames
  const disp = ev.filter((e) => e.name === "Display::FrameDisplayed").map((e) => (e.ts - t0) / 1000).filter((t) => t > 0 && t < (end - t0) / 1000 + 1).sort((a, c) => a - c);
  const sum = (o) => Object.entries(o).sort((a, c) => c[1] - a[1]).slice(0, 25).map(([n, s]) => `${n}: ${(s / 1000).toFixed(1)}`);
  const busy = tasks.filter((t) => t.ts >= t0 && t.ts <= end).reduce((a, t) => a + t.dur, 0) / 1000;
  // every thread's busy time over the animation (vt-ready -> vt-end), top-level events only
  const ready = mk("vt-ready") ?? t0;
  const names = {};
  for (const e of ev) if (e.name === "thread_name") names[e.pid + ":" + e.tid] = e.args?.name;
  for (const e of ev) if (e.name === "process_name") names[e.pid] = e.args?.name;
  const thr = {};
  const byT = {};
  for (const e of ev) { if (e.ph !== "X" || !e.dur) continue; (byT[e.pid + ":" + e.tid] ||= []).push(e); }
  const animThreads = [];
  for (const [k, es] of Object.entries(byT)) {
    es.sort((a, c) => a.ts - c.ts || c.dur - a.dur);
    let endT = -1, busyA = 0, busyP = 0; const top = {};
    const pre0 = t0, pre1 = ready;
    for (const e of es) {
      if (e.ts < endT) continue; // nested
      endT = e.ts + e.dur;
      const a0 = Math.max(e.ts, ready), a1 = Math.min(endT, end);
      if (a1 > a0) { busyA += a1 - a0; top[e.name] = (top[e.name] || 0) + (a1 - a0); }
      const p0 = Math.max(e.ts, pre0), p1 = Math.min(endT, pre1);
      if (p1 > p0) busyP += p1 - p0;
    }
    const [pid] = k.split(":");
    if (busyA + busyP > 5000) animThreads.push({ t: `${names[pid] || pid}/${names[k] || k}`, pre: +(busyP / 1000).toFixed(1), anim: +(busyA / 1000).toFixed(1), top: Object.entries(top).sort((a, c) => c[1] - a[1]).slice(0, 5).map(([n, d]) => `${n} ${(d / 1000).toFixed(1)}`) });
  }
  animThreads.sort((a, c) => c.anim - a.anim);
  // the GPU-side events inside the animation, by name (self-ish: leaf durations)
  const out = { animThreads, marks, busyToEnd: +busy.toFixed(1), frames: disp.map((x) => +x.toFixed(1)), tasks: lines, self: sum(self), scripts: sum(byScript) };
  console.log(JSON.stringify(out.marks), "busy", out.busyToEnd, "ms");
  console.log("frames:", out.frames.slice(0, 40).join(" "));
  for (const l of lines.filter((l) => process.env.VERBOSE || l.dur >= 15)) console.log(`  @${l.at} ${l.dur}ms | ${l.top.join(" | ")}${l.style.length ? " || style " + l.style.join(", ") : ""}`);
  console.log(" threads (busy ms: input->ready | ready->end):");
  for (const t of animThreads.slice(0, 10)) console.log(`   ${t.t}: ${t.pre} | ${t.anim}  ${t.top.join(", ")}`);
  console.log(" self:", out.self.slice(0, 16).join("; "));
  console.log(" scripts:", out.scripts.slice(0, 12).join("; "));
  return out;
}
