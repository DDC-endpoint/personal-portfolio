import { describe, it, expect } from "vitest";
import { WIPE, lineTiming, wipeState, wipeText } from "../../lib/wipe.js";

describe("lineTiming", () => {
  it("staggers each line and crosses at charMs per character", () => {
    const t = lineTiming([10, 4]);
    expect(t[0]).toEqual({ startMs: 0, endMs: 10 * WIPE.charMs });
    expect(t[1].startMs).toBe(120);
    expect(t[1].endMs).toBe(120 + 4 * WIPE.charMs);
  });

  it("has no noise-resolve tail: the wipe is the block's crossing", () => {
    expect(WIPE).toEqual({ charMs: 22, lineStaggerMs: 120 });
  });
});

describe("custom opts", () => {
  const opts = { charMs: 10, lineStaggerMs: 50 };

  it("lineTiming honours opts", () => {
    expect(lineTiming([5, 3], opts)).toEqual([
      { startMs: 0, endMs: 50 },
      { startMs: 50, endMs: 80 },
    ]);
  });

  it("wipeState honours opts", () => {
    expect(wipeState(5, 30, opts)).toEqual({ block: 3, revealed: 3 });
  });
});

describe("wipeState", () => {
  it("reveals nothing at t=0", () => {
    expect(wipeState(10, 0)).toEqual({ block: 0, revealed: 0 });
  });

  it("reveals every character once the block has crossed the line", () => {
    expect(wipeState(10, 220).revealed).toBe(10);
  });

  it("keeps revealed <= len at every time", () => {
    for (let t = -50; t <= 800; t += 7) {
      const s = wipeState(10, t);
      expect(s.revealed).toBeLessThanOrEqual(10);
      expect(s.revealed).toBeGreaterThanOrEqual(0);
      expect(s.block).toBeLessThanOrEqual(10);
    }
  });

  it("moves the block fractionally and clamps it to the line", () => {
    expect(wipeState(10, 11).block).toBeCloseTo(0.5);
    expect(wipeState(10, 5000).block).toBe(10);
  });

  it("handles an empty line", () => {
    expect(wipeState(0, 100)).toEqual({ block: 0, revealed: 0 });
  });
});

describe("wipeText", () => {
  it("returns the real text once fully revealed", () => {
    expect(wipeText("ab cd", { revealed: 5, block: 5 })).toBe("ab cd");
  });

  it("is only the real characters the block has passed, never noise", () => {
    expect(wipeText("abcdef", { revealed: 3, block: 3 })).toBe("abc");
    for (let r = 0; r <= 6; r++) {
      const out = wipeText("abcdef", { revealed: r, block: r });
      expect("abcdef".startsWith(out)).toBe(true);
    }
  });

  it("never outruns the text when revealed exceeds its length", () => {
    expect(wipeText("ab", { revealed: 5, block: 5 })).toBe("ab");
  });
});
