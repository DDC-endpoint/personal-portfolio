import { describe, it, expect } from "vitest";
import { CARD_RADIUS, EXIT, SIGN_CLEAR, SIGN_MS, exitAt, exitProgress, isLanded, layerAt, strokeTimes } from "../../lib/heroExit.js";

describe("exitAt", () => {
  it("is the hero at rest at p 0", () => {
    expect(exitAt(0)).toEqual({ hud: 1, draw: 1, nameY: 0, move: 0, card: 0, out: false });
  });
  it("has the HUD gone by p 0.1", () => {
    expect(exitAt(0.1).hud).toBe(0);
    expect(exitAt(0.05).hud).toBeCloseTo(0.5);
  });
  it("draws the headset down before the photo starts to shrink", () => {
    expect(exitAt(EXIT.draw[1]).draw).toBe(0);
    expect(EXIT.draw[1]).toBeLessThanOrEqual(EXIT.move[0]);
    expect(exitAt(EXIT.move[0]).move).toBe(0);
  });
  it("sinks the name over 0.1 to 0.45", () => {
    expect(exitAt(0.1).nameY).toBe(0);
    expect(exitAt(0.45).nameY).toBe(1);
  });
  it("lands the photo, with its card's surface, exactly at p 1", () => {
    expect(EXIT.move[1]).toBe(1);
    expect(exitAt(0.99).move).toBeLessThan(1);
    expect(exitAt(1)).toMatchObject({ move: 1, card: 1, out: true });
  });
  it("eases the shrink in and out (slow at both ends)", () => {
    const [a, b] = EXIT.move;
    const at = (f) => exitAt(a + (b - a) * f).move;
    expect(at(0.5)).toBeGreaterThan(0.4);
    expect(at(0.5)).toBeLessThan(0.8);
    expect(at(0.1)).toBeLessThan(0.1);
    expect(at(0.9)).toBeGreaterThan(0.9);
  });
  it("is out as soon as the page leaves the top (the photo is held on screen)", () => {
    expect(exitAt(0).out).toBe(false);
    expect(exitAt(0.01).out).toBe(true);
  });
  it("is monotonic over 0..1, so scrolling back up reverses every part", () => {
    let prev = exitAt(0);
    for (let p = 0.005; p <= 1.0001; p += 0.005) {
      const e = exitAt(p);
      for (const k of ["nameY", "move", "card"]) expect(e[k]).toBeGreaterThanOrEqual(prev[k]);
      for (const k of ["hud", "draw"]) expect(e[k]).toBeLessThanOrEqual(prev[k]);
      prev = e;
    }
  });
  it("clamps outside 0..1", () => {
    expect(exitAt(-1)).toEqual(exitAt(0));
    expect(exitAt(2)).toEqual(exitAt(1));
  });
});

describe("exitProgress", () => {
  it("is the share of the way from the start to the end scroll, clamped", () => {
    expect(exitProgress(410, 0, 820)).toBe(0.5);
    expect(exitProgress(-20, 0, 820)).toBe(0);
    expect(exitProgress(2000, 0, 820)).toBe(1);
    expect(exitProgress(10, 0, 0)).toBe(0);
  });
});

describe("isLanded", () => {
  it("is landed from a pixel short of the end on", () => {
    expect(isLanded(819, 820)).toBe(true);
    expect(isLanded(900, 820)).toBe(true);
    expect(isLanded(818, 820)).toBe(false);
    expect(isLanded(0, 0)).toBe(false);
  });
});

// The stage's 4:5 box in page px, and About's centred 4:5 card on screen
// (viewport px) once it's held. The exit runs from scroll 0 to 820.
const geo = { stage: { x: 400, y: 104, w: 640, h: 800 }, card: { x: 560, y: 270, w: 320 }, start: 0, end: 820 };
// Where the layer shows on screen at scroll y for a layer pose l.
const onScreen = (l, y) => ({
  x: geo.stage.x + l.tx,
  y: geo.stage.y - y + l.ty,
  w: geo.stage.w * l.scale,
  h: geo.stage.h * l.scale,
});

describe("layerAt", () => {
  it("is no transform at rest at the top", () => {
    expect(layerAt(geo, 0, 0)).toEqual({ tx: 0, ty: 0, scale: 1, radius: 0 });
  });
  it("holds the photo where it was on screen while the page scrolls, before it shrinks", () => {
    const s = onScreen(layerAt(geo, 0, 120), 120);
    expect(s.x).toBeCloseTo(400);
    expect(s.y).toBeCloseTo(104);
    expect(s.w).toBeCloseTo(640);
  });
  it("lands exactly on the card: a pure shrink, 4:5, nothing cropped", () => {
    const s = onScreen(layerAt(geo, 1, 820), 820);
    expect(s.x).toBeCloseTo(560);
    expect(s.y).toBeCloseTo(270);
    expect(s.w).toBeCloseTo(320);
    expect(s.h).toBeCloseTo(400);
    expect(s.w / s.h).toBeCloseTo(0.8);
  });
  it("stays at its landing place in the page past the end (the card in About takes over)", () => {
    expect(layerAt(geo, 1, 1500)).toEqual(layerAt(geo, 1, 820));
  });
  it("shrinks steadily as u grows", () => {
    let prev = layerAt(geo, 0, 0);
    for (let u = 0.05; u <= 1.0001; u += 0.05) {
      const l = layerAt(geo, u, 820 * u);
      expect(l.scale).toBeLessThan(prev.scale);
      prev = l;
    }
  });
  it("gives the card's corner radius on screen at the end (local px over the scale)", () => {
    const l = layerAt(geo, 1, 820);
    expect(l.radius * l.scale).toBeCloseTo(CARD_RADIUS);
  });
});

describe("strokeTimes", () => {
  const lens = [100, 300, 100];
  it("draws the strokes one after another, each for its share of the length, in SIGN_MS", () => {
    const t = strokeTimes(lens);
    expect(t).toEqual([
      { delay: 0, duration: SIGN_MS * 0.2 },
      { delay: SIGN_MS * 0.2, duration: SIGN_MS * 0.6 },
      { delay: SIGN_MS * 0.8, duration: SIGN_MS * 0.2 },
    ]);
    const last = t.at(-1);
    expect(last.delay + last.duration).toBeCloseTo(SIGN_MS);
  });
  it("takes about 1.2 s in all", () => {
    expect(SIGN_MS).toBe(1200);
    expect(strokeTimes([5, 7], 1000).reduce((a, s) => a + s.duration, 0)).toBeCloseTo(1000);
  });
  it("clears below half way back up the exit", () => {
    expect(SIGN_CLEAR).toBeGreaterThan(0);
    expect(SIGN_CLEAR).toBeLessThan(1);
  });
});
