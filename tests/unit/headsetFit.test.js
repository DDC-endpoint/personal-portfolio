import { describe, it, expect } from "vitest";
import { HEADSET_FIT, PHONE_BELOW_PX, SCAN, STILL_GRACE_S, fitFor, sceneFlags, scanAt, stageRect, stillFailsafeMs } from "../../lib/headsetFit.js";
import { ARRIVAL } from "../../lib/heroArrival.js";

describe("HEADSET_FIT", () => {
  it.each(["desktop", "phone"])("%s has a position, a scale and a rotation", (key) => {
    const fit = HEADSET_FIT[key];
    expect(fit.position).toHaveLength(3);
    expect(fit.rotation).toHaveLength(3);
    expect(fit.scale).toBeGreaterThan(0);
    for (const v of [...fit.position, ...fit.rotation, fit.scale]) expect(Number.isFinite(v)).toBe(true);
  });
});

describe("fitFor", () => {
  it("gives a 1440 px wide window the desktop fit", () => expect(fitFor(1440)).toBe(HEADSET_FIT.desktop));
  it("gives a 390 px wide phone the phone fit", () => expect(fitFor(390)).toBe(HEADSET_FIT.phone));
  it("switches at 768 px", () => {
    expect(PHONE_BELOW_PX).toBe(768);
    expect(fitFor(767)).toBe(HEADSET_FIT.phone);
    expect(fitFor(768)).toBe(HEADSET_FIT.desktop);
  });
});

describe("scanAt", () => {
  it("has a period of 3 s", () => expect(SCAN.periodS).toBe(3));
  it("starts each period at the top (0) and passes down", () => {
    expect(scanAt(0)).toBe(0);
    expect(scanAt(SCAN.periodS)).toBe(0);
    const a = scanAt(SCAN.sweepS * 0.25), b = scanAt(SCAN.sweepS * 0.75);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });
  it("rests (null) for the rest of each period", () => {
    expect(SCAN.sweepS).toBeLessThan(SCAN.periodS);
    expect(scanAt(SCAN.sweepS + 0.01)).toBeNull();
    expect(scanAt(SCAN.periodS - 0.01)).toBeNull();
  });
  it("is null before it starts", () => expect(scanAt(-0.1)).toBeNull());
});

describe("stageRect", () => {
  // The uStage uniform: the stage's box in the canvas's drawing-buffer
  // pixels, origin bottom left (gl_FragCoord's frame).
  it("flips y and scales by the pixel ratio", () => {
    const rect = { left: 100, top: 50, width: 400, height: 500, bottom: 550 };
    expect(stageRect(rect, 900, 2)).toEqual([200, 700, 800, 1000]);
  });
});

describe("sceneFlags", () => {
  it("reads ?still=1 and ?trail=1 in development", () => {
    expect(sceneFlags("?still=1", true)).toEqual({ still: true, trail: false });
    expect(sceneFlags("?trail=1", true)).toEqual({ still: false, trail: true });
    expect(sceneFlags("", true)).toEqual({ still: false, trail: false });
  });
  it("keeps the trail empty in the still", () => expect(sceneFlags("?still=1&trail=1", true).trail).toBe(false));
  it("ignores both in production", () => expect(sceneFlags("?still=1&trail=1", false)).toEqual({ still: false, trail: false }));
});

describe("stillFailsafeMs", () => {
  it("is the end of the arrival's draw plus a 1 s grace", () => {
    expect(STILL_GRACE_S).toBe(1);
    expect(stillFailsafeMs()).toBe(Math.round((ARRIVAL.draw[1] + STILL_GRACE_S) * 1000));
    expect(stillFailsafeMs()).toBe(2500);
  });
});
