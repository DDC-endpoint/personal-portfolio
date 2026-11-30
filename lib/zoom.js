// The card → case-study zoom (docs/v5/design.md § 5.4, plan Task 25): the
// shared element's name, the navigation's transition type, the arc's memory
// of the card it zoomed from, and which Back/Forward steps cross a zoom. Pure
// (sessionStorage aside, always behind try/catch). The runtime is
// components/transition/ZoomLink.jsx and zoomState.js.

// The navigation's transition type (Link's transitionTypes).
export const ZOOM_TYPE = "zoom";

// The view-transition name a card's shot and its case study's hero share.
export const zoomName = (slug) => `project-${slug}`;

// The arc card a zoom left from, so Back turns the shelf to it.
export const ARC_KEY = "ddc:arc";

export function rememberArc(slug) {
  try {
    sessionStorage.setItem(ARC_KEY, slug);
  } catch {
    // no storage (private mode, blocked): Back lands where the page was left
  }
}

export function recallArc() {
  try {
    return sessionStorage.getItem(ARC_KEY) || null;
  } catch {
    return null;
  }
}

export function forgetArc() {
  try {
    sessionStorage.removeItem(ARC_KEY);
  } catch {
    // nothing to forget
  }
}

// The zoom (an edge { from, to, slug, fromKey?, toKey? }) a Back or Forward
// step from page `a` to page `b` crosses, in either direction; the latest
// wins. null: the step isn't a zoom, so the curtain takes it.
//
// Where the Navigation API gives history entries keys, an edge carries the
// keys of the two entries it joined and `keys` ({ a, b }: the entries this
// step goes between) decides: the step must be between those very entries.
// A curtain step that merely lands on the same two URLs later (zoom, then
// the nav's Work link back to /portfolio) is not the zoom. An edge without
// keys, or a step without them (no Navigation API), is matched by URL pair.
export function findZoomEdge(edges, a, b, keys = null) {
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i];
    if (e.fromKey && e.toKey && keys?.a && keys?.b) {
      if ((e.fromKey === keys.a && e.toKey === keys.b) || (e.fromKey === keys.b && e.toKey === keys.a)) return e;
      continue;
    }
    if ((e.from === a && e.to === b) || (e.from === b && e.to === a)) return e;
  }
  return null;
}
