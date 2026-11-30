"use client";
import { useEffect, useRef } from "react";
import { scrambleText, TICK_MS } from "@/lib/decode";
import { onReveal } from "@/lib/motion";

// The 404's big number: it decodes out of noise once, when the page is
// revealed (one of the few places glyph noise is allowed: docs/v5/design.md
// § 5.1). The server HTML holds the real "404" in plain flow, so no-JS
// visitors, crawlers and reduced motion see it at once. While it runs, the
// real text keeps the layout but is hidden, and an aria-hidden overlay on top
// holds the noise, written straight to the DOM each tick; screen readers
// always read the real text. The root's data-decode is idle or done.

const DECODE_MS = 900;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function NotFoundNumber({ text = "404", className = "" }) {
  const root = useRef(null);
  const real = useRef(null);
  const overlay = useRef(null);

  useEffect(() => {
    const h = root.current;
    if (reduced()) {
      h.dataset.decode = "done";
      return;
    }
    let raf = 0;
    const off = onReveal(() => {
      const start = performance.now();
      let last = -Infinity;
      real.current.style.visibility = "hidden";
      const step = (now) => {
        const t = now - start;
        if (t >= DECODE_MS) {
          overlay.current.textContent = "";
          real.current.style.visibility = "";
          h.dataset.decode = "done";
          return;
        }
        if (now - last >= TICK_MS) {
          last = now;
          overlay.current.textContent = scrambleText(text, t / DECODE_MS);
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    return () => {
      off();
      cancelAnimationFrame(raf);
      if (real.current) real.current.style.visibility = "";
    };
  }, [text]);

  return (
    <h1 ref={root} data-decode="idle" className={`relative inline-block ${className}`}>
      <span ref={real} data-real>
        {text}
      </span>
      <span ref={overlay} data-overlay aria-hidden="true" className="pointer-events-none absolute inset-0 text-electric" />
    </h1>
  );
}
