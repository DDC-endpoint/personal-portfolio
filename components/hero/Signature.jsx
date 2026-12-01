import { SIGNATURE } from "@/lib/signature";

// The designed signature (scripts/build-signature.mjs: "DDC" set in EMS
// Allure, a single-stroke version of Allura, both SIL OFL 1.1, CREDITS.md,
// reshaped by rule: a tall first D dropping below the baseline, a fast "DC",
// and a long straight rising underline drawn last). Never anyone's real
// signature.
//
// Each stroke is a <path> with pathLength 1, in drawing order, so a caller can
// draw it like a pen with its dash: stroke-dasharray 1 2 and a dash offset of
// 1 - drawn (components/hero/useHeroExit.js, the hero's copy). With no dash it
// is whole, as About's card shows it. Two layers: a halo in the card's own
// surface (mist, the bg-mist of the card in About.jsx and of the hero's
// [data-hero-card]) under the electric ink, so the line reads over the navy
// hoodie and blends into the card where it crosses the background.
// Decorative (the name is the page's own text): aria-hidden.
const HALO = 2.4;

export default function Signature({ className = "", ...rest }) {
  const [, , w, h] = SIGNATURE.viewBox;
  const paths = SIGNATURE.strokes.map((s, i) => <path key={i} d={s.d} pathLength={1} data-len={s.len} />);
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
      <g data-sign-halo="" className="stroke-mist" strokeWidth={SIGNATURE.stroke * HALO}>
        {paths}
      </g>
      <g data-sign-ink="" className="stroke-electric" strokeWidth={SIGNATURE.stroke}>
        {paths}
      </g>
    </svg>
  );
}

// Where the signature sits on the square card, as shares of the card: across
// its lower part, over the hoodie.
export const SIGN_BOX = "absolute left-[10%] w-[74%] bottom-[4%]";
