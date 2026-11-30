"use client";
import { useEffect, useRef, useState } from "react";
import { onReveal } from "@/lib/motion";
import { useArmed } from "@/components/transition/zoomState";

// A case-study entrance (docs/v5/design.md § 9): a block rises into place
// (kind "rise", for text and meta lines) or is uncovered by a mask wipe (kind
// "mask", for images and cards: never glyph noise). It plays once, when it
// enters the viewport and the curtain has cleared (lib/motion.js → onReveal),
// after `delay` ms. The start state is hidden only under the js: variant and
// with motion allowed (globals.css, "Case studies"), so the server HTML, no-JS
// visitors and reduced motion see everything at once. `zoom` (a slug, or a list of them): the
// block holds that project's zoom target, so a page reached by its zoom shows
// it at once (the zoom has just brought it in).
export default function Enter({ kind = "rise", delay = 0, zoom, as: Tag = "div", className, style, children, ...rest }) {
  const ref = useRef(null);
  const armed = useArmed();
  const [landed, setLanded] = useState(() => Boolean(zoom) && [].concat(zoom).includes(armed));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLanded(true);
      return;
    }
    let off = () => {};
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        off = onReveal(() => setLanded(true));
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      off();
    };
  }, []);

  return (
    <Tag
      ref={ref}
      data-enter={kind}
      data-in={landed ? "" : undefined}
      className={className}
      style={{ ...style, "--in-delay": `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
