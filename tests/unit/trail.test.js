import { describe, it, expect } from "vitest";
import { TRAIL, stampsBetween, radiusForSpeed, fade, ghostPoint } from "../../lib/trail.js";

const box = { x: 0, y: 0, w: 640, h: 800 };

describe("trail", () => {
  it("TRAIL holds the design's numbers", () => {
    expect(TRAIL).toEqual({ lifeS: 0.5, minR: 28, maxR: 90, restR: 70, spacingPx: 8, idleS: 3, swoopS: 2, restS: 5, mistAlpha: 0.08 });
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

  it("ghostPoint rests, then swoops across the box and out", () => {
    expect(ghostPoint(2.5, box)).toBeNull();
    expect(ghostPoint(6.99, box)).toBeNull();
    const p = ghostPoint(0.5, box);
    expect(p.x).toBeGreaterThan(-100);
    expect(p.x).toBeLessThan(box.w + 100);
    expect(p.y).toBeGreaterThan(-100);
    expect(p.y).toBeLessThan(box.h + 100);
    expect(ghostPoint(7.5, box)).toEqual(ghostPoint(0.5, box));
    // Starts on the box, ends off it (over the top).
    expect(ghostPoint(0, box).y).toBeGreaterThan(0);
    expect(ghostPoint(1.999, box).y).toBeLessThan(0);
  });
});
