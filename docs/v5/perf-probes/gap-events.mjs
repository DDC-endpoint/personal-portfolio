// Every presented-frame gap over 30 ms in a saved trace (a RAW file from
// zoom-trace.mjs or theme-trace.mjs), with the long events (> 8 ms) on each
// renderer/GPU thread that overlap it. usage: node gap-events.mjs <raw.json> [startMark=flick-start]
import { readFileSync } from "node:fs";
const [f, startMark = "flick-start"] = process.argv.slice(2);
const ev = JSON.parse(readFileSync(f, "utf8"));
const t0 = ev.find((e) => e.name === startMark)?.ts;
const names = {};
for (const e of ev) if (e.name === "thread_name") names[e.pid + ":" + e.tid] = e.args?.name;
const disp = ev.filter((e) => e.name === "Display::FrameDisplayed").map((e) => e.ts).filter((t) => t > t0).sort((a, b) => a - b);
const SKIP = new Set(["RunTask", "ThreadControllerImpl::RunTask", "ThreadPool_RunTask", "Scheduler::RunTask", "LatencyInfo.Flow", "GPUTask", "GpuChannel::ExecuteDeferredRequest", "CommandBuffer::Flush", "CommandBufferStub::OnAsyncFlush", "CommandBufferService:PutChanged"]);
for (let i = 1; i < disp.length; i++) {
  const a = disp[i - 1], b = disp[i];
  if (b - a <= 30e3) continue;
  const over = ev.filter((e) => e.ph === "X" && e.dur > 8e3 && e.ts < b && e.ts + e.dur > a && !SKIP.has(e.name) && /CrRendererMain|Compositor|CrGpuMain|VizCompositor/.test(names[e.pid + ":" + e.tid] || ""));
  const seen = new Set();
  const lines = over.sort((x, y) => x.ts - y.ts).map((e) => {
    const d = e.args?.data || {};
    const extra = e.name === "FunctionCall" ? ` ${(d.url || "").split("/").pop()}:${d.lineNumber}:${d.columnNumber} ${d.functionName || ""}` : e.name === "UpdateLayoutTree" ? ` ${e.args?.elementCount}el` : "";
    return `${names[e.pid + ":" + e.tid]} ${e.name}${extra} @${((e.ts - t0) / 1000).toFixed(0)} ${(e.dur / 1000).toFixed(1)}ms`;
  }).filter((l) => (seen.has(l) ? false : seen.add(l)));
  console.log(`gap @${((a - t0) / 1000).toFixed(0)} +${((b - a) / 1000).toFixed(0)} ms:\n   ${lines.slice(0, 14).join("\n   ")}`);
}
