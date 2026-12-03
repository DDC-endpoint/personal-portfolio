// A phone around a 390×844 shot: a rounded bezel, a speaker slot, the shot
// at the phone's own aspect ratio. Decorative chrome; the image carries the
// alt text. The sibling of BrowserFrame (components/projects/BrowserFrame.jsx).
// `sizes`: the shot's drawn width (lib/shots.js → SIZES.phone, CaseMedia's).
import Shot from "@/components/Shot";
import { SIZES } from "@/lib/shots";

export default function PhoneFrame({ src, alt, sizes = SIZES.phone, className = "" }) {
  return (
    <div
      data-phone-frame=""
      className={`relative overflow-hidden rounded-[34px] border border-rule bg-paper p-[10px] shadow-[0_24px_60px_-30px_rgb(11_31_58/0.35)] dark:shadow-[0_24px_60px_-30px_rgb(0_0_0/0.6)] ${className}`}
    >
      <div className="relative aspect-[390/844] overflow-hidden rounded-[26px] bg-mist">
        <Shot src={src} sizes={sizes} alt={alt} width={390} height={844} loading="lazy" data-near="" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
        <span aria-hidden="true" className="absolute left-1/2 top-2 h-[5px] w-[56px] -translate-x-1/2 rounded-full bg-ink/20" />
      </div>
    </div>
  );
}
