import { photoSources } from "@/lib/photos";

// A Lens photo as a <picture>: an AVIF source and a WebP <img>, each a srcset
// of the photo's sized copies (lib/photos.js), picked by `sizes`. `src` stays
// the original JPEG: the fallback. The <img> is the caller's (ref, class,
// loading, alt); it fills its box as next/image's `fill` did. The <picture>
// is display: contents, so the <img> lays out as it did alone. `min`: the
// narrowest copy offered (lib/photos.js → PHOTO_MIN).
export default function Photo({ src, sizes, min = 0, className = "", ...img }) {
  const set = photoSources(src, min);
  return (
    <picture className="contents">
      {set && <source type="image/avif" srcSet={set.avif} sizes={sizes} />}
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={src} srcSet={set?.webp} sizes={set ? sizes : undefined} decoding="async" className={`absolute inset-0 h-full w-full text-transparent ${className}`} {...img} />
    </picture>
  );
}
