"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { useDevelop } from "./useDevelop";

// One framed photo in the § 07 DOM strip (revisions R7): a hairline border,
// an ivory mat, the photo and its caption under it, in the mat; a
// highlighter traces the frame clockwise on hover or keyboard focus (Damian).
// The whole tile is a button that opens the viewer. Every tile is the same
// 3:4 frame; its width is the strip's (components/Lens.jsx → TILE_W).
//
// The photo develops from a halftone print (useDevelop): along `axis` "x" on
// the pinned flat strip (as it slides in from the right), "y" in the plain
// row (as the row scrolls up into view). `eager`: the pinned strip asks for
// the photo once it's near; tiles slid off the side of its clipped frame are
// never in view for the browser's own lazy loading, so would only load as
// they slid in.

const TAP_MS = 350; // touch: the quick trace runs, then the viewer opens

export default function LensTile({ frame, index, onOpen, axis = "y", eager = false }) {
  const ref = useRef(null);
  const pointer = useRef("");
  const timers = useRef([]);
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  useDevelop({ rootRef: ref, canvasRef, imgRef, axis });

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const onClick = () => {
    if (pointer.current !== "touch") return onOpen(index);
    const el = ref.current;
    el.setAttribute("data-tapped", "");
    timers.current.push(
      setTimeout(() => onOpen(index), TAP_MS),
      setTimeout(() => el.removeAttribute("data-tapped"), TAP_MS + 550)
    );
  };

  const { n, caption, month } = frame;
  return (
    <button
      ref={ref}
      type="button"
      data-frame={n}
      aria-label={`Frame ${n}: ${caption}, ${month}. Open viewer`}
      onPointerDown={(e) => (pointer.current = e.pointerType)}
      onKeyDown={() => (pointer.current = "")}
      onClick={onClick}
      className="group relative flex w-full cursor-pointer flex-col border border-rule bg-ivory p-2 text-left"
    >
      <div data-photo className="relative aspect-3/4 w-full overflow-hidden bg-mist">
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <Image
          ref={imgRef}
          src={frame.src}
          alt={`${caption}, ${month}`}
          fill
          loading={eager ? "eager" : "lazy"}
          sizes="(min-width: 768px) 26vw, 64vw"
          className="object-cover"
        />
      </div>
      <p
        data-caption={n}
        aria-hidden="true"
        className="flex items-end justify-between gap-2 pt-2 pb-0.5 font-mono text-[9px] uppercase leading-[1.4] tracking-[0.12em] text-ink-faint md:text-[10px]"
      >
        <span>
          <b className="block font-medium text-ink-soft">Frame {n}</b>
          {caption}
        </span>
        <span className="shrink-0">{month}</span>
      </p>
      <svg
        data-highlight
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] overflow-visible"
      >
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          pathLength="1"
          className="fill-none stroke-electric [stroke-dasharray:1_1] [stroke-dashoffset:1] [stroke-width:1.5] [transition:stroke-dashoffset_.6s_cubic-bezier(.65,0,.35,1)] [vector-effect:non-scaling-stroke] group-hover:[stroke-dashoffset:0] group-focus-visible:[stroke-dashoffset:0] group-data-tapped:[stroke-dashoffset:0] group-data-tapped:[transition-duration:.35s]"
        />
      </svg>
    </button>
  );
}
