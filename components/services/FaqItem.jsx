"use client";
import { useEffect, useRef } from "react";
import { TICK_MS, scrambleText } from "@/lib/decode";

// One FAQ item (docs/v5/design.md § 5.1, § 10): native details/summary, so it
// works without JS. With JS and motion allowed it opens with a smooth height
// change and the answer decodes out of glyph noise over DECODE_MS (one of the
// few places glyph noise is allowed, because it is text).
//
// - Height: where `interpolate-size` and `::details-content` are supported the
//   CSS does it (globals.css, [data-faq]); otherwise it is a measured height,
//   animated here with the Web Animations API (the item's closed and open
//   heights are read in one synchronous step, so nothing paints between).
// - Decode: the paragraph keeps its real text throughout (the JSON-LD, screen
//   readers and a find-in-page all read it). While it decodes, the text is
//   transparent and an aria-hidden overlay on top holds the noise, removed
//   when it settles.
// - Reduced motion: no height animation (CSS) and no decode (here); it just
//   opens.

const DECODE_MS = 400;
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

  const decode = () => {
    const p = textRef.current;
    if (!p) return;
    stop.current();
    // Each word's box is locked to the real word's width, so the overlay
    // wraps exactly like the final text: nothing reflows or clips.
    const text = p.firstChild;
    const range = document.createRange();
    const overlay = document.createElement("span");
    overlay.setAttribute("aria-hidden", "true");
    overlay.setAttribute("data-noise", "");
    overlay.style.cssText = `position:absolute;inset:0;color:${getComputedStyle(p).color}`;
    // A word that can break at its hyphen ("on-page") gets one box per part,
    // each keeping its hyphen, so the box never spans two lines.
    const words = [];
    let prevEnd = 0;
    for (const m of a.matchAll(/[^\s-]*-+|[^\s-]+/g)) {
      range.setStart(text, m.index);
      range.setEnd(text, m.index + m[0].length);
      const w = document.createElement("span");
      const width = range.getBoundingClientRect().width;
      w.style.cssText = `display:inline-block;width:${width}px;overflow:clip;overflow-clip-margin:4px;white-space:nowrap`;
      // the text sits in an inner span that gets scaled: a clip box clips in its
      // own (unscaled) space, so scaling the box itself would still slice it
      const inner = document.createElement("span");
      inner.style.cssText = "display:inline-block;transform-origin:left";
      w.appendChild(inner);
      if (m.index > prevEnd) overlay.appendChild(document.createTextNode(a.slice(prevEnd, m.index)));
      overlay.appendChild(w);
      words.push({ el: inner, at: m.index, len: m[0].length, width });
      prevEnd = m.index + m[0].length;
    }
    p.setAttribute("data-decoding", "");
    p.appendChild(overlay);
    const t0 = performance.now();
    const draw = () => {
      const noisy = scrambleText(a, Math.min(1, (performance.now() - t0) / DECODE_MS));
      for (const w of words) {
        const t = noisy.slice(w.at, w.at + w.len);
        if (w.el.textContent !== t) w.el.textContent = t;
        w.el.style.transform = ""; // measured unscaled
      }
      // Wide glyphs (# % W @) squeeze to fit their word's box rather than
      // being cut: all reads after all writes, one layout.
      // (a Range, not scrollWidth: an overflow:clip box reports its own width)
      const fit = words.map((w) => {
        range.selectNodeContents(w.el);
        return Math.min(1, w.width / (range.getBoundingClientRect().width || 1));
      });
      words.forEach((w, i) => {
        w.el.style.transform = fit[i] < 1 ? `scaleX(${fit[i]})` : "";
      });
    };
    draw();
    const id = setInterval(draw, TICK_MS);
    const end = setTimeout(() => stop.current(), DECODE_MS);
    stop.current = () => {
      clearInterval(id);
      clearTimeout(end);
      overlay.remove();
      p.removeAttribute("data-decoding");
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
    if (d?.open && motionOk()) decode();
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
