// The CRT channel change (ThemeToggle): the theme switch. A fixed overlay
// above everything plays a CRT switch-off, the theme flips while the screen is
// covered by static, and the switch-on reveals the new theme.
//   off (255 ms): two tube-dark bars close from the top and bottom onto a
//     bright line at the centre, while a white wash flattens the band still
//     showing; the static fades in over the line.
//   covered: the static (a noise canvas drawn once, jittered by transform)
//     holds while `dark` flips under it, for at least HOLD_MS and until two
//     frames have rendered the new theme. The theme observers run here.
//   on (340 ms): the static gives way to the bright line, and the bars open
//     back out onto the new theme.
// Every animation is a WAAPI transform/opacity animation on the overlay's own
// layers, so the compositor runs it: the page itself is never animated or
// snapshotted, and no view transition is used (its start and end each cost a
// whole-document style recalc). Colours are the old flick's: the tube
// #020a1c, the static's #143b8f with white specks, the electric glow #3b82f6.
//
// Rapid toggles: a run carries a target theme. A click during the run flips
// the target; the swap applies whatever the target is then (a double click
// within the switch-off lands back on the same theme), and a click after the
// swap starts another run once this one ends. Reduced motion (and a browser
// without WAAPI) gets an instant cut with no overlay.

export const THEME_APPLIED = "ddc:theme-applied";

// About 700 ms in all (Damian, 2026-12-03: "a little slower"; it was
// 150/60/200, ~410 ms): each phase 1.7x, so the rhythm is unchanged.
const OFF_MS = 255;
const HOLD_MS = 100;
const ON_MS = 340;
const PAD = 64; // the noise canvas overhangs the screen by this, for its jitter
const TUBE = "#020a1c";
const GLOW = "#3b82f6";

let crt = null; // the overlay's nodes, built once
let run = null; // the switch in flight: { want }

const isDark = () => document.documentElement.classList.contains("dark");
const frame = () => new Promise((r) => requestAnimationFrame(r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The theme itself. data-theme-freeze stops the 0.45 s colour transitions so
// the new theme is final at once; it's an attribute the theme observers don't
// watch (they watch `class`), so it costs them nothing.
function apply(next) {
  const root = document.documentElement;
  root.setAttribute("data-theme-freeze", "");
  root.classList.toggle("dark", next);
  try {
    localStorage.setItem("theme", next ? "dark" : "light");
  } catch {}
  window.dispatchEvent(new Event(THEME_APPLIED));
}
const unfreeze = () => document.documentElement.removeAttribute("data-theme-freeze");

// The static: specks of white on the blue cast, under dark scanlines, one
// canvas pixel per CSS pixel (drawn crisp). A fractal-ish noise thresholded
// like the old SVG's colour matrix (alpha = 3.2 n - 1.15).
function drawNoise(canvas, w, h) {
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0, i = 0; y < h; y++) {
    const scan = y % 4 < 2 ? 0.55 : 0; // rgb(2 10 28 / 0.55), 2 px of every 4
    for (let x = 0; x < w; x++, i += 4) {
      const n = (Math.random() + Math.random()) / 2;
      const a = Math.min(1, Math.max(0, 3.2 * n - 1.15));
      let r = 20 + (230 - 20) * a, g = 59 + (242 - 59) * a, b = 143 + (255 - 143) * a;
      r += (2 - r) * scan; g += (10 - g) * scan; b += (28 - b) * scan;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function sizeNoise() {
  const w = innerWidth + 2 * PAD, h = innerHeight + 2 * PAD;
  if (crt.noise.width < w || crt.noise.height < h) drawNoise(crt.noise, Math.ceil(w), Math.ceil(h));
}

// Builds the overlay (hidden) and draws the static. Called on idle after the
// toggle mounts, so the first switch doesn't pay for it.
export function prepareCrt() {
  if (typeof document === "undefined") return null;
  if (crt) {
    // A client-rendered root (a hydration error's recovery) can drop it.
    if (!crt.root.isConnected) document.body.append(crt.root);
    return crt;
  }
  const el = (cls, tag = "div") => { const e = document.createElement(tag); e.className = cls; return e; };
  const root = el("crt");
  root.setAttribute("aria-hidden", "true");
  root.hidden = true;
  const wash = el("crt-wash");
  const top = el("crt-bar crt-bar-top");
  const bottom = el("crt-bar crt-bar-bottom");
  const stat = el("crt-static");
  const noise = el("crt-noise", "canvas");
  const line = el("crt-line");
  stat.append(noise);
  root.append(wash, top, bottom, stat, line);
  document.body.append(root);
  crt = { root, wash, top, bottom, stat, noise, line };
  sizeNoise();
  return crt;
}

const opts = (duration, extra) => ({ duration, fill: "forwards", ...extra });

// off: the picture closes to a line, whitening as it thins; static fills in.
function animateOff() {
  const ease = "cubic-bezier(0.7, 0, 0.95, 0.4)"; // a fast collapse, as before
  const bar = [{ transform: "scaleY(0)", easing: ease }, { transform: "scaleY(1)", offset: 0.7 }, { transform: "scaleY(1)" }];
  return [
    crt.top.animate(bar, opts(OFF_MS)),
    crt.bottom.animate(bar, opts(OFF_MS)),
    crt.wash.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.7 }, { opacity: 0.85 }], opts(OFF_MS)),
    crt.line.animate([{ opacity: 0, transform: "scaleX(1)" }, { opacity: 0, offset: 0.45 }, { opacity: 1, offset: 0.7 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: "scaleX(0.6)" }], opts(OFF_MS)),
    crt.stat.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], opts(OFF_MS)),
  ];
}

// covered: the static jitters (whole-pixel jumps, so the specks stay crisp
// and the scanlines keep step); runs until cancelled.
function animateStatic() {
  const kf = [];
  for (let k = 0; k < 8; k++) {
    const x = Math.round((Math.random() * 2 - 1) * PAD), y = 2 * Math.round((Math.random() * 2 - 1) * (PAD / 2));
    kf.push({ transform: `translate(${x}px, ${y}px)`, easing: "steps(1, end)" });
  }
  kf.push({ ...kf[0] });
  return crt.noise.animate(kf, { duration: 8 * 34, iterations: Infinity });
}

// on: the static gives way to the line, and the bars open out onto the new theme.
function animateOn() {
  const ease = "cubic-bezier(0.2, 0.8, 0.35, 1)"; // a quick open, settling
  const bar = [{ transform: "scaleY(1)" }, { transform: "scaleY(1)", offset: 0.22, easing: ease }, { transform: "scaleY(0)" }];
  return [
    crt.stat.animate([{ opacity: 1 }, { opacity: 0, offset: 0.25 }, { opacity: 0 }], opts(ON_MS, { fill: "both" })),
    crt.line.animate([{ opacity: 0, transform: "scaleX(0.6)" }, { opacity: 1, transform: "scaleX(1)", offset: 0.15 }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: "scaleX(1)", offset: 0.6 }, { opacity: 0 }], opts(ON_MS, { fill: "both" })),
    crt.top.animate(bar, opts(ON_MS, { fill: "both" })),
    crt.bottom.animate(bar, opts(ON_MS, { fill: "both" })),
    crt.wash.animate([{ opacity: 0.85 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0, offset: 0.85 }, { opacity: 0 }], opts(ON_MS, { fill: "both" })),
  ];
}

async function play() {
  prepareCrt();
  sizeNoise();
  const { root } = crt;
  let off = [], jitter = null, on = [];
  try {
    root.hidden = false;
    root.dataset.crt = "off";
    off = animateOff();
    await Promise.all(off.map((a) => a.finished));
    // Covered.
    root.dataset.crt = "static";
    jitter = animateStatic();
    const t = performance.now();
    if (run.want !== isDark()) apply(run.want);
    run.swapped = true;
    // The new theme is styled and painted in the next frame; the second frame's
    // commit (which starts the switch-on below) can't activate before the
    // first's raster, so the bars never open onto the old theme.
    await frame();
    await frame();
    const left = HOLD_MS - (performance.now() - t);
    if (left > 0) await wait(left);
    root.dataset.crt = "on";
    on = animateOn();
    for (const a of off) a.cancel();
    off = [];
    await Promise.all(on.map((a) => a.finished));
  } finally {
    for (const a of [...off, ...on]) a.cancel();
    jitter?.cancel();
    root.hidden = true;
    delete root.dataset.crt;
    unfreeze();
  }
}

// The toggle's click. Returns nothing; THEME_APPLIED tells the toggles.
export function switchTheme() {
  if (run) {
    run.want = !run.want;
    return;
  }
  const next = !isDark();
  const instant =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof Element.prototype.animate !== "function";
  if (instant) {
    apply(next);
    requestAnimationFrame(() => requestAnimationFrame(unfreeze));
    return;
  }
  run = { want: next, swapped: false };
  play()
    .catch(() => {
      // Whatever went wrong with the overlay, the theme still lands.
      if (run && run.want !== isDark()) {
        apply(run.want);
        requestAnimationFrame(() => requestAnimationFrame(unfreeze));
      }
    })
    .finally(() => {
      const want = run.want;
      run = null;
      // A click after the swap: switch again, to the theme now wanted.
      if (want !== isDark()) switchTheme();
    });
}
