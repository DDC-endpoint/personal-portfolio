import { describe, it, expect } from "vitest";
import { FRAMES } from "../../lib/lens.js";
import { VIEWFINDER, counterLabel, frameAt, pinSvh, progressForFrame } from "../../lib/viewfinder.js";

// § 07 Lens, the camera viewfinder (round 2, Q5): lib/viewfinder.js.

const N = FRAMES.length;

describe("frameAt", () => {
  it("gives each frame an equal share of the pin, in order", () => {
    expect(frameAt(0, N)).toBe(0);
    expect(frameAt(0.0999, N)).toBe(0);
    expect(frameAt(0.1, N)).toBe(1);
    expect(frameAt(0.55, N)).toBe(5);
    expect(frameAt(0.9, N)).toBe(9);
  });

  it("holds the last frame to the end of the pin, and clamps outside it", () => {
    expect(frameAt(1, N)).toBe(N - 1);
    expect(frameAt(1.4, N)).toBe(N - 1);
    expect(frameAt(-0.3, N)).toBe(0);
  });

  it("never steps back as the progress grows", () => {
    let last = 0;
    for (let p = 0; p <= 1; p += 0.001) {
      const i = frameAt(p, N);
      expect(i).toBeGreaterThanOrEqual(last);
      expect(i - last).toBeLessThanOrEqual(1);
      last = i;
    }
  });

  it("is safe with bad input", () => {
    expect(frameAt(NaN, N)).toBe(0);
    expect(frameAt(0.5, 0)).toBe(0);
    expect(frameAt(0.5, NaN)).toBe(0);
  });
});

describe("progressForFrame", () => {
  it("lands in the middle of the frame's share, so frameAt reads it back", () => {
    for (let i = 0; i < N; i++) {
      const p = progressForFrame(i, N);
      expect(frameAt(p, N)).toBe(i);
      expect(p).toBeCloseTo((i + 0.5) / N, 9);
    }
  });

  it("clamps to the frames there are", () => {
    expect(progressForFrame(-2, N)).toBe(progressForFrame(0, N));
    expect(progressForFrame(40, N)).toBe(progressForFrame(N - 1, N));
    expect(progressForFrame(3, 0)).toBe(0);
  });
});

describe("pinSvh", () => {
  it("is one step of scroll per frame", () => {
    expect(pinSvh(N)).toBe(N * VIEWFINDER.stepSvh);
    expect(pinSvh(0)).toBe(0);
    expect(pinSvh(NaN)).toBe(0);
  });
});

describe("counterLabel", () => {
  it("reads NN / NN", () => {
    expect(counterLabel(0, N)).toBe("01 / 10");
    expect(counterLabel(9, N)).toBe("10 / 10");
  });
});

describe("VIEWFINDER", () => {
  it("keeps the photo to at most 60% of the viewport's height (spec § 4)", () => {
    expect(VIEWFINDER.maxPhotoShare).toBeLessThanOrEqual(0.6);
  });

  it("blinks quickly: the whole shutter under a quarter of a second", () => {
    expect(VIEWFINDER.blinkCloseMs + VIEWFINDER.blinkOpenMs).toBeLessThan(250);
  });
});
