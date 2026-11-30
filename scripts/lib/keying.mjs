// Shared background-keying helpers for the hero portrait scripts
// (process-portrait.mjs, process-hoodie.mjs). They work on a raw 3-channel
// RGB buffer, row-major, W pixels wide.

// Backdrop colour = per-channel median of the two top size×size corners.
export function backdropColour(data, W, size = 30) {
  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const samples = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) samples.push(px(y * W + x), px(y * W + W - 1 - x));
  }
  return [0, 1, 2].map((c) => samples.map((q) => q[c]).sort((a, b) => a - b)[samples.length >> 1]);
}

// Flood-fills the backdrop from the frame border (4-connected) through pixels
// within RGB distance T of bg. Returns a Uint8Array mask, 1 = backdrop.
// Options:
// - skip(x, y): a pixel it returns true for is never keyed.
// - maxWarmth: a pixel whose R − B is above this is never keyed (lit skin can
//   sit within T of a neutral grey backdrop, but it is warmer than it).
export function floodFromBorder(data, W, H, bg, T, { skip, maxWarmth } = {}) {
  const dist = (i) =>
    Math.hypot(data[i * 3] - bg[0], data[i * 3 + 1] - bg[1], data[i * 3 + 2] - bg[2]);
  const mask = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const i = stack.pop();
    if (mask[i] || dist(i) > T) continue;
    if (maxWarmth !== undefined && data[i * 3] - data[i * 3 + 2] > maxWarmth) continue;
    const x = i % W, y = (i / W) | 0;
    if (skip && skip(x, y)) continue;
    mask[i] = 1;
    if (x > 0) stack.push(i - 1);
    if (x < W - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - W);
    if (y < H - 1) stack.push(i + W);
  }
  return mask;
}
