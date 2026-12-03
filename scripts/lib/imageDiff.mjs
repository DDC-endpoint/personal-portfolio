// Image comparison for scripts/optimize-shots.mjs: SSIM (the standard one:
// an 11×11 Gaussian window, σ 1.5, K1 0.01, K2 0.03; on luma, or on one
// channel when `channel` is 0, 1 or 2) and the
// per-channel max and mean absolute difference, on two same-size RGB
// buffers (sharp's raw output, 3 channels, 8 bits).

const plane = (buf, n, channel) => {
  const y = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 3) y[i] = channel === undefined ? 0.299 * buf[p] + 0.587 * buf[p + 1] + 0.114 * buf[p + 2] : buf[p + channel];
  return y;
};

// A separable Gaussian blur (radius 5), clamped at the edges.
const KERNEL = (() => {
  const k = [];
  let s = 0;
  for (let i = -5; i <= 5; i++) {
    const v = Math.exp(-(i * i) / (2 * 1.5 * 1.5));
    k.push(v);
    s += v;
  }
  return k.map((v) => v / s);
})();

function blur(src, w, h) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let k = -5; k <= 5; k++) a += KERNEL[k + 5] * src[y * w + Math.min(w - 1, Math.max(0, x + k))];
      tmp[y * w + x] = a;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      for (let k = -5; k <= 5; k++) a += KERNEL[k + 5] * tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x];
      out[y * w + x] = a;
    }
  }
  return out;
}

export function ssim(a, b, w, h, channel) {
  const n = w * h;
  const x = plane(a, n, channel);
  const y = plane(b, n, channel);
  const xx = new Float32Array(n);
  const yy = new Float32Array(n);
  const xy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    xx[i] = x[i] * x[i];
    yy[i] = y[i] * y[i];
    xy[i] = x[i] * y[i];
  }
  const mx = blur(x, w, h);
  const my = blur(y, w, h);
  const sxx = blur(xx, w, h);
  const syy = blur(yy, w, h);
  const sxy = blur(xy, w, h);
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const vx = sxx[i] - mx[i] * mx[i];
    const vy = syy[i] - my[i] * my[i];
    const cxy = sxy[i] - mx[i] * my[i];
    sum += ((2 * mx[i] * my[i] + C1) * (2 * cxy + C2)) / ((mx[i] ** 2 + my[i] ** 2 + C1) * (vx + vy + C2));
  }
  return sum / n;
}

// { max, mean }: the largest and the mean absolute difference over every
// channel of every pixel, in 0-255 levels.
export function pixelDiff(a, b) {
  let max = 0;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > max) max = d;
    sum += d;
  }
  return { max, mean: sum / a.length };
}

// The fine detail b keeps of a: the RMS of b's luma Laplacian (the 4-neighbour
// kernel) over a's. Below 1, b is softer.
export function detail(a, b, w, h) {
  const n = w * h;
  const rms = (buf) => {
    const y = plane(buf, n);
    let s = 0;
    for (let r = 1; r < h - 1; r++)
      for (let c = 1; c < w - 1; c++) {
        const i = r * w + c;
        const l = 4 * y[i] - y[i - 1] - y[i + 1] - y[i - w] - y[i + w];
        s += l * l;
      }
    return Math.sqrt(s / ((w - 2) * (h - 2)));
  };
  return rms(b) / rms(a);
}
