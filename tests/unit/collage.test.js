import { describe, it, expect } from "vitest";
import { FRAMES } from "../../lib/lens.js";
import {
  COLLAGE,
  PHONE_PICKS,
  collageLayout,
  cameraZ,
  focusMix,
  developAt,
  progressForFrame,
  projectFrame,
} from "../../lib/collage.js";

describe("collageLayout", () => {
  it("places all ten frames on desktop", () => {
    expect(collageLayout(FRAMES, { mobile: false })).toHaveLength(10);
  });
  it("places only the phone picks on mobile, in order", () => {
    const l = collageLayout(FRAMES, { mobile: true });
    expect(l).toHaveLength(6);
    expect(l.map((f) => f.n)).toEqual(PHONE_PICKS);
    expect(PHONE_PICKS).toEqual(["01", "04", "05", "07", "09", "10"]);
  });
  it("is deterministic", () => {
    expect(collageLayout(FRAMES, { mobile: false })).toEqual(collageLayout(FRAMES, { mobile: false }));
    expect(collageLayout(FRAMES, { mobile: true })).toEqual(collageLayout(FRAMES, { mobile: true }));
  });
  it("spreads the depths over [-12, -2], nearest first", () => {
    for (const mobile of [false, true]) {
      const l = collageLayout(FRAMES, { mobile });
      for (const f of l) {
        expect(f.z).toBeGreaterThanOrEqual(-12);
        expect(f.z).toBeLessThanOrEqual(-2);
      }
      for (let i = 1; i < l.length; i++) expect(l[i].z).toBeLessThan(l[i - 1].z);
    }
  });
  it("makes the hero frames wider", () => {
    const l = collageLayout(FRAMES, { mobile: false });
    const hero = l.find((f) => f.n === "01").w;
    const single = l.find((f) => f.n === "02").w;
    expect(hero).toBeGreaterThan(single);
  });
  it("spreads the phone frames vertically, alternating up and down", () => {
    const l = collageLayout(FRAMES, { mobile: true });
    for (let i = 1; i < l.length; i++) expect(Math.sign(l[i].y)).toBe(-Math.sign(l[i - 1].y));
    for (const f of l) expect(Math.abs(f.y)).toBeGreaterThan(Math.abs(f.x));
  });
});

describe("cameraZ", () => {
  const layout = collageLayout(FRAMES, { mobile: false });
  const far = Math.min(...layout.map((f) => f.z));
  it("starts at 0 and ends just past the farthest frame", () => {
    expect(cameraZ(0, layout)).toBe(0);
    expect(cameraZ(1, layout)).toBeLessThan(far);
    expect(cameraZ(1, layout)).toBeGreaterThan(far - 1.5);
  });
  it("only moves forward", () => {
    let prev = cameraZ(0, layout);
    for (let p = 0.05; p <= 1; p += 0.05) {
      const z = cameraZ(p, layout);
      expect(z).toBeLessThanOrEqual(prev);
      prev = z;
    }
  });
  it("clamps progress and survives NaN", () => {
    expect(cameraZ(-1, layout)).toBe(0);
    expect(cameraZ(2, layout)).toBe(cameraZ(1, layout));
    expect(cameraZ(NaN, layout)).toBe(0);
  });
});

describe("progressForFrame", () => {
  it("is the progress that puts the camera at the focus distance in front of the frame", () => {
    const layout = collageLayout(FRAMES, { mobile: false });
    for (const f of layout) {
      const p = progressForFrame(f, layout);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      if (p > 0) expect(cameraZ(p, layout) - f.z).toBeCloseTo(COLLAGE.viewDistance, 5);
    }
  });
});

describe("focusMix", () => {
  it("is sharp within 2 units and fully soft at 8", () => {
    expect(focusMix(1)).toBe(0);
    expect(focusMix(2)).toBe(0);
    expect(focusMix(8)).toBe(1);
    expect(focusMix(20)).toBe(1);
    const mid = focusMix(5);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
  it("treats NaN as sharp", () => {
    expect(focusMix(NaN)).toBe(0);
  });
});

describe("developAt", () => {
  it("is dots far away and the photo up close", () => {
    expect(developAt(10)).toBe(0);
    expect(developAt(1)).toBe(1);
    expect(developAt(3.5)).toBeGreaterThan(0);
    expect(developAt(3.5)).toBeLessThan(1);
    expect(developAt(NaN)).toBe(0);
  });
});

describe("projectFrame", () => {
  const view = { width: 1440, height: 900 };
  it("centres a frame straight ahead", () => {
    const r = projectFrame({ x: 0, y: 0, z: -4, w: 1 }, 0, view);
    expect(r.left + r.width / 2).toBeCloseTo(720);
    expect(r.top + r.height / 2).toBeCloseTo(450);
    expect(r.height / r.width).toBeCloseTo(4 / 3);
    expect(r.distance).toBeCloseTo(4);
    expect(r.visible).toBe(true);
  });
  it("grows a frame as the camera nears it and drifts it outwards", () => {
    const f = { x: 1, y: 0, z: -6, w: 0.6 };
    const far = projectFrame(f, 0, view);
    const near = projectFrame(f, -4, view);
    expect(near.width).toBeGreaterThan(far.width);
    expect(near.left).toBeGreaterThan(far.left);
  });
  it("hides a frame the camera has passed", () => {
    expect(projectFrame({ x: 0, y: 0, z: -4, w: 1 }, -4.5, view).visible).toBe(false);
  });
  it("hides a frame off to the side", () => {
    expect(projectFrame({ x: 5, y: 0, z: -2, w: 0.6 }, 0, view).visible).toBe(false);
  });
  it("returns a hidden frame for an empty view", () => {
    expect(projectFrame({ x: 0, y: 0, z: -4, w: 1 }, 0, { width: 0, height: 0 }).visible).toBe(false);
  });
});
