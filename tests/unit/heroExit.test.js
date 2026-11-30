import { describe, it, expect } from "vitest";
import { EXIT, exitAt, exitProgress } from "../../lib/heroExit.js";

describe("exitAt", () => {
  it("is the hero at rest at p 0", () => {
    const e = exitAt(0);
    expect(e).toMatchObject({ hud: 1, draw: 1, nameY: 0, cover: 0, blockX: 0, fly: 0, fade: 1, handoff: false });
  });
  it("has the HUD gone by p 0.1", () => {
    expect(exitAt(0.1).hud).toBe(0);
    expect(exitAt(0.05).hud).toBeCloseTo(0.5);
  });
  it("draws the headset down over 0.05 to 0.3", () => {
    expect(exitAt(0.05).draw).toBe(1);
    expect(exitAt(0.3).draw).toBe(0);
    expect(exitAt(0.175).draw).toBeCloseTo(0.5);
  });
  it("sinks the name over 0.1 to 0.45", () => {
    expect(exitAt(0.1).nameY).toBe(0);
    expect(exitAt(0.45).nameY).toBe(1);
  });
  it("covers over 0.3 to 0.8, the block on the cover's edge", () => {
    const mid = exitAt(0.55);
    expect(mid.cover).toBeGreaterThan(0);
    expect(mid.cover).toBeLessThan(1);
    expect(exitAt(0.3).cover).toBe(0);
    expect(exitAt(0.8).cover).toBe(1);
    for (let p = 0; p <= 1; p += 0.01) expect(exitAt(p).blockX).toBe(exitAt(p).cover);
  });
  it("hands off from p 0.85", () => {
    expect(exitAt(0.84).handoff).toBe(false);
    expect(exitAt(0.85).handoff).toBe(true);
    expect(exitAt(0.9).handoff).toBe(true);
    expect(EXIT.handoff).toBe(0.85);
  });
  it("flies the block on after the cover, then fades it", () => {
    expect(exitAt(0.8).fly).toBe(0);
    expect(exitAt(0.95).fly).toBe(1);
    expect(exitAt(0.95).fade).toBe(1);
    expect(exitAt(1).fade).toBe(0);
    expect(exitAt(0.7).fly).toBe(0);
  });
  it("is monotonic in cover, hud-down, draw-down and sink over 0..1", () => {
    let prev = exitAt(0);
    for (let p = 0.005; p <= 1.0001; p += 0.005) {
      const e = exitAt(p);
      expect(e.cover).toBeGreaterThanOrEqual(prev.cover);
      expect(e.nameY).toBeGreaterThanOrEqual(prev.nameY);
      expect(e.fly).toBeGreaterThanOrEqual(prev.fly);
      expect(e.hud).toBeLessThanOrEqual(prev.hud);
      expect(e.draw).toBeLessThanOrEqual(prev.draw);
      expect(e.fade).toBeLessThanOrEqual(prev.fade);
      prev = e;
    }
  });
  it("clamps outside 0..1", () => {
    expect(exitAt(-1)).toEqual(exitAt(0));
    expect(exitAt(2)).toEqual(exitAt(1));
  });
});

describe("exitProgress", () => {
  it("is the share of the hero scrolled past, clamped", () => {
    expect(exitProgress(450, 0, 900)).toBe(0.5);
    expect(exitProgress(-20, 0, 900)).toBe(0);
    expect(exitProgress(2000, 0, 900)).toBe(1);
    expect(exitProgress(10, 0, 0)).toBe(0);
  });
});
