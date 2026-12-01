import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIRST_CUT_SCALE, HEADSET_FIT, PHONE_BELOW_PX, SCAN, STILL_GRACE_S, VISOR_FIT, fitFor, sceneFlags, scanAt, stageRect, stillFailsafeMs } from "../../lib/headsetFit.js";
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

// Revisions 2026-12-01 § 3: the photo is framed head and shoulders, so the
// headset reads about 1.4× bigger than on V5's first cut. The stage (and so
// the scene's unit) is the same size at both viewports, so the headset's
// width on screen scales with the fit's scale; e2e/hero.spec.js measures the
// drawn lines too.
describe("the head-and-shoulders fit", () => {
  it.each([[1440], [390]])("at %i px wide the headset is at least 1.35× the first cut's", (w) => {
    expect(fitFor(w).scale / FIRST_CUT_SCALE).toBeGreaterThanOrEqual(1.35);
    expect(fitFor(w).scale / FIRST_CUT_SCALE).toBeLessThanOrEqual(1.45);
  });
  it("still sits on the head: centred, a little below the stage's middle", () => {
    for (const fit of Object.values(HEADSET_FIT)) {
      expect(Math.abs(fit.position[0])).toBeLessThan(0.02);
      expect(fit.position[1]).toBeLessThan(0);
      expect(fit.position[1]).toBeGreaterThan(-0.1);
    }
  });
});

describe("VISOR_FIT", () => {
  // The model's own visor (scripts/build-headset.mjs), from the GLB's POSITION
  // bounds: VISOR_FIT grows it about its own eye-line height.
  const visorBounds = () => {
    const buf = readFileSync(fileURLToPath(new URL("../../public/models/headset.glb", import.meta.url)));
    const json = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
    const node = json.nodes.find((n) => n.name === "visor");
    const acc = json.accessors[json.meshes[node.mesh].primitives[0].attributes.POSITION];
    return { min: acc.min, max: acc.max };
  };
  it("is 1.2× the model's visor", () => expect(VISOR_FIT.scale).toBe(1.2));
  it("grows about the visor's own centre line, so it stays over the eyes", () => {
    const { min, max } = visorBounds();
    expect(VISOR_FIT.about[0]).toBe(0);
    expect(VISOR_FIT.about[2]).toBe(0);
    expect(Math.abs(VISOR_FIT.about[1] - (min[1] + max[1]) / 2)).toBeLessThan(0.002);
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
  it("reads ?still=1, ?trail=1 and ?ghost=0 in development", () => {
    expect(sceneFlags("?still=1", true)).toEqual({ still: true, trail: false, ghost: true });
    expect(sceneFlags("?trail=1", true)).toEqual({ still: false, trail: true, ghost: true });
    expect(sceneFlags("?ghost=0", true)).toEqual({ still: false, trail: false, ghost: false });
    expect(sceneFlags("", true)).toEqual({ still: false, trail: false, ghost: true });
  });
  it("keeps the trail empty in the still", () => expect(sceneFlags("?still=1&trail=1", true).trail).toBe(false));
  it("ignores them all in production", () => expect(sceneFlags("?still=1&trail=1&ghost=0", false)).toEqual({ still: false, trail: false, ghost: true }));
});

describe("stillFailsafeMs", () => {
  it("is the end of the arrival's draw plus a 1 s grace", () => {
    expect(STILL_GRACE_S).toBe(1);
    expect(stillFailsafeMs()).toBe(Math.round((ARRIVAL.draw[1] + STILL_GRACE_S) * 1000));
    expect(stillFailsafeMs()).toBe(2600);
  });
});
