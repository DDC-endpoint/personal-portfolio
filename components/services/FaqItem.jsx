"use client";
import { useEffect, useRef } from "react";

// One FAQ item (docs/v5/design.md § 5.1, § 10): native details/summary, so it
// works without JS. With JS and motion allowed it opens with a smooth height
// change and the answer rises and fades in. Body copy never decodes.
//
// - Height: where `interpolate-size` and `::details-content` are supported the
//   CSS does it (globals.css, [data-faq]); otherwise it is a measured height,
//   animated here with the Web Animations API (the item's closed and open
//   heights are read in one synchronous step, so nothing paints between).
// - Reduced motion: no height animation (CSS) and no rise (here); it just
//   opens.

const RISE_MS = 450;
const HEIGHT_MS = 400;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const motionOk = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const cssHeight = () => CSS.supports("interpolate-size", "allow-keywords") && CSS.supports("selector(::details-content)");

export default function FaqItem({ q, a }) {
  const ref = useRef(null);
  const textRef = useRef(null);
  const stop = useRef(() => {});
  const anim = useRef(null);
  const target = useRef(null);

  useEffect(() => () => {
    stop.current();
    anim.current?.cancel();
  }, []);

  // Body copy never decodes (revision round 2, reversing round 1's ruling 56):
  // the answer rises and fades in. Its text is real throughout.
  const rise = () => {
    const p = textRef.current;
    if (!p || typeof p.animate !== "function") return;
    stop.current();
    const a2 = p.animate(
      [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
      { duration: RISE_MS, easing: EASE },
    );
    stop.current = () => {
      a2.cancel();
      stop.current = () => {};
    };
  };

  // The measured-height path: only when the CSS can't do it.
  const onSummaryClick = (e) => {
    const d = ref.current;
    if (!d || !motionOk() || cssHeight() || typeof d.animate !== "function") return;
    e.preventDefault();
    // The direction comes from the target state (d.open stays true while a
    // close animates, so a second click mid-close reopens).
    const opening = !(target.current ?? d.open);
    target.current = opening;
    const from = d.offsetHeight; // mid-animation: where it is now
    anim.current?.cancel();
    d.open = opening || d.open;
    let end = d.offsetHeight; // the open height
    if (!opening) {
      // closing: down to the summary's row and the item's bottom padding
      const sum = d.firstElementChild.getBoundingClientRect();
      end = sum.bottom - d.getBoundingClientRect().top + parseFloat(getComputedStyle(d).paddingBottom);
    }
    const a2 = d.animate([{ height: `${from}px` }, { height: `${end}px` }], { duration: HEIGHT_MS, easing: EASE });
    d.style.overflow = "hidden";
    anim.current = a2;
    const done = () => {
      d.style.overflow = "";
      if (anim.current === a2) anim.current = null;
      if (target.current === opening) target.current = null;
      if (!opening && anim.current === null) d.open = false;
    };
    a2.onfinish = done;
    a2.oncancel = () => {
      if (anim.current === a2) d.style.overflow = "";
    };
  };

  const onToggle = () => {
    const d = ref.current;
    if (d?.open && motionOk()) rise();
    else stop.current();
  };

  return (
    <details ref={ref} data-faq="" onToggle={onToggle} className="group border-t border-rule py-6 first:border-t-0">
      <summary
        data-hover
        onClick={onSummaryClick}
        className="flex items-center justify-between gap-6 cursor-pointer list-none font-display text-xl md:text-2xl text-ink [&::-webkit-details-marker]:hidden"
      >
        <h3 className="font-normal">{q}</h3>
        <span aria-hidden="true" className="font-mono text-electric text-2xl leading-none transition-transform duration-300 group-open:rotate-45">
          +
        </span>
      </summary>
      <p ref={textRef} className="relative mt-4 max-w-2xl text-base md:text-lg text-ink-soft leading-relaxed">
        {a}
      </p>
    </details>
  );
}
