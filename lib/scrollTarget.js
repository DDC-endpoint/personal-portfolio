// Where the page sits for an in-page target: its top, below the fixed nav.
// Shared by the page transition (a link to /#contact from another page) and
// the layout anchor (a first load of /#contact, once the pinned sections
// have their height: components/three/LayoutAnchor.jsx).

export const NAV_OFFSET = 80; // the fixed nav, as SmoothScroll's in-page links

// The element `hash` names ("#contact"), or null.
export function hashTarget(hash) {
  if (!hash || hash === "#") return null;
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // a malformed escape: look the id up as written
  }
  return document.getElementById(id);
}

// Where the page should sit for `hash` ("" is the top; null: no such target).
export function targetTop(hash) {
  if (!hash) return 0;
  const el = hashTarget(hash);
  return el ? el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET : null;
}
