import { describe, it, expect } from "vitest";
import { WIPE, lineTiming, wipeState, wipeText } from "../../lib/wipe.js";
import { NOISE } from "../../lib/decode.js";

describe("lineTiming", () => {
  it("staggers each line and crosses at charMs per character", () => {
    const t = lineTiming([10, 4]);
    expect(t[0]).toEqual({ startMs: 0, endMs: 10 * WIPE.charMs });
    expect(t[1].startMs).toBe(120);
    expect(t[1].endMs).toBe(120 + 4 * WIPE.charMs);
  });
});

describe("custom opts", () => {
  const opts = { charMs: 10, resolveMs: 100, lineStaggerMs: 50 };

  it("lineTiming honours opts", () => {
    expect(lineTiming([5, 3], opts)).toEqual([
      { startMs: 0, endMs: 50 },
      { startMs: 50, endMs: 80 },
    ]);
  });

  it("wipeState honours opts", () => {
    expect(wipeState(5, 30, opts)).toEqual({ block: 3, revealed: 3, resolved: 0 });
    expect(wipeState(5, 150, opts).resolved).toBe(5);
    expect(wipeState(5, 149, opts).resolved).toBe(4);
  });
});

describe("line end", () => {
  it("last character resolves at endMs + resolveMs, not endMs", () => {
    const len = 7;
    const { endMs } = lineTiming([len])[0];
    expect(wipeState(len, endMs + WIPE.resolveMs).resolved).toBe(len);
    expect(wipeState(len, endMs + WIPE.resolveMs - 1).resolved).toBeLessThan(len);
    expect(wipeState(len, endMs).resolved).toBeLessThan(len);
  });
});

describe("wipeState", () => {
  it("reveals nothing at t=0", () => {
    expect(wipeState(10, 0)).toEqual({ block: 0, revealed: 0, resolved: 0 });
  });

  it("reveals every character once the block has crossed the line", () => {
    expect(wipeState(10, 220).revealed).toBe(10);
  });

  it("resolves every character resolveMs after the block crosses", () => {
    expect(wipeState(10, 220 + 300).resolved).toBe(10);
    expect(wipeState(10, 220 + 299).resolved).toBeLessThan(10);
  });

  it("keeps resolved <= revealed <= len at every time", () => {
    for (let t = -50; t <= 800; t += 7) {
      const s = wipeState(10, t);
      expect(s.resolved).toBeLessThanOrEqual(s.revealed);
      expect(s.revealed).toBeLessThanOrEqual(10);
      expect(s.resolved).toBeGreaterThanOrEqual(0);
      expect(s.block).toBeLessThanOrEqual(10);
    }
  });

  it("moves the block fractionally and clamps it to the line", () => {
    expect(wipeState(10, 11).block).toBeCloseTo(0.5);
    expect(wipeState(10, 5000).block).toBe(10);
  });

  it("handles an empty line", () => {
    expect(wipeState(0, 100)).toEqual({ block: 0, revealed: 0, resolved: 0 });
  });
});

describe("wipeText", () => {
  it("returns the real text when fully resolved", () => {
    expect(wipeText("ab cd", { revealed: 5, resolved: 5, block: 5 })).toBe("ab cd");
  });

  it("shows noise for unresolved characters but keeps whitespace", () => {
    const out = wipeText("ab cd", { revealed: 5, resolved: 0, block: 5 });
    expect(out).toHaveLength(5);
    expect(out[2]).toBe(" ");
    for (const i of [0, 1, 3, 4]) expect(NOISE).toContain(out[i]);
  });

  it("is only as long as revealed", () => {
    expect(wipeText("abcdef", { revealed: 3, resolved: 1, block: 3 })).toHaveLength(3);
    expect(wipeText("abcdef", { revealed: 3, resolved: 1, block: 3 })[0]).toBe("a");
  });
});

describe("wipeText edge cases", () => {
  it("never outruns the text when revealed exceeds its length", () => {
    expect(wipeText("ab", { revealed: 5, resolved: 5, block: 5 })).toBe("ab");
    expect(wipeText("ab", { revealed: 5, resolved: 0, block: 5 })).toHaveLength(2);
  });

  it("uses the injected rand for noise", () => {
    expect(wipeText("abc", { revealed: 3, resolved: 1, block: 3 }, () => 0)).toBe(
      "a" + NOISE[0] + NOISE[0],
    );
  });
});
