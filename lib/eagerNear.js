// Loads a below-the-fold image a viewport early. `loading="lazy"` stays on
// the <img> (the no-JS fallback, and what the browser would do alone); this
// switches it to eager once it is within one viewport below or beside the
// screen, so it is fetched and decoded before its reveal plays. Opt in with
// data-near; one observer serves every image on the page.
const MARGIN = "0px 100% 100% 100%"; // top right bottom left: below and to the side
let io = null;

function observer() {
  io ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        e.target.loading = "eager";
      }
    },
    { rootMargin: MARGIN }
  );
  return io;
}

// Watches every opted-in lazy image under `root` not yet watched.
export function watchNear(root = document) {
  if (typeof IntersectionObserver === "undefined") return;
  const o = observer();
  for (const img of root.querySelectorAll('img[data-near][loading="lazy"]')) {
    if (!img.complete) o.observe(img);
  }
}
