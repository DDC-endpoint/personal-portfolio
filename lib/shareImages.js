// Share cards (og:image / twitter:image), 1200×630. Home's is the V5 hero,
// captured by scripts/capture-og.mjs; /services' is rendered from
// docs/v3/spike/og-cards.html by og-cards.cjs. Static files in public/ only:
// a dynamic /opengraph-image route gave 502s behind nginx + PM2
// (HANDOFF.md → "DO NOT RE-BREAK" 2).
const card = (url, alt) => ({ url, width: 1200, height: 630, alt });

// Social sites cache a share image by its URL: bump ?v= with a new card.
// v=5: the V5 hero (2026-12-03); it was the V3 ASCII portrait.

export const SHARE = {
  home: card("/og.jpg?v=5", "Damian De Cruz, creative technologist and freelance web designer in Colombo, Sri Lanka"),
  services: card("/og-services.jpg", "DDC Web Services by Damian De Cruz: clean, fast websites built in days, from LKR 30,000"),
};
