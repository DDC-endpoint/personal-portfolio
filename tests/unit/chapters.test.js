import { describe, it, expect } from "vitest";
import { CHAPTER_RGB, chapterAt, backdropRgb } from "../../lib/chapters.js";

describe("CHAPTER_RGB", () => {
  it("holds the three chapter colours", () => {
    expect(CHAPTER_RGB).toEqual({ ivory: [246, 246, 241], navy: [11, 31, 58], deep: [6, 20, 42] });
  });
});

describe("backdropRgb", () => {
  it("ivory in light is ivory", () => expect(backdropRgb("ivory", false)).toEqual([246, 246, 241]));
  it("navy in light is navy", () => expect(backdropRgb("navy", false)).toEqual([11, 31, 58]));
  it("ivory in dark is navy (the dark base)", () => expect(backdropRgb("ivory", true)).toEqual([11, 31, 58]));
  it("navy in dark is the deep ink", () => expect(backdropRgb("navy", true)).toEqual([6, 20, 42]));
  it("an unknown chapter reads as ivory", () => expect(backdropRgb(undefined, false)).toEqual([246, 246, 241]));
});

describe("chapterAt", () => {
  const sections = [
    { top: 0, bottom: 1000, chapter: "ivory" },
    { top: 1000, bottom: 2500, chapter: "navy" },
    { top: 3000, bottom: 4000, chapter: "ivory" },
    { top: 4000, bottom: 5000, chapter: "navy" },
  ];

  it("is the chapter of the section under the probe", () => {
    expect(chapterAt(sections, 500)).toBe("ivory");
    expect(chapterAt(sections, 1800)).toBe("navy");
    expect(chapterAt(sections, 4500)).toBe("navy");
  });

  it("a boundary belongs to the section starting there", () => {
    expect(chapterAt(sections, 1000)).toBe("navy");
    expect(chapterAt(sections, 4000)).toBe("navy");
    expect(chapterAt(sections, 3000)).toBe("ivory");
  });

  // Ivory is the default: only sections that opt in are navy.
  it("between sections is ivory", () => {
    expect(chapterAt(sections, 2700)).toBe("ivory");
  });

  it("above the first section is ivory", () => {
    expect(chapterAt([{ top: 400, bottom: 900, chapter: "navy" }], 100)).toBe("ivory");
  });

  it("below the last section is ivory", () => {
    expect(chapterAt(sections, 9000)).toBe("ivory");
  });

  it("no sections is ivory", () => {
    expect(chapterAt([], 300)).toBe("ivory");
  });

  it("doesn't depend on the order it's given", () => {
    expect(chapterAt([...sections].reverse(), 1800)).toBe("navy");
    expect(chapterAt([...sections].reverse(), 500)).toBe("ivory");
  });
});
