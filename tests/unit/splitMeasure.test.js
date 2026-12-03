import { describe, it, expect } from "vitest";
import { createElement as h } from "react";
import { groupLines, tokenize, wordsText } from "../../components/splitMeasure.js";

describe("tokenize", () => {
  it("splits on whitespace and glues styled parts into one word", () => {
    const words = tokenize(["Feel ", h("span", { className: "italic" }, "alive"), ". Now"]);
    expect(words).toEqual([
      [{ text: "Feel", className: "" }],
      [{ text: "alive", className: "italic" }, { text: ".", className: "" }],
      [{ text: "Now", className: "" }],
    ]);
    expect(wordsText(words)).toBe("Feel alive. Now");
  });

  it("returns null for children it can't split", () => {
    expect(tokenize(["a ", h("a", { href: "/" }, "link")])).toBeNull();
    expect(tokenize("   ")).toBeNull();
  });
});

describe("groupLines", () => {
  it("starts a new line where a word sits more than 2px off the line's top", () => {
    const spans = [0, 1, 2, 60, 61, 120].map((offsetTop) => ({ offsetTop }));
    expect(groupLines(spans)).toEqual([[0, 1, 2], [3, 4], [5]]);
    expect(groupLines([])).toEqual([]);
  });
});
