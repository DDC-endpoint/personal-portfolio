"use client";
import { useEffect, useRef, useState } from "react";
import { onReveal } from "@/lib/motion";
import { whenInView } from "@/lib/inView";
import { armedSlug } from "@/components/transition/zoomState";

// A case-study entrance (docs/v5/design.md § 9): a block rises into place
// (kind "rise", for text and meta lines) or is uncovered by a mask wipe (kind
// "mask", for images and cards: never glyph noise). It plays once, when it
// enters the viewport and the curtain has cleared (lib/motion.js → onReveal),
// after `delay` ms. The start state is hidden only under the js: variant and
// with motion allowed (globals.css, "Case studies"), so the server HTML, no-JS
// visitors and reduced motion see everything at once. `zoom` (a slug, or a list of them): the
// block holds that project's zoom target, so a page reached by its zoom shows
// it at once (the zoom has just brought it in). Once a mask wipe has opened,
// `data-done` drops its clip-path (globals.css), so whatever hangs outside the
// box shows: a frame's drop shadow, a tight title's descenders.
export default function Enter({ kind = "rise", delay = 0, zoom, as: Tag = "div", className, style, children, ...rest }) {
  const ref = useRef(null);
  const [landed, setLanded] = useState(() => Boolean(zoom) && [].concat(zoom).includes(armedSlug()));
  const [done, setDone] = useState(landed);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLanded(true);
      return;
    }
    let off = () => {};
    const stop = whenInView(el, 0.08, () => {
      off = onReveal(() => setLanded(true));
    });
    return () => {
      stop();
      off();
    };
  }, []);

  // The wipe has run: on its transitionend, with a timer behind it in case the
  // event never comes (a tab in the background, a transition cut short).
  useEffect(() => {
    if (!landed || done || kind !== "mask") return;
    const el = ref.current;
    const end = (e) => {
      if (e.target === el && e.propertyName === "clip-path") setDone(true);
    };
    el.addEventListener("transitionend", end);
    const t = setTimeout(() => setDone(true), delay + 1400);
    return () => {
      el.removeEventListener("transitionend", end);
      clearTimeout(t);
    };
  }, [landed, done, kind, delay]);

  return (
    <Tag
      ref={ref}
      data-enter={kind}
      data-in={landed ? "" : undefined}
      data-done={kind === "mask" && done ? "" : undefined}
      className={className}
      style={{ ...style, "--in-delay": `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
