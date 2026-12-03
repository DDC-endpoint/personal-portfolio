"use client";
import { useEffect, useRef } from "react";
import { getLenis, onLenis } from "@/lib/lenis";
import BrowserFrame from "@/components/projects/BrowserFrame";
import Enter from "./Enter";
import Shot from "@/components/Shot";
import { SIZES } from "@/lib/shots";

// The tilted mosaic of page shots (docs/v5/design.md § 9) inside ONE browser
// window (three dots and the project's address, Q6; the shots carry no bars of
// their own, which replaces R8's frame per shot): a grid rotated in
// CSS 3D that drifts as the page scrolls. Transforms only, written straight to
// the element (no React state per frame), from the scroll event of Lenis (the
// page's one scroll source; the window's own when Lenis is absent, as under
// reduced motion) and only while the mosaic is on screen. Reduced motion: the
// tilt stays, the drift doesn't. The server HTML has every image.
const TILT = "rotateX(54deg) rotateZ(-16deg)";
const DRIFT = 120; // px each way, across the mosaic's pass through the viewport

// `sizes`: { src: sizes } for a tile whose page shows elsewhere on the page
// too (CaseMedia), so both pick the same file; else SIZES.mosaic.
export default function Mosaic({ shots, sizes = {}, domain, title }) {
  const frameRef = useRef(null);
  const gridRef = useRef(null);

  useEffect(() => {
    const frame = frameRef.current;
    const grid = gridRef.current;
    if (!frame || !grid || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let unLenis = () => {};
    let lenis = null;

    const paint = () => {
      const r = frame.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 as the frame's top enters the viewport, 1 as its bottom leaves.
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      const d = (p - 0.5) * 2 * DRIFT;
      grid.style.transform = `${TILT} translate3d(${(-d * 0.5).toFixed(1)}px, ${d.toFixed(1)}px, 0)`;
    };
    const bind = (next) => {
      lenis?.off("scroll", paint);
      lenis = next;
      if (visible) next ? next.on("scroll", paint) : window.addEventListener("scroll", paint, { passive: true });
    };
    const start = () => {
      visible = true;
      paint();
      if (lenis) lenis.on("scroll", paint);
      else window.addEventListener("scroll", paint, { passive: true });
    };
    const stop = () => {
      visible = false;
      lenis?.off("scroll", paint);
      window.removeEventListener("scroll", paint);
    };

    lenis = getLenis();
    unLenis = onLenis((next) => {
      if (visible) window.removeEventListener("scroll", paint);
      bind(next);
    });
    // Watch the reveal wipe round the mosaic, not the frame: a closed wipe's
    // clip-path hides the frame from the observer until the wipe has opened,
    // so the drift would start late and the grid would snap into place on
    // the first pass (an element's own clip-path doesn't clip its own
    // intersection; lib/eagerNear.js does the same).
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { rootMargin: "100px 0px" });
    io.observe(frame.closest('[data-enter="mask"]') ?? frame);
    window.addEventListener("resize", paint);
    return () => {
      io.disconnect();
      stop();
      unLenis();
      window.removeEventListener("resize", paint);
    };
  }, []);

  return (
    <Enter kind="mask">
      <div data-mosaic="">
        <BrowserFrame domain={domain} tall>
          <div ref={frameRef} className="relative h-[300px] overflow-hidden [perspective:1400px] md:h-[600px]">
            <div
              ref={gridRef}
              style={{ transform: TILT }}
              className="absolute left-1/2 top-1/2 grid w-[150%] -translate-x-1/2 -translate-y-1/2 grid-cols-3 gap-4 [transform-style:preserve-3d] will-change-transform md:w-[110%] md:gap-6"
            >
              {shots.map((src, i) => (
                <div key={src} className="relative aspect-[16/10] overflow-hidden rounded-md border border-rule bg-mist">
                  <Shot
                    src={src}
                    sizes={sizes[src] ?? SIZES.mosaic}
                    alt={`${title}, page ${i + 1}`}
                    width={1440}
                    height={900}
                    loading="lazy" data-near=""
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover object-top"
                  />
                </div>
              ))}
            </div>
          </div>
        </BrowserFrame>
      </div>
    </Enter>
  );
}
