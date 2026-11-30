// Cursor wipe — timing for the V5 heading reveal (serif text only: mono text
// decodes, lib/decode.js). An electric block travels along each line and the
// real letters appear as it passes; there is no noise behind it. Lines
// stagger. Pure: no DOM, unit-tests in node.

export const WIPE = { charMs: 22, lineStaggerMs: 120 };

// Line i starts at i × lineStaggerMs; its block crosses at charMs per character.
// endMs is when the block exits the line, which is also when the line is done.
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
// revealed <= len always holds.
export function wipeState(len, elapsedMs, opts = WIPE) {
  const block = clamp(elapsedMs / opts.charMs, 0, len);
  const revealed = clamp(Math.floor(elapsedMs / opts.charMs), 0, len);
  return { block, revealed };
}

// The visible text: the real characters the block has passed, min(revealed,
// text.length) of them. Never noise.
export function wipeText(text, state) {
  return text.slice(0, Math.min(state.revealed, text.length));
}
