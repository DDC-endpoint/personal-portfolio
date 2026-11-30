// The menu overlay's fades (components/nav/Menu.jsx) and, from them, when the
// nav bar's text swaps colour over it (components/Nav.jsx → --swap). One
// source, so a change to a fade moves the swap with it.

// Each fade's length and easing (a CSS cubic-bezier's four numbers; the
// fade-out's is CSS `ease`).
export const MENU_FADE = {
  in: { seconds: 0.45, ease: [0.22, 1, 0.36, 1] },
  out: { seconds: 0.3, ease: [0.25, 0.1, 0.25, 1] },
};

// Where ivory and navy text read equally well over the overlay (WCAG
// contrast ~3.9 each): the overlay at ~57% opacity.
export const SWAP_OPACITY = 0.57;

// A fade's CSS timing function.
export const easeCss = ({ ease }) => `cubic-bezier(${ease.join(",")})`;

// The time (0–1) at which a CSS cubic-bezier easing reaches progress `y`.
// The curve is monotonic in x for these easings, so a bisection on t finds
// the point whose y is `y`, and its x is the time.
export function timeForProgress([x1, y1, x2, y2], y) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const t = (lo + hi) / 2;
    if (at(y1, y2, t) < y) lo = t;
    else hi = t;
  }
  return at(x1, x2, (lo + hi) / 2);
}

// The nav's swap delay in ms: how far into each fade the overlay passes
// SWAP_OPACITY (going up as it opens, down as it closes).
export const swapMs = (dir) => {
  const fade = MENU_FADE[dir];
  const progress = dir === "in" ? SWAP_OPACITY : 1 - SWAP_OPACITY;
  return Math.round(timeForProgress(fade.ease, progress) * fade.seconds * 1000);
};
