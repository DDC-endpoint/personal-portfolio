// Cursor wipe — timing for the V5 heading reveal. An electric block travels
// along each line; characters behind it show as noise, then resolve to the
// real letters `resolveMs` later. Lines stagger. Pure: no DOM, unit-tests in node.

import { noiseChar } from "./decode.js";

export const WIPE = { charMs: 22, resolveMs: 300, lineStaggerMs: 120 };

// Line i starts at i × lineStaggerMs; its block crosses at charMs per character.
// endMs is when the block exits the line, not when the line is done: the last
// character resolves at endMs + resolveMs.
export function lineTiming(lineLengths, opts = WIPE) {
  return lineLengths.map((len, i) => {
    const startMs = i * opts.lineStaggerMs;
    return { startMs, endMs: startMs + len * opts.charMs };
  });
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// State of one line `elapsedMs` after its own start, in characters.
//   block    — the block's (fractional) position, clamped to [0, len]
//   revealed — characters the block has passed: character i is passed at (i+1) × charMs
//   resolved — characters whose noise has settled: character i resolves resolveMs after that
// resolved <= revealed <= len always holds.
export function wipeState(len, elapsedMs, opts = WIPE) {
  const block = clamp(elapsedMs / opts.charMs, 0, len);
  const revealed = clamp(Math.floor(elapsedMs / opts.charMs), 0, len);
  const resolved = clamp(Math.floor((elapsedMs - opts.resolveMs) / opts.charMs), 0, len);
  return { block, revealed, resolved };
}

// The visible text: min(revealed, text.length) characters long. Below
// `resolved` the real characters, after that noise. Whitespace is always kept,
// resolved or not.
export function wipeText(text, state, rand = Math.random) {
  const n = Math.min(state.revealed, text.length);
  let out = "";
  for (let i = 0; i < n; i++) {
    const c = text[i];
    out += i < state.resolved || /\s/.test(c) ? c : noiseChar(rand);
  }
  return out;
}
