// Loads a below-the-fold image a viewport early. `loading="lazy"` stays on
// the <img> (the no-JS fallback, and what the browser would do alone); this
// switches it to eager once it is within one viewport below or beside the
// screen, so it is fetched and decoded before its reveal plays. Opt in with
// data-near; one observer serves every image on the page.
//
// An image inside a closed mask wipe (<Enter kind="mask">, whose clip-path
// clips its content to nothing until it opens) never intersects anything, so
// it would only load as the wipe opened. For one, the observer watches the
// wipe itself instead (the outermost, if wipes nest): an element's own
// clip-path doesn't clip its own intersection, so that's its layout box,
// where the wipe will open.
const MARGIN = "0px 100% 100% 100%"; // top right bottom left: below and to the side
const MASK = '[data-enter="mask"]';
let io = null;
const seen = new WeakSet(); // images already watched
const waiting = new WeakMap(); // observed element → its images

function observer() {
  io ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        for (const img of waiting.get(e.target) ?? []) img.loading = "eager";
        waiting.delete(e.target);
      }
    },
    { rootMargin: MARGIN }
  );
  return io;
}

// What to observe for `img`: itself, or the outermost mask wipe round it.
function watched(img) {
  let el = img;
  for (let mask = img.closest(MASK); mask; mask = mask.parentElement?.closest(MASK)) el = mask;
  return el;
}

// Watches every opted-in lazy image under `root` not yet watched.
export function watchNear(root = document) {
  if (typeof IntersectionObserver === "undefined") return;
  const o = observer();
  for (const img of root.querySelectorAll('img[data-near][loading="lazy"]')) {
    if (img.complete || seen.has(img)) continue;
    seen.add(img);
    const el = watched(img);
    const list = waiting.get(el);
    if (list) list.push(img);
    else {
      waiting.set(el, [img]);
      o.observe(el);
    }
  }
}
