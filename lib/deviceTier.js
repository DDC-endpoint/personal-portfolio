// The device tier (docs/v5/design.md § 7): which visitors get the 3D stage.
//   "full": the canvas and every scene;
//   "lite": a weak device, or a lost WebGL context: the scenes' DOM fallbacks;
//   "none": reduced motion or no WebGL: the fallbacks, and no canvas at all.
// The pure rules live here; components/three/TierProvider.jsx reads the signals.

// Starting values: the perf pass tunes them on the test phone.
export const TIER_LIMITS = { minMemoryGb: 4, minCores: 4, maxFrameMs: 24 };

// `?tier=full` or `?tier=lite` in the query forces past the device check
// (for testing). Anything else is no override.
export function tierOverride(search) {
  const tier = new URLSearchParams(search).get("tier");
  return tier === "full" || tier === "lite" ? tier : null;
}

// A signal the browser doesn't report (deviceMemory outside Chromium, say)
// doesn't count against the device.
export function tierFromSignals({ memoryGb, cores, frameMs, reduced, webgl }) {
  if (reduced || !webgl) return "none";
  if (memoryGb !== undefined && memoryGb < TIER_LIMITS.minMemoryGb) return "lite";
  if (cores !== undefined && cores < TIER_LIMITS.minCores) return "lite";
  if (frameMs !== undefined && frameMs > TIER_LIMITS.maxFrameMs) return "lite";
  return "full";
}

// The frame probe's statistic: a median, so one hitch doesn't fail a device.
export function medianOf(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
