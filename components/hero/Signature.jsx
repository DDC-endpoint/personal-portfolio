import { SIGNATURE } from "@/lib/signature";

// Damian's signature (lib/signature.js: his own hand, fitted as smooth pen
// strokes), on About's card.
//
// Each stroke is a <path> with pathLength 1, in drawing order, so a caller can
// draw it like a pen with its dash: stroke-dasharray 1 2 and a dash offset of
// 1 - drawn (components/hero/useHeroExit.js draws About's card's copy once
// the card lands, globals.css holds it undrawn until then). With no dash it
// is whole, as no-JS and reduced motion show it. One line in the theme's
// accent (electric, which each theme sets), with no halo. Decorative (the
// name is the page's own text): aria-hidden.
export default function Signature({ className = "", ...rest }) {
  const [, , w, h] = SIGNATURE.viewBox;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      <g data-sign-ink="" className="stroke-electric" strokeWidth={SIGNATURE.stroke}>
        {SIGNATURE.strokes.map((s, i) => (
          <path key={i} d={s.d} pathLength={1} data-len={s.len} />
        ))}
      </g>
    </svg>
  );
}

// Where the signature sits on About's 4:5 card, as shares of the card: across
// its lower part, over the hoodie, tilted 6° anticlockwise about its centre.
export const SIGN_BOX = "absolute left-[11%] w-[75%] bottom-[4%] -rotate-6";
