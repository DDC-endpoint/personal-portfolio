"use client";
import { ZOOM_MS, coverBox, flightFrames, placeAt } from "@/lib/zoom";

// The zoom's flight (docs/v5/design.md § 5.4; lib/zoom.js has its geometry).
// Until 2026-12-03 the zoom was a view transition: its start and end each
// restyled the whole document (2,200 elements on Home, ~100 ms on a
// mid-range phone), and React's commit of the next page ran inside it. Now
// it's an overlay of the shot, outside React, that the compositor moves:
//
// 1. launch (a card's click, or Back/Forward across a zoom): the shot is
//    copied into a fixed overlay at its rectangle on screen (the same file the
//    page already shows), over the page it's leaving. The page navigates
//    underneath, as the view transition's old snapshot did. The overlay's
//    copy is decoded off the main thread (decoding="async" and img.decode(),
//    started here, so it runs while the next page commits): until then it
//    paints nothing over the same shot on the page it covers.
// 2. arrive (ZoomLanding, in the commit that brings the next page in, before
//    it paints): the shot it lands on is hidden (and the hero's frame cleared)
//    so it never shows twice. The next frame reads its rectangle, once, and
//    the overlay flies there: two Web Animations of transform alone. It
//    waits for the overlay's decode first (in practice done during the
//    commit), so it never moves a blank or half-decoded shot.
// 3. land (the flight has finished, and the shot it lands on is decoded):
//    the real shot shows and the overlay goes, in the same frame.
//
// The page itself cuts from one to the other (as the view transition's root
// did), and the nav bar, under the overlay, stays put. Anything else that
// takes over (the curtain, a newer zoom, Back) calls the flight off: it lands
// at once.

const ARRIVE_MS = 6000; // a flight whose page never arrives is dropped
// The frames a landing waits for its shot to appear: a case study still
// streaming in shows its hero a little later; a page come back to by Back has
// its card at once (or never: then the page simply changes).
const FIND_FRAMES = { in: 60, out: 6 };
const DECODE_MS = 300; // the longest a landing waits for its shot's decode
// The longest the flight waits for the overlay's own decode; past it, the
// overlay decodes as it paints (decoding="sync", the main thread's work), so
// it still never shows blank.
const OVERLAY_DECODE_MS = 300;

let f = null; // the flight in progress
let waiters = []; // afterZoom's

const rectOf = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
const imgOf = (el) => (!el ? null : el.tagName === "IMG" ? el : el.querySelector("img"));
// The shot's aspect: its file's, else its markup's width and height (every
// shot is 1440 × 900).
function aspectOf(img) {
  if (img?.naturalWidth && img.naturalHeight) return img.naturalWidth / img.naturalHeight;
  const w = Number(img?.getAttribute("width"));
  const h = Number(img?.getAttribute("height"));
  return w > 0 && h > 0 ? w / h : 1440 / 900;
}
const px = (v) => `${v}px`;

function size(fl, base) {
  fl.base = base;
  fl.inner = coverBox(base, fl.r);
  fl.root.style.width = px(base.w);
  fl.root.style.height = px(base.h);
  fl.wrap.style.width = px(fl.inner.w);
  fl.wrap.style.height = px(fl.inner.h);
}
function place(fl, box) {
  const k = placeAt(box, fl.base, fl.inner);
  fl.root.style.transform = k.outer;
  fl.wrap.style.transform = k.inner;
}
function image(src, avif) {
  const img = document.createElement("img");
  img.alt = "";
  img.draggable = false;
  img.decoding = "async";
  if (!avif) {
    img.src = src;
    return img;
  }
  const picture = document.createElement("picture");
  const source = document.createElement("source");
  source.type = "image/avif";
  source.srcset = avif;
  picture.append(source);
  img.src = src;
  picture.append(img);
  return picture;
}

// Starts a flight: `dir` "in" (card → hero) or "out" (hero → card), for the
// page at `path`. The shot is `el` (an <img>, or the element holding one) or,
// for the arc's 3D card, `rect` (its rectangle on screen) with `src` and
// `avif` (the files its <picture> would show). `hi`: a sharper file of the
// same shot (the hero's), shown over it once it has decoded. false: no shot
// to fly (the page changes without a flight).
export function launch({ slug, path, dir, el, rect, src, avif, hi }) {
  cancel();
  const img = imgOf(el);
  const from = rect ? { x: rect.left ?? rect.x, y: rect.top ?? rect.y, w: rect.width ?? rect.w, h: rect.height ?? rect.h } : img ? rectOf(img) : null;
  const file = src ?? (img && (img.currentSrc || img.src));
  if (!from || !file || from.w < 1 || from.h < 1) return false;
  const root = document.createElement("div");
  root.className = "zoom-flight";
  root.setAttribute("aria-hidden", "true");
  root.dataset.zoomFlight = slug;
  const wrap = document.createElement("div");
  const shot = image(file, avif);
  wrap.append(shot);
  root.append(wrap);
  const fl = { slug, path, dir, from, r: aspectOf(img), root, wrap, shot: imgOf(shot), decoded: false, target: null, frame: null, anims: [], state: "waiting", raf: 0 };
  size(fl, from);
  place(fl, from);
  fl.timer = setTimeout(() => f === fl && cancel(), ARRIVE_MS);
  f = fl;
  document.body.append(root);
  // Decoded off the main thread while the next page commits (a failed
  // decode has nothing to wait for).
  const settled = () => (fl.decoded = true);
  fl.ready = fl.shot.decode().then(settled, settled);
  const hiFile = hi && new URL(hi, location.href).href;
  if (hiFile && hiFile !== new URL(file, location.href).href) {
    const sharp = new Image();
    sharp.alt = "";
    sharp.decoding = "async";
    sharp.src = hiFile;
    sharp.decode().then(
      () => f === fl && wrap.append(sharp),
      () => {},
    );
  }
  return true;
}

// The shot the flight lands on, in the page now in.
const findTarget = (fl) =>
  document.querySelector(fl.dir === "in" ? `img[data-zoom-target="${fl.slug}"]` : `[data-zoom-shot="${fl.slug}"]`);

function hide(fl, el) {
  fl.target = el;
  el.setAttribute("data-zoom-hidden", "");
  if (fl.dir === "in") {
    fl.frame = el.closest("[data-zoom-frame]");
    fl.frame?.setAttribute("data-zooming", "");
  }
}

// The page at `path` has committed (ZoomLanding's layout effect, before it
// paints). Hides the shot the flight lands on, and flies on the next frame.
export function arrive(path) {
  const fl = f;
  if (!fl || fl.state !== "waiting" || fl.path !== path) return;
  fl.state = "arrived";
  const el = findTarget(fl);
  if (el) hide(fl, el);
  let tries = 0;
  const next = () => {
    fl.raf = 0;
    if (f !== fl) return;
    if (!fl.target) {
      // Not in yet (a page still streaming in): look again next frame.
      const late = findTarget(fl);
      if (!late) {
        if (++tries > FIND_FRAMES[fl.dir]) cancel();
        else fl.raf = requestAnimationFrame(next);
        return;
      }
      hide(fl, late);
    }
    if (fl.decoded) return fly(fl);
    // The overlay's decode isn't in yet: wait for it (bounded), then fly.
    fl.state = "decoding";
    Promise.race([fl.ready, new Promise((r) => setTimeout(r, OVERLAY_DECODE_MS))]).then(() => {
      if (f !== fl) return;
      if (!fl.decoded) fl.shot.decoding = "sync";
      fly(fl);
    });
  };
  fl.raf = requestAnimationFrame(next);
}

// Reads the landing rectangle (the flight's one layout read) and starts the
// two animations.
function fly(fl) {
  const to = rectOf(imgOf(fl.target) ?? fl.target);
  if (to.w < 1 || to.h < 1) return cancel();
  fl.state = "flying";
  // Laid out at the larger end, so the shot is never drawn scaled up.
  const base = to.w * to.h > fl.from.w * fl.from.h ? to : fl.from;
  if (base !== fl.base) size(fl, base);
  const k = flightFrames(fl.from, to, fl.base, fl.inner);
  const opts = { duration: ZOOM_MS, easing: "linear", fill: "forwards" };
  fl.anims = [fl.root.animate(k.outer, opts), fl.wrap.animate(k.inner, opts)];
  Promise.all(fl.anims.map((a) => a.finished)).then(
    () => land(fl),
    () => {}, // cancelled
  );
}

async function land(fl) {
  if (f !== fl) return;
  fl.state = "landing";
  // The overlay holds the last frame until the real shot is ready to show.
  const img = imgOf(fl.target);
  if (img?.decode) await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, DECODE_MS))]);
  if (f === fl) cancel();
}

// Ends the flight at once: the real shots show, the overlay goes, and
// everyone waiting on it (afterZoom) runs.
export function cancel() {
  const fl = f;
  if (!fl) return;
  f = null;
  clearTimeout(fl.timer);
  if (fl.raf) cancelAnimationFrame(fl.raf);
  for (const a of fl.anims) a.cancel();
  fl.target?.removeAttribute("data-zoom-hidden");
  fl.frame?.removeAttribute("data-zooming");
  fl.root.remove();
  const run = waiters;
  waiters = [];
  for (const fn of run) fn();
}

export const flying = () => f !== null;

// Runs `fn` once the flight in progress has landed (or been called off), or
// at once (in a microtask) if there's none. Returns a function that calls it
// off.
export function afterZoom(fn) {
  let live = true;
  const once = () => live && ((live = false), fn());
  if (f) waiters.push(once);
  else queueMicrotask(once);
  return () => {
    live = false;
    waiters = waiters.filter((w) => w !== once);
  };
}
