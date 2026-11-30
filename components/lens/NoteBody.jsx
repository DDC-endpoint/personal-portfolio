import { LENS_NOTE } from "@/lib/lens";

// The note's words and link, in the grid's tile and the collage's card.
export default function NoteBody({ onLinkFocus }) {
  return (
    <>
      <div className="font-display text-4xl leading-none text-ink">
        {LENS_NOTE.count} <span className="italic text-electric">frames</span>
      </div>
      <div>
        <p className="font-mono text-[9px] uppercase leading-[1.6] tracking-[0.14em] text-ink-faint">
          {LENS_NOTE.range}
          <br />
          {LENS_NOTE.note}
        </p>
        <a
          href={LENS_NOTE.href}
          target="_blank"
          rel="noopener noreferrer"
          data-hover
          onFocus={onLinkFocus}
          className="group mt-2 inline-flex items-center gap-2 font-display text-2xl italic text-ink"
        >
          <span className="link-line">{LENS_NOTE.handle}</span>
          <span className="font-sans text-sm not-italic transition-transform duration-500 group-hover:translate-x-1">↗</span>
        </a>
      </div>
    </>
  );
}
