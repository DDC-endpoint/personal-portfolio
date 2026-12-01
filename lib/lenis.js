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

// Ends the glide in progress (a wheel's ease, a scrollTo) where the page is
// now. The page transition calls it as a navigation starts: the page's Lenis
// outlives the swap (a zoom's view transition runs the old page's effect
// cleanups only once it has finished), and a glide still running would carry
// on into the next page, past the scroll its landing set (a More projects
// card clicked while the wheel was still easing opened the case study
// thousands of px down). Stopped already (the menu is open): nothing moves.
export function halt() {
  if (!current || current.isStopped) return;
  current.stop();
  current.start();
}

// Calls `fn` with each new instance (or null when a page's goes). Returns a
// function that calls it off.
export function onLenis(fn) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((f) => f !== fn);
  };
}
