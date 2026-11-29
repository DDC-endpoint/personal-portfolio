// The page's Lenis instance, if SmoothScroll has made one (it doesn't under
// reduced motion). The page transition uses it for links to the page you're
// already on, so they scroll the same way in-page #links do. Each page makes
// its own, so the 3D stage (which outlives pages) follows it with onLenis.
let current = null;
let listeners = [];

export const setLenis = (lenis) => {
  current = lenis;
  for (const fn of listeners) fn(lenis);
};

export const getLenis = () => current;

// Calls `fn` with each new instance (or null when a page's goes). Returns a
// function that calls it off.
export function onLenis(fn) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((f) => f !== fn);
  };
}
