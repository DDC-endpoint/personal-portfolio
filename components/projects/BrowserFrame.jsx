// A minimal browser window around each Projects card: three dots and the
// site's domain in a mono address bar (34 px tall, STRIP.CHROME_PX), over a
// 16:10 shot area that matches the 1440×900 screenshots. `fill` makes the
// whole window 16:10 instead (Selected Work's cards, R6): the chrome stays
// and the shot area takes the rest, cropped from the top by its image.
// `tall` drops the 16:10 so the children set the height (the case study's
// mosaic window, Q6).
// The chrome is decorative; the card's link carries the accessible name.
// `before` and `after` sit either side of the domain in the address pill
// (/portfolio's status dot and typing caret).

export default function BrowserFrame({ domain, addressRef, before, after, fill = false, tall = false, children }) {
  return (
    <div className={`overflow-hidden rounded-md border border-rule bg-paper shadow-[0_24px_60px_-30px_rgb(11_31_58/0.35)] dark:shadow-[0_24px_60px_-30px_rgb(0_0_0/0.6)] ${fill ? "flex aspect-[16/10] flex-col" : ""}`}>
      <div aria-hidden="true" data-chrome className="flex h-[34px] shrink-0 items-center gap-3 border-b border-rule px-3">
        <span className="flex shrink-0 gap-1.5">
          <span className="h-2 w-2 rounded-full bg-ink/15" />
          <span className="h-2 w-2 rounded-full bg-ink/15" />
          <span className="h-2 w-2 rounded-full bg-ink/15" />
        </span>
        <span className="mx-auto flex min-w-0 max-w-[70%] items-center gap-1.5 rounded-full bg-mist px-3 py-0.5 font-mono text-[10px] tracking-[0.06em] text-ink-soft">
          {before}
          <span ref={addressRef} data-address className="min-w-0 truncate">
            {domain}
          </span>
          {after}
        </span>
        <span className="w-[36px] shrink-0" />
      </div>
      <div data-shot-area className={`relative overflow-hidden ${fill ? "min-h-0 flex-1" : tall ? "" : "aspect-[16/10]"}`}>
        {children}
      </div>
    </div>
  );
}
