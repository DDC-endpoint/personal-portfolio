// § 07 Lens — the gallery, in reading order (the strip's order). Captions and
// months are from docs/v3/design.md → Lens. Photos live in public/photography/,
// made EXIF-free by `npm run optimize-photos`.

import { asset } from "./assets";

const photo = (file) => asset(`/photography/${encodeURIComponent(file)}.jpg`);

const frame = (n, file, caption, month) => ({ n, src: photo(file), caption, month });

export const FRAMES = [
  frame("01", "IMG_20260503_071804386", "Sigiriya, from Pidurangala", "May 2026"),
  frame("02", "IMG_20260415_173730095", "Small tenant", "Apr 2026"),
  frame("03", "IMG_20250511_192659821", "Architecture at nightfall", "May 2025"),
  frame("04", "IMG_20260912_173751573", "Storm light", "Sep 2026"),
  frame("05", "IMG_20260117_104051821", "Pink in the green", "Jan 2026"),
  frame("06", "IMG_20250905_165813446 (1)", "Thalpe, low tide", "Sep 2025"),
  frame("07", "IMG_20260117_182647746", "A dahlia after dark, Nuwara Eliya", "Jan 2026"),
  frame("08", "IMG_20260113_070907135", "Above the mist, Sigiriya", "Jan 2026"),
  frame("09", "IMG_20251010_181954209", "Colombo skyline, blue hour", "Oct 2025"),
  frame("10", "IMG_20260120_081200993", "Getting lost up Ella Rock", "Jan 2026"),
];

// The note that closes the section, under the strip.
export const LENS_NOTE = {
  count: "10",
  range: "2025 – 2026 · Sri Lanka",
  note: "Private account. Request access for the full feed.",
  handle: "@nothing._.ddc",
  href: "https://www.instagram.com/nothing._.ddc/",
};

export const LENS_INTRO =
  "Shot on a Nothing Phone (3a) Pro: light, geometry and the occasional accident. The feed is private; this is the cut I share.";
