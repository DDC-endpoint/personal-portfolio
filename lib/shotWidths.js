// The widths the project shots are made at (scripts/optimize-shots.mjs), by
// the source's own width: 1440 for the 16:10 desktop shots, 780 for the
// phone shots (390×844 at DPR 2). The last is the source itself. Chosen from
// the rendered sizes on desktop (1440×900, DPR 1) and the phone (390×844,
// DPR 2.75); see the sizes in components/Shot.jsx's callers.
export const WIDTHS = {
  1440: [480, 640, 820, 1000, 1200, 1440],
  780: [390, 585, 780],
};
