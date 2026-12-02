import { FULL, shotSources } from "@/lib/shots";

// A project shot as a <picture>: an AVIF source and a WebP <img>, each a
// srcset of the shot's sized copies (lib/shots.js), picked by `sizes`, which
// must be at least the width the image is drawn at (hover zooms and tilts
// included) times the use's sharpness factor (lib/shots.js → SIZES), or FULL
// for the shot's full-width copy alone (as sharp as the original). `src`
// stays the original: the fallback, and what the tests read.
//
// The <picture> is `display: contents` unless `pictureClassName` says
// otherwise, so the <img> lays out exactly as it did alone. Inside a
// ZoomShot it must make a box instead (a view-transition name needs one):
// the caller gives the <picture> the image's own box and transform, and the
// <img> fills it.
//
// With no sized copies (lib/shots.js → null: no asset map) it's the same
// <picture> around the <img> with its one src.
export default function Shot({ src, sizes, pictureClassName = "contents", ...img }) {
  const set = shotSources(src, sizes);
  if (sizes === FULL) sizes = "100vw"; // one candidate: any sizes picks it
  return (
    <picture className={pictureClassName}>
      {set?.avif && <source type="image/avif" srcSet={set.avif} sizes={sizes} />}
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={src} srcSet={set?.webp} sizes={set ? sizes : undefined} {...img} />
    </picture>
  );
}
