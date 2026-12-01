import Enter from "../case/Enter";

// One /services offer (revisions R11): a compact raised card with the mono
// number, serif title, description, three bullets and the price with its
// timeline at the foot. The card rises in (Enter, "rise") and its text comes
// with it: nothing inside wipes or decodes on its own.
//
// Hover lifts the body and gives it an electric edge; keyboard focus inside
// the card gives the same edge plus a ring. The lift is transforms only, and
// stays still under reduced motion and on touch (the same media rules as the
// Recent Work frame's TiltFrame: no hover or a coarse pointer gets nothing).
export default function OfferCard({ s, delay }) {
  return (
    <Enter data-offer="" delay={delay} className="h-full">
      <div
        data-offer-body=""
        className="flex h-full flex-col border border-rule bg-paper p-6 transition-[transform,border-color,box-shadow] duration-300 ease-out focus-within:border-electric focus-within:ring-2 focus-within:ring-electric/40 can-hover:hover:border-electric can-hover:hover:shadow-[0_18px_30px_-20px_rgb(var(--c-electric)/0.55)] motion-safe:can-hover:hover:-translate-y-1"
      >
        <span className="font-mono text-[11px] tracking-[0.2em] text-ink-soft">({s.n})</span>
        <h4 className="mt-3 font-display text-2xl leading-tight text-ink md:text-[1.7rem]">{s.title}</h4>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{s.desc}</p>
        <ul className="mt-4 flex flex-col gap-1.5">
          {s.includes.map((it) => (
            <li key={it} className="flex items-baseline gap-2 text-sm text-ink-soft">
              <span className="text-electric">—</span>
              <span>{it}</span>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-5">
          <div className="border-t border-rule pt-4">
            <div className="font-display text-2xl text-ink">{s.fromLKR}</div>
            <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint">
              to start · intl from {s.fromUSD}
            </div>
            <div className="mt-3 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-electric" />
              {s.turnaround}
            </div>
          </div>
        </div>
      </div>
    </Enter>
  );
}
