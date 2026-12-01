import { describe, it, expect } from "vitest";
import { FRAMES } from "../../lib/lens.js";
import {
  COLLAGE,
  cameraDistance,
  curveLayout,
  curvePose,
  developAt,
  focusMix,
  progressForFrame,
  projectFrame,
  stripOffset,
  turnFade,
  viewCos,
} from "../../lib/collage.js";

// § 07 Lens, the strip on a curve (revisions R7): lib/collage.js.

describe("curveLayout", () => {
  it("places every frame, in reading order, one pitch apart along the strip", () => {
    const l = curveLayout(FRAMES);
    expect(l.map((f) => f.n)).toEqual(FRAMES.map((f) => f.n));
    for (let i = 1; i < l.length; i++) expect(l[i].s - l[i - 1].s).toBeCloseTo(COLLAGE.pitch, 9);
    expect(l[0].s).toBe(0); // offset 0: the first frame centred
  });

  it("is deterministic", () => {
    expect(curveLayout(FRAMES, 3.3)).toEqual(curveLayout(FRAMES, 3.3));
  });

  it("puts z = f(|x|): nearest at the centre, deeper toward either edge (monotonic)", () => {
    // Offset to the middle, so frames sit on both sides of the centre.
    const l = curveLayout(FRAMES, stripOffset(0.37, FRAMES.length));
    const byX = [...l].sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
    for (let i = 1; i < byX.length; i++) {
      expect(Math.abs(byX[i].x)).toBeGreaterThan(Math.abs(byX[i - 1].x));
      expect(byX[i].z).toBeLessThan(byX[i - 1].z);
    }
    // Symmetric: the same |x| gives the same z on either side.
    const a = curvePose(2.1);
    const b = curvePose(-2.1);
    expect(a.x).toBeCloseTo(-b.x, 9);
    expect(a.z).toBeCloseTo(b.z, 9);
    expect(a.rotY).toBeCloseTo(-b.rotY, 9);
  });

  it("is shallow: the centre frame sits at z 0, facing the camera, and its neighbours turn only a little", () => {
    const c = curvePose(0);
    expect(c.x).toBe(0);
    expect(c.z).toBe(0);
    expect(c.rotY).toBe(0);
    const n = curvePose(COLLAGE.pitch);
    expect(n.rotY).toBeGreaterThan(0);
    expect(n.rotY).toBeLessThan((25 * Math.PI) / 180);
    // Frames turn to follow the curve: further round, further turned.
    expect(curvePose(2 * COLLAGE.pitch).rotY).toBeGreaterThan(n.rotY);
  });

  it("keeps the curve as frames leave: they never come forward again", () => {
    let prev = curvePose(0).z;
    for (let s = 0.25; s < 9; s += 0.25) {
      const z = curvePose(s).z;
      expect(z).toBeLessThan(prev);
      prev = z;
    }
  });
});

describe("stripOffset", () => {
  it("moves from the first frame centred to the last frame centred", () => {
    const n = FRAMES.length;
    expect(stripOffset(0, n)).toBe(0);
    const end = stripOffset(1, n);
    const last = curveLayout(FRAMES, end).at(-1);
    expect(last.s).toBeCloseTo(0, 9);
    expect(last.x).toBeCloseTo(0, 9);
    expect(curveLayout(FRAMES, 0)[0].x).toBe(0);
  });
  it("only moves one way, and clamps", () => {
    let prev = -1;
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const o = stripOffset(p, 10);
      expect(o).toBeGreaterThan(prev);
      prev = o;
    }
    expect(stripOffset(-1, 10)).toBe(0);
    expect(stripOffset(2, 10)).toBe(stripOffset(1, 10));
    expect(stripOffset(NaN, 10)).toBe(0);
    expect(stripOffset(0.5, 1)).toBe(0);
  });
});

describe("progressForFrame", () => {
  it("is the progress that centres frame i", () => {
    for (let i = 0; i < FRAMES.length; i++) {
      const p = progressForFrame(i, FRAMES.length);
      expect(curveLayout(FRAMES, stripOffset(p, FRAMES.length))[i].s).toBeCloseTo(0, 9);
    }
    expect(progressForFrame(0, 1)).toBe(0);
  });
});

describe("focusMix", () => {
  it("is sharp near the centre and soft toward the edges, on both sides", () => {
    expect(focusMix(0)).toBe(0);
    expect(focusMix(COLLAGE.pitch)).toBe(0);
    expect(focusMix(-COLLAGE.pitch)).toBe(0);
    expect(focusMix(COLLAGE.soft)).toBe(1);
    expect(focusMix(-COLLAGE.soft)).toBe(1);
    const mid = focusMix((COLLAGE.sharp + COLLAGE.soft) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(focusMix(NaN)).toBe(0);
  });
});

describe("developAt", () => {
  it("is dots far to the right, the photo at the centre, and stays developed once passed", () => {
    expect(developAt(COLLAGE.developFar + 1)).toBe(0);
    expect(developAt(0)).toBe(1);
    expect(developAt(-5)).toBe(1); // passed: stays in colour, as the grid's tiles above the screen
    const mid = developAt((COLLAGE.developNear + COLLAGE.developFar) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(developAt(NaN)).toBe(0);
  });
});

describe("cameraDistance", () => {
  const tan = Math.tan((COLLAGE.fov * Math.PI) / 360);
  it("frames the centre frame at its share of the height on a wide screen", () => {
    const d = cameraDistance({ width: 1440, height: 900 });
    expect((COLLAGE.aspect * COLLAGE.w) / (2 * d * tan)).toBeCloseTo(COLLAGE.frameShare.height, 6);
  });
  it("backs off on a tall screen so the frame keeps to its share of the width", () => {
    const d = cameraDistance({ width: 820, height: 1180 });
    expect(COLLAGE.w / (2 * d * tan * (820 / 1180))).toBeCloseTo(COLLAGE.frameShare.width, 6);
  });
  it("survives an empty view", () => {
    expect(Number.isFinite(cameraDistance({ width: 0, height: 0 }))).toBe(true);
  });
});

describe("projectFrame", () => {
  const view = { width: 1440, height: 900 };
  it("centres the centre frame, 3:4, at its share of the height", () => {
    const [f] = curveLayout(FRAMES, 0);
    const r = projectFrame(f, view);
    expect(r.left + r.width / 2).toBeCloseTo(720, 6);
    expect(r.top + r.height / 2).toBeCloseTo(450, 6);
    expect(r.height / r.width).toBeCloseTo(4 / 3, 6);
    expect(r.height / 900).toBeCloseTo(COLLAGE.frameShare.height, 6);
    expect(r.visible).toBe(true);
  });
  it("draws the centre frame larger than an edge frame", () => {
    const l = curveLayout(FRAMES, stripOffset(4 / 9, FRAMES.length)); // frame 05 centred
    const rects = l.map((f) => projectFrame(f, view));
    const centre = rects.reduce((a, b, i) => (Math.abs(l[i].s) < Math.abs(l[rects.indexOf(a)].s) ? b : a));
    const shown = rects.filter((r) => r.visible);
    expect(shown.length).toBeGreaterThanOrEqual(3);
    for (const r of shown) if (r !== centre) expect(r.height).toBeLessThan(centre.height);
  });
  it("keeps frames side by side, in order, without overlapping", () => {
    const l = curveLayout(FRAMES, stripOffset(0.37, FRAMES.length));
    const shown = l.map((f) => projectFrame(f, view)).filter((r) => r.visible);
    for (let i = 1; i < shown.length; i++) expect(shown[i].left).toBeGreaterThan(shown[i - 1].left + shown[i - 1].width);
  });
  it("hides a frame off the screen, or turned too far round the curve", () => {
    const l = curveLayout(FRAMES, 0);
    expect(projectFrame(l[9], view).visible).toBe(false);
    expect(projectFrame({ ...curvePose(40), w: 1 }, view).visible).toBe(false);
  });
  it("returns a hidden frame for an empty view", () => {
    expect(projectFrame(curveLayout(FRAMES, 0)[0], { width: 0, height: 0 }).visible).toBe(false);
  });
});

// Frames turned past the point where the plane is seen edge-on, or from
// behind (the scene draws front faces only), must not keep a box on screen:
// visible from a screen aspect of about 1.8 up (R7 review).
describe("frames turned away from the camera", () => {
  const R = COLLAGE.radius;
  it("viewCos is 1 facing the camera, and 0 exactly where (D + R)·cos(rotY) = R", () => {
    const D = cameraDistance({ width: 1920, height: 955 });
    expect(viewCos(0, D)).toBeCloseTo(1, 9);
    expect(viewCos(Math.acos(R / (D + R)), D)).toBeCloseTo(0, 9);
    expect(viewCos(Math.acos(R / (D + R)) + 0.05, D)).toBeLessThan(0);
    expect(turnFade(0, D)).toBe(1);
    expect(turnFade(Math.acos(R / (D + R)), D)).toBe(0);
  });
  for (const view of [{ width: 1920, height: 955 }, { width: 2560, height: 1080 }]) {
    it(`never keeps a sliver at ${view.width}×${view.height}, anywhere along the strip`, () => {
      const D = cameraDistance(view);
      for (let p = 0; p <= 1.00001; p += 0.005) {
        for (const f of curveLayout(FRAMES, stripOffset(p, FRAMES.length))) {
          const r = projectFrame(f, view);
          if (!r.visible) continue;
          expect((D + R) * Math.cos(f.rotY), `${f.n} at ${p}`).toBeGreaterThan(R);
          expect(viewCos(f.rotY, D)).toBeGreaterThan(COLLAGE.fadeTo);
          expect(r.width, `${f.n} at ${p}`).toBeGreaterThan(30);
          expect(r.fade).toBeGreaterThan(0);
        }
      }
    });
    it(`hides the frames the review found edge-on at ${view.width}×${view.height}`, () => {
      for (const s of [4.2, 4.8, 5.4, 5.8]) expect(projectFrame({ ...curvePose(s), y: 0, w: 1 }, view).visible).toBe(false);
    });
  }
});
