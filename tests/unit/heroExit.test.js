import { describe, it, expect } from "vitest";
import { CARD_CROP, EXIT, cardPose, exitAt, exitProgress, layerAt, strokeDraw } from "../../lib/heroExit.js";

describe("exitAt", () => {
  it("is the hero at rest at p 0", () => {
    expect(exitAt(0)).toEqual({ hud: 1, draw: 1, nameY: 0, move: 0, card: 0, sign: 0, out: false });
  });
  it("has the HUD gone by p 0.1", () => {
    expect(exitAt(0.1).hud).toBe(0);
    expect(exitAt(0.05).hud).toBeCloseTo(0.5);
  });
  it("draws the headset down before the photo starts to move", () => {
    expect(exitAt(EXIT.draw[1]).draw).toBe(0);
    expect(EXIT.draw[1]).toBeLessThanOrEqual(EXIT.move[0]);
    expect(exitAt(EXIT.move[0]).move).toBe(0);
  });
  it("sinks the name over 0.1 to 0.45", () => {
    expect(exitAt(0.1).nameY).toBe(0);
    expect(exitAt(0.45).nameY).toBe(1);
  });
  it("lands the photo, with its card and the whole signature, before the end", () => {
    const e = exitAt(0.97);
    expect(e).toMatchObject({ move: 1, card: 1, sign: 1, out: true });
    expect(exitAt(1)).toEqual(e);
  });
  it("eases the move in and out (slow at both ends)", () => {
    const [a, b] = EXIT.move;
    const at = (f) => exitAt(a + (b - a) * f).move;
    expect(at(0.5)).toBeGreaterThan(0.4);
    expect(at(0.5)).toBeLessThan(0.8);
    expect(at(0.1)).toBeLessThan(0.1);
    expect(at(0.9)).toBeGreaterThan(0.9);
  });
  it("draws the signature over the move's second half, linearly with the scroll", () => {
    const [a, b] = EXIT.sign;
    expect(a).toBeGreaterThan(EXIT.move[0]);
    expect(exitAt(a).sign).toBe(0);
    expect(exitAt((a + b) / 2).sign).toBeCloseTo(0.5);
    expect(exitAt(b).sign).toBe(1);
  });
  it("is out as soon as the photo moves", () => {
    expect(exitAt(EXIT.move[0]).out).toBe(false);
    expect(exitAt(EXIT.move[0] + 0.01).out).toBe(true);
  });
  it("is monotonic over 0..1, so scrolling back up reverses every part", () => {
    let prev = exitAt(0);
    for (let p = 0.005; p <= 1.0001; p += 0.005) {
      const e = exitAt(p);
      for (const k of ["nameY", "move", "card", "sign"]) expect(e[k]).toBeGreaterThanOrEqual(prev[k]);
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

// The stage's 4:5 box and About's square card, in page px.
const stage = { x: 400, y: 104, w: 640, h: 800 };
const card = { x: 980, y: 1176, w: 430 };

describe("cardPose", () => {
  it("maps the stage's box onto the card's, the photo's crop window on the square", () => {
    const { dx, dy, s } = cardPose(stage, card);
    expect(s).toBeCloseTo(430 / 640);
    expect(dx).toBeCloseTo(980 - 400);
    // The photo's 4:5 box at the card's width, its top CARD_CROP.top above the card.
    expect(dy).toBeCloseTo(1176 - CARD_CROP.top * 430 * 1.25 - 104);
  });
});

describe("layerAt", () => {
  const pose = cardPose(stage, card);
  it("is no transform and no clip at rest", () => {
    expect(layerAt(pose, 0, stage.h)).toEqual({ tx: 0, ty: 0, scale: 1, clipTop: 0, clipBottom: 0, radius: 0 });
  });
  it("lands exactly on the card: a square, the card's size, at its place", () => {
    const l = layerAt(pose, 1, stage.h);
    const top = stage.y + l.ty + l.clipTop * l.scale;
    const bottom = stage.y + l.ty + (stage.h - l.clipBottom) * l.scale;
    const left = stage.x + l.tx;
    const right = left + stage.w * l.scale;
    expect(left).toBeCloseTo(card.x);
    expect(right).toBeCloseTo(card.x + card.w);
    expect(top).toBeCloseTo(card.y);
    expect(bottom).toBeCloseTo(card.y + card.w);
    expect((bottom - top) / (right - left)).toBeCloseTo(1, 2);
  });
  it("crops the 4:5 photo to a square: the crop takes a fifth of its height", () => {
    expect(CARD_CROP.top + CARD_CROP.bottom).toBeCloseTo(0.2);
  });
  it("shrinks and travels steadily as u grows", () => {
    let prev = layerAt(pose, 0, stage.h);
    for (let u = 0.05; u <= 1.0001; u += 0.05) {
      const l = layerAt(pose, u, stage.h);
      expect(l.scale).toBeLessThan(prev.scale);
      expect(l.ty).toBeGreaterThan(prev.ty);
      expect(l.clipTop).toBeGreaterThan(prev.clipTop);
      prev = l;
    }
  });
  it("gives the card's corner radius on screen at the end (local px over the scale)", () => {
    const l = layerAt(pose, 1, stage.h, 6);
    expect(l.radius * l.scale).toBeCloseTo(6);
  });
});

describe("strokeDraw", () => {
  const lens = [100, 300, 100];
  it("draws nothing at 0 and everything at 1", () => {
    expect(strokeDraw(lens, 0)).toEqual([0, 0, 0]);
    expect(strokeDraw(lens, 1)).toEqual([1, 1, 1]);
  });
  it("draws the strokes one after another, each for its share of the length", () => {
    expect(strokeDraw(lens, 0.1)).toEqual([0.5, 0, 0]);
    expect(strokeDraw(lens, 0.2)).toEqual([1, 0, 0]);
    const mid = strokeDraw(lens, 0.5);
    expect(mid[0]).toBe(1);
    expect(mid[1]).toBeCloseTo(0.5);
    expect(mid[2]).toBe(0);
  });
  it("undraws in reverse as t falls", () => {
    const a = strokeDraw(lens, 0.9), b = strokeDraw(lens, 0.7);
    for (let i = 0; i < lens.length; i++) expect(b[i]).toBeLessThanOrEqual(a[i]);
  });
});
