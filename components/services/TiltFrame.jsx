"use client";
import { useEffect, useRef } from "react";
import { FINE_HOVER } from "@/lib/motion";

// The browser frame's hover tilt (revisions R9): the frame leans up to MAX_DEG
// toward the cursor and lifts, with transforms only. The host (never
// transformed) holds the pointer listeners and a rect cached on pointerenter,
// resize and scroll; pointermove only does arithmetic and one style write, so
// it reads no layout. Reduced motion and touch (no hover, or a coarse
// pointer) stay still, following live changes. Keyboard focus on the row's
// Visit pill lifts the frame without a tilt (the `group-has` class).
const MAX_DEG = 6;
const LIFT_PX = 8;
const REDUCED = "(prefers-reduced-motion: reduce)";

export default function TiltFrame({ end = false, children }) {
  const host = useRef(null);
  const body = useRef(null);

  useEffect(() => {
    const h = host.current;
    const b = body.current;
    if (!h || !b) return;
    const lists = [REDUCED, FINE_HOVER].map((q) => window.matchMedia(q));
    const isStill = () => lists[0].matches || !lists[1].matches;
    let still = isStill();
    let rect = null;
    let over = false;
    let px = 0;
    let py = 0;
    let raf = 0;
    const measure = () => {
      rect = h.getBoundingClientRect();
    };
    const apply = () => {
      const x = Math.max(-1, Math.min(1, ((px - rect.left) / rect.width) * 2 - 1));
      const y = Math.max(-1, Math.min(1, ((py - rect.top) / rect.height) * 2 - 1));
      b.style.transform = `perspective(1100px) translate3d(0, -${LIFT_PX}px, 0) rotateX(${(-y * MAX_DEG).toFixed(2)}deg) rotateY(${(x * MAX_DEG).toFixed(2)}deg)`;
    };
    const reset = () => {
      over = false;
      b.style.transform = "";
    };
    const onEnter = (e) => {
      if (still) return;
      over = true;
      b.style.transition = ""; // back to the CSS ease after a pointerdown
      px = e.clientX;
      py = e.clientY;
      measure();
      apply(); // at rest: a pointer that arrives and stays still gets the lift and tilt
    };
    const onMove = (e) => {
      if (still || !over || !rect) return;
      px = e.clientX;
      py = e.clientY;
      apply();
    };
    const onDown = () => {
      // The click's zoom snapshots the frame a moment later: drop the tilt at once, with no ease.
      over = false;
      b.style.transition = "none";
      b.style.transform = "";
      void b.offsetWidth; // flush, so the untilted style is what the snapshot sees
    };
    // Scrolling moves the frame under a still pointer: re-measure once per frame
    // and re-aim from the last pointer position.
    const onScrollOrResize = () => {
      if (!over || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!over) return;
        measure();
        apply();
      });
    };
    const onChange = () => {
      still = isStill();
      if (still) reset();
    };
    h.addEventListener("pointerenter", onEnter);
    h.addEventListener("pointermove", onMove);
    h.addEventListener("pointerleave", reset);
    h.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    lists.forEach((m) => m.addEventListener("change", onChange));
    return () => {
      h.removeEventListener("pointerenter", onEnter);
      h.removeEventListener("pointermove", onMove);
      h.removeEventListener("pointerleave", reset);
      h.removeEventListener("pointerdown", onDown);
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize);
      lists.forEach((m) => m.removeEventListener("change", onChange));
    };
  }, []);

  return (
    <div ref={host} data-tilt-host className={`max-w-[max(20rem,calc((55svh-34px)*1.6))] ${end ? "md:ml-auto" : ""}`}>
      <div
        ref={body}
        data-tilt
        className="transition-transform duration-300 ease-out will-change-transform motion-safe:group-has-[:focus-visible]/row:[transform:translate3d(0,-8px,0)]"
      >
        {children}
      </div>
    </div>
  );
}
