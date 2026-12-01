import { describe, it, expect } from "vitest";
import { TRAIL, stampsBetween, radiusForSpeed, fade, ghostPoint } from "../../lib/trail.js";

const box = { x: 0, y: 0, w: 640, h: 800 };

describe("trail", () => {
  it("TRAIL holds the design's numbers", () => {
    expect(TRAIL).toEqual({ lifeS: 0.5, minR: 28, maxR: 90, restR: 70, spacingPx: 8, loopS: 4.5, mistAlpha: 0.08 });
  });

  it("stampsBetween ends at b, with no gap over the spacing", () => {
    const pts = stampsBetween({ x: 0, y: 0 }, { x: 20, y: 0 }, 8);
    expect(pts[pts.length - 1]).toEqual({ x: 20, y: 0 });
    let prev = { x: 0, y: 0 };
    for (const p of pts) {
      expect(Math.hypot(p.x - prev.x, p.y - prev.y)).toBeLessThanOrEqual(8 + 1e-9);
      prev = p;
    }
    expect(stampsBetween({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual([{ x: 5, y: 5 }]);
  });

  it("radiusForSpeed is clamped and rises with speed", () => {
    expect(radiusForSpeed(0)).toBe(28);
    expect(radiusForSpeed(1e6)).toBe(90);
    expect(radiusForSpeed(800)).toBeGreaterThan(radiusForSpeed(200));
    expect(radiusForSpeed(-5)).toBe(28);
  });

  it("fade runs 1 to 0 over the life", () => {
    expect(fade(0)).toBe(1);
    expect(fade(0.5)).toBe(0);
    expect(fade(9)).toBe(0);
    expect(fade(0.25)).toBeGreaterThan(0);
    expect(fade(0.25)).toBeLessThan(1);
  });

  it("ghostPoint never rests and loops with no seam", () => {
    for (let t = -2; t < 10; t += 0.05) {
      const p = ghostPoint(t, box);
      expect(p).not.toBeNull();
      // Always on the headset's box.
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(box.w);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(box.h);
    }
    const a = ghostPoint(1.2, box), b = ghostPoint(1.2 + TRAIL.loopS, box);
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
    // The lap's end meets its start: no jump across the seam.
    const end = ghostPoint(TRAIL.loopS - 1e-6, box), start = ghostPoint(0, box);
    expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(1);
    // An even pace: no frame's step is longer than the usual one (a step
    // that cuts a corner is shorter, never longer).
    const steps = [];
    for (let t = 0; t < TRAIL.loopS; t += 1 / 60) {
      const p = ghostPoint(t, box), q = ghostPoint(t + 1 / 60, box);
      steps.push(Math.hypot(q.x - p.x, q.y - p.y));
    }
    const usual = [...steps].sort((x, y) => x - y)[steps.length >> 1];
    expect(Math.max(...steps)).toBeLessThan(usual * 1.02);
  });

  it("ghostPoint covers the whole headset, top to bottom and side to side", () => {
    const ys = [], xs = [];
    for (let t = 0; t < TRAIL.loopS; t += 0.02) {
      const p = ghostPoint(t, box);
      xs.push(p.x / box.w);
      ys.push(p.y / box.h);
    }
    expect(Math.min(...ys)).toBeLessThan(0.1);
    expect(Math.max(...ys)).toBeGreaterThan(0.9);
    expect(Math.min(...xs)).toBeLessThan(0.15);
    expect(Math.max(...xs)).toBeGreaterThan(0.85);
  });

  it("ghostPoint is in the box's own frame", () => {
    const p = ghostPoint(1, box), q = ghostPoint(1, { ...box, x: 100, y: 50 });
    expect(q.x - p.x).toBeCloseTo(100, 6);
    expect(q.y - p.y).toBeCloseTo(50, 6);
  });
});
