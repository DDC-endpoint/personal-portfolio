"use client";
import { useEffect, useRef, useState } from "react";
import { shotsFor } from "@/lib/caseStudies";
import { SHARP, shotAtLeast } from "@/lib/shots";
import { isLive } from "@/lib/projects";
import UpcomingBuild from "./UpcomingBuild";

// /portfolio's list mode (docs/v5/design.md § 8): numbered hairline rows (number,
// title, categories, year), each one link to /work/<slug>. On a hover-capable
// desktop a site preview follows the pointer over the rows, showing the hovered
// row's shot.
//
// Rows open their case study through the curtain (plain links, which the page
// transition takes), not the card zoom (Task 25): a row has no shot of its own
// to zoom from, only the preview that follows the pointer (none on phones),
// and Back brings /portfolio back in its grid view, with no row to shrink into.
//
// The preview is decorative (aria-hidden, pointer-events none, below the custom
// cursor ring's z-index so the ring stays on top). It only exists where
// `(hover: hover) and (pointer: fine)` and md both match, so phones have no
// [data-preview] at all. It eases toward the pointer with a lerp on transform
// alone, written straight to the element (no React state per frame), from one
// rAF loop that stops as soon as it has settled. Reduced motion: the preview
// still appears but snaps to the pointer, with no lerp and no fade.
// The server HTML has every row with its text and link; the preview is client-only.
//
// An upcoming project's row (lib/projects.js → upcoming, [data-upcoming]) is
// the same row with no link; the preview shows UpcomingBuild's build loop
// for it instead of a shot.

const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";
const ROW =
  "grid grid-cols-[34px_minmax(0,1fr)_auto] items-baseline gap-x-3 py-4 md:grid-cols-[56px_minmax(0,1fr)_320px_70px] lg:grid-cols-[56px_minmax(0,1fr)_380px_70px] md:gap-x-6";
const HOVER = "(hover: hover) and (pointer: fine) and (min-width: 768px)";
const W = 320;
const H = 200;
const GAP = 44; // clear of the cursor ring (36-60px)
const EASE = 0.16;
// The preview's shot: the smallest sized copy (lib/shots.js) at least its
// box wide in device pixels times its sharpness factor, not the 1440 px
// original.
const previewShot = (slug) => shotAtLeast(shotsFor(slug).hero, W * window.devicePixelRatio * SHARP.preview);

export default function WorkList({ projects, reduced, ready, filter }) {
  const listRef = useRef(null);
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(HOVER);
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <>
      <ul key={filter} ref={listRef} data-work data-view="list" data-ready={String(ready)} className="grid grid-cols-1 border-t border-rule">
        {projects.map((p) => {
          const live = isLive(p);
          const cells = (
            <>
              <span data-n="" className={`${MONO} text-electric`}>{p.n}</span>
              <h3 className={`font-display text-[clamp(28px,3vw,44px)] leading-none text-ink ${live ? "transition-colors duration-300 group-hover:text-electric group-focus-within:text-electric" : ""}`}>{p.title}</h3>
              <span data-tags="" title={p.tags.join(" · ")} className={`hidden truncate ${MONO} text-ink-faint md:block`}>
                {p.tags.slice(0, 2).join(" · ")}
              </span>
              <span data-year="" className={`${MONO} justify-self-end text-ink-faint`}>{p.year}</span>
            </>
          );
          return (
            <li key={p.slug} className="min-w-0">
              <div data-work-card="" data-row={p.slug} data-upcoming={live ? undefined : ""} data-in="" className="group relative border-b border-rule">
                {live ? (
                  <a href={`/work/${p.slug}`} aria-label={`${p.title}, ${p.year}`} data-hover className={`${ROW} outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric`}>
                    {cells}
                  </a>
                ) : (
                  <div className={ROW}>{cells}</div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {canHover && <Preview listRef={listRef} reduced={reduced} filter={filter} />}
    </>
  );
}

function Preview({ listRef, reduced, filter }) {
  const boxRef = useRef(null);
  const imgRef = useRef(null);
  const buildRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    const img = imgRef.current;
    const list = listRef.current;
    if (!box || !img || !list) return;

    // A filter change remounts the <ul> (WorkList's key), so this effect re-runs
    // on it and rebinds to the new list; start from a hidden preview.
    box.style.opacity = "0";

    // Warm the cache once, when the visitor first reaches the list (pointer or
    // keyboard), so swapping the shot doesn't flash. The Image objects are kept
    // until the effect ends so the fetches aren't dropped.
    const warm = [];
    const warmUp = () => {
      if (warm.length) return;
      for (const r of list.querySelectorAll("[data-row]:not([data-upcoming])")) {
        const im = new Image();
        im.src = previewShot(r.dataset.row); // the URL the preview shows
        warm.push(im);
      }
    };

    let tx = 0, ty = 0, cx = 0, cy = 0;
    let px = 0, py = 0; // the last pointer position
    let inside = false; // the pointer is over the list
    let shown = false;
    let raf = 0;
    let slug = "";

    const target = () => {
      const flip = px + GAP + W > window.innerWidth - 8;
      tx = flip ? px - GAP - W : px + GAP;
      ty = Math.min(Math.max(py - H / 2, 8), window.innerHeight - H - 8);
    };
    const paint = () => {
      box.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    };
    const tick = () => {
      raf = 0;
      cx += (tx - cx) * EASE;
      cy += (ty - cy) * EASE;
      if (Math.abs(tx - cx) < 0.3 && Math.abs(ty - cy) < 0.3) {
        cx = tx;
        cy = ty;
        paint();
        return; // settled: the loop stops until the pointer moves again
      }
      paint();
      raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (reduced) {
        cx = tx;
        cy = ty;
        paint();
      } else if (!raf) raf = requestAnimationFrame(tick);
    };
    const show = (row) => {
      const s = row.dataset.row;
      if (s !== slug) {
        slug = s;
        // An upcoming project has no shot: the build loop instead.
        const upcoming = row.hasAttribute("data-upcoming");
        img.hidden = upcoming;
        const build = buildRef.current;
        if (build) build.hidden = !upcoming;
        // data-shot names the project: the sized copy's URL carries a hash, not the slug.
        if (!upcoming) {
          img.src = previewShot(s);
          img.dataset.shot = s;
        }
        else if (build) build.querySelector("[data-build-note]").textContent = `loading… ${row.querySelector("[data-year]")?.textContent ?? ""} →`;
      }
      if (!shown) {
        shown = true;
        target();
        cx = tx; // appear at the pointer, don't fly in from the corner
        cy = ty;
        paint();
        box.style.opacity = "1";
      }
    };
    const hide = () => {
      shown = false;
      box.style.opacity = "0";
    };
    const at = () => document.elementFromPoint(px, py)?.closest("[data-row]") ?? null;

    const onMove = (e) => {
      if (e.pointerType === "touch") return; // a hybrid device's finger is not a hover
      inside = true;
      warmUp();
      px = e.clientX;
      py = e.clientY;
      const row = e.target.closest?.("[data-row]");
      if (!row) return hide();
      show(row);
      target();
      kick();
    };
    // A scroll under a still pointer changes the row beneath it.
    const onScroll = () => {
      if (!inside) return; // the pointer left the list: a scroll mustn't conjure the preview
      const row = at();
      if (!row) return hide();
      show(row);
    };
    // Keyboard: the preview follows focus, beside the focused row.
    const placeAtFocus = (link) => {
      const row = link.closest("[data-row]");
      if (!row) return false;
      warmUp();
      const r = row.getBoundingClientRect();
      px = r.left + r.width * 0.55;
      py = r.top + r.height / 2;
      show(row);
      target();
      kick();
      return true;
    };
    const onLeave = () => {
      inside = false;
      // Keyboard focus is still on a row: go back to it rather than hide.
      const focused = list.querySelector("a:focus-visible");
      if (!focused || !placeAtFocus(focused)) hide();
    };
    const onFocusIn = (e) => {
      if (e.target.matches?.(":focus-visible")) placeAtFocus(e.target);
    };
    const onFocusOut = (e) => {
      // Focus moving straight to another row: focusin swaps the shot, no hide in between.
      if (e.relatedTarget && list.contains(e.relatedTarget) && e.relatedTarget.closest("[data-row]")) return;
      if (!inside) hide();
    };
    list.addEventListener("pointermove", onMove);
    list.addEventListener("pointerleave", onLeave);
    list.addEventListener("focusin", onFocusIn);
    list.addEventListener("focusout", onFocusOut);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      list.removeEventListener("pointermove", onMove);
      list.removeEventListener("pointerleave", onLeave);
      list.removeEventListener("focusin", onFocusIn);
      list.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [listRef, reduced, filter]);

  return (
    <div
      ref={boxRef}
      data-preview=""
      aria-hidden="true"
      style={{ width: W, height: H, opacity: 0, transition: reduced ? "none" : "opacity 0.2s ease" }}
      className="pointer-events-none fixed left-0 top-0 z-[60] overflow-hidden border border-rule bg-[#06142A] will-change-transform"
    >
      <img ref={imgRef} alt="" width={1440} height={900} decoding="async" className="h-full w-full object-cover object-top" />
      <div ref={buildRef} hidden className="tokens-dark absolute inset-0">
        <UpcomingBuild />
      </div>
    </div>
  );
}
