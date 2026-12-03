// The hero's hoodie cut-out (docs/v5/design.md § 6.1; made by
// scripts/process-hoodie.mjs). One place for its sources, so the page's
// preload (app/(site)/page.jsx) and the <img> (components/Hero.jsx) always
// ask for the same file: the browser only reuses a preloaded image when the
// srcset and sizes match.
import { asset } from "./assets.js";

// The 800 is the head-and-shoulders frame at the source's own resolution
// (scripts/process-hoodie.mjs → FRAME): nothing larger would add detail.
export const HERO_PHOTO = {
  src: asset("/hero/hoodie@800.webp"),
  srcSet: `${asset("/hero/hoodie@640.webp")} 640w, ${asset("/hero/hoodie@800.webp")} 800w`,
  // The stage is at most 46vw wide on desktop (globals.css → [data-hero]),
  // most of the width below it.
  sizes: "(min-width: 1024px) 46vw, 100vw",
  width: 800,
  height: 1000,
};
