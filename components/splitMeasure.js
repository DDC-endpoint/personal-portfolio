import { Children, isValidElement } from "react";

// Line splitting shared by SplitLines and WipeLines: children → words, and
// rendered word spans → real wrapped lines.

// Flattens children into a stream of { text, className } pieces. Only strings
// and (nested) <span>s are supported — anything else aborts to the fallback.
function flatten(children, inherited, out) {
  for (const child of Children.toArray(children)) {
    if (child === null || child === false) continue;
    if (typeof child === "string" || typeof child === "number") {
      out.push({ text: String(child), className: inherited });
    } else if (isValidElement(child) && child.type === "span") {
      const cls = [inherited, child.props.className || ""].filter(Boolean).join(" ");
      if (!flatten(child.props.children, cls, out)) return false;
    } else {
      return false;
    }
  }
  return true;
}

// Groups the flat stream into whitespace-separated "words". A word can span
// styled boundaries (e.g. <span class="italic">talk</span> followed by ".")
// — those parts stay glued in one non-breaking group so punctuation never
// wraps onto its own line. Returns null when the children can't be split.
export function tokenize(children) {
  const stream = [];
  if (!flatten(children, "", stream)) return null;
  const words = [];
  let current = [];
  for (const piece of stream) {
    for (const seg of piece.text.split(/(\s+)/)) {
      if (!seg) continue;
      if (/^\s+$/.test(seg)) {
        if (current.length) {
          words.push(current);
          current = [];
        }
      } else {
        current.push({ text: seg, className: piece.className });
      }
    }
  }
  if (current.length) words.push(current);
  return words.length ? words : null;
}

// The words as one string, single-spaced.
export const wordsText = (words) => words.map((w) => w.map((p) => p.text).join("")).join(" ");

// Groups rendered word spans into lines by their offsetTop (one batched
// read): a new line starts wherever a word sits more than 2px lower or
// higher than the line's first word. Returns arrays of word indices.
export function groupLines(spans) {
  const groups = [];
  let lastTop = null;
  Array.from(spans).forEach((s, idx) => {
    const top = s.offsetTop;
    if (lastTop === null || Math.abs(top - lastTop) > 2) {
      groups.push([]);
      lastTop = top;
    }
    groups[groups.length - 1].push(idx);
  });
  return groups;
}
