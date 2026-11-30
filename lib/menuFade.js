// The menu overlay's fades (components/nav/Menu.jsx).

// Each fade's length and easing (a CSS cubic-bezier's four numbers; the
// fade-out's is CSS `ease`).
export const MENU_FADE = {
  in: { seconds: 0.45, ease: [0.22, 1, 0.36, 1] },
  out: { seconds: 0.3, ease: [0.25, 0.1, 0.25, 1] },
};

// A fade's CSS timing function.
export const easeCss = ({ ease }) => `cubic-bezier(${ease.join(",")})`;
