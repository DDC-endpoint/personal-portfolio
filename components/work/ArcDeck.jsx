"use client";
import { useEffect, useLayoutEffect, useRef } from "react";

// The phone deck (docs/v5/design.md § 6.3): Selected Work's cards as a
// horizontal swipe deck, dragged with inertia, snapping to a card. Used below
// md and on the "lite" tier; on "full" its cards are the WebGL scene (bent as
// they move), on "lite" they're the DOM list. Either way this owns only the
// gesture and the position (in cards, 0..count-1, fractional while moving):
// SelectedWork draws from onPosition.
//
// - Gesture: pointer events of any type. A drag counts once it moves 8 px
//   more across than down; until then (and for a vertical move) the page
//   scrolls as usual: touch-action pan-y leaves the vertical pan to the
//   browser. Past the ends it gives with resistance.
// - Release: the last ~100 ms of movement project the position forward
//   (the inertia); it lands on the nearest card to that, and at least one
//   card on from where the drag began if the drag went a sixth of a card.
//   The landing eases in over a few frames.
// - A tap is left alone (the link, or the scene's pick, takes it); the click
//   that ends a drag is swallowed.
// - `start`: the card it starts at (Back from a card's zoom returns to it).
// - `api` (a ref) gets goTo(i), for keyboard focus. `pitch()` is the
//   distance in px between two cards. With `enabled` false it does nothing
//   (the section is in another mode), but stays mounted so the scene under
//   it never remounts.
const DRAG_PX = 8;
const RESIST = 0.35;
const FLING_MS = 180; // how far ahead the release's speed projects
const SETTLE = 12; // 1/s

export default function ArcDeck({ enabled, count, pitch, onPosition, api, start = 0, className = "", children }) {
  const ref = useRef(null);
  const s = useRef({ pos: start, target: start, raf: 0, drag: null, swallow: false, last: 0 });
  const live = useRef({ enabled, count, pitch, onPosition });
  useLayoutEffect(() => {
    live.current = { enabled, count, pitch, onPosition };
  });

  useEffect(() => {
    const el = ref.current;
    const st = s.current;
    const hi = () => Math.max(0, live.current.count - 1);
    const set = (pos) => {
      st.pos = pos;
      live.current.onPosition(pos);
    };
    const stop = () => {
      cancelAnimationFrame(st.raf);
      st.raf = 0;
    };
    const step = (now) => {
      const dt = st.last ? Math.min((now - st.last) / 1000, 0.1) : 1 / 60;
      st.last = now;
      let pos = st.pos + (st.target - st.pos) * (1 - Math.exp(-dt * SETTLE));
      if (Math.abs(st.target - pos) < 0.002) pos = st.target;
      set(pos);
      st.raf = pos === st.target ? 0 : requestAnimationFrame(step);
    };
    const goTo = (i) => {
      st.target = Math.min(hi(), Math.max(0, Math.round(i)));
      if (st.raf || st.pos === st.target) return;
      st.last = 0;
      st.raf = requestAnimationFrame(step);
    };
    if (api) api.current = { goTo, position: () => st.pos };

    const onDown = (e) => {
      if (!live.current.enabled || !e.isPrimary || e.button > 0) return;
      st.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pos0: st.pos, moving: false, trail: [{ t: e.timeStamp, x: e.clientX }] };
    };
    const onMove = (e) => {
      const d = st.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      if (!d.moving) {
        if (Math.abs(dy) > DRAG_PX && Math.abs(dy) >= Math.abs(dx)) {
          st.drag = null; // a vertical move: the page's
          return;
        }
        if (Math.abs(dx) <= DRAG_PX) return;
        d.moving = true;
        stop();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {}
      }
      const p = live.current.pitch() || 1;
      let pos = d.pos0 - dx / p;
      if (pos < 0) pos *= RESIST;
      else if (pos > hi()) pos = hi() + (pos - hi()) * RESIST;
      set(pos);
      d.trail.push({ t: e.timeStamp, x: e.clientX });
      while (d.trail.length > 2 && e.timeStamp - d.trail[0].t > 100) d.trail.shift();
    };
    const onUp = (e) => {
      const d = st.drag;
      if (!d || e.pointerId !== d.id) return;
      st.drag = null;
      if (!d.moving) return;
      st.swallow = true;
      setTimeout(() => (st.swallow = false), 0);
      const p = live.current.pitch() || 1;
      const a = d.trail[0];
      const b = d.trail[d.trail.length - 1];
      const v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0; // px/ms
      let to = Math.round(st.pos - (Number.isFinite(v) ? v : 0) * (FLING_MS / p));
      const from = Math.round(d.pos0);
      const dx = e.clientX - d.x0;
      if (to === from && Math.abs(dx) > p / 6) to = from - Math.sign(dx);
      goTo(to);
    };
    const onCancel = (e) => {
      if (st.drag && e.pointerId === st.drag.id) {
        const moving = st.drag.moving;
        st.drag = null;
        if (moving) goTo(st.pos);
      }
    };
    // The cards are links, and a mouse drag on a link starts the browser's own
    // link drag (which cancels the pointer): the deck's drag takes its place.
    const onDragStart = (e) => {
      if (live.current.enabled) e.preventDefault();
    };
    const onClick = (e) => {
      if (!st.swallow) return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("click", onClick, true);
    el.addEventListener("dragstart", onDragStart);
    return () => {
      stop();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("dragstart", onDragStart);
      if (api) api.current = null;
    };
  }, [api]);

  // Out of deck mode: back to the first card, at rest.
  useEffect(() => {
    if (enabled) return;
    const st = s.current;
    cancelAnimationFrame(st.raf);
    st.raf = 0;
    st.drag = null;
    st.pos = st.target = 0;
  }, [enabled]);

  return (
    <div ref={ref} data-arc-deck={enabled ? "" : undefined} className={`${enabled ? "touch-pan-y touch-pinch-zoom select-none" : ""} ${className}`}>
      {children}
    </div>
  );
}
