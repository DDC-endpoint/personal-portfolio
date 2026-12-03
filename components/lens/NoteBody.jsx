import { LENS_NOTE } from "@/lib/lens";

// The note's words and link, in the centred card that follows the Lens.
export default function NoteBody() {
  return (
    <>
      <div data-note-count className="font-display text-5xl leading-none text-ink md:text-6xl">
        {LENS_NOTE.count} <span className="italic text-electric">frames</span>
      </div>
      <div>
        <p className="font-mono text-[10px] uppercase leading-[1.7] tracking-[0.14em] text-ink-faint">
          {LENS_NOTE.range}
          <br />
          {LENS_NOTE.note}
        </p>
        <a
          href={LENS_NOTE.href}
          target="_blank"
          rel="noopener noreferrer"
          data-hover
          className="group mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/60 bg-paper px-5 py-2 font-display text-2xl italic text-ink outline-offset-4 transition-colors duration-300 hover:border-electric hover:text-electric"
        >
          <span>{LENS_NOTE.handle}</span>
          <span aria-hidden="true" className="font-sans text-sm not-italic transition-transform duration-500 group-hover:translate-x-1">↗</span>
        </a>
      </div>
    </>
  );
}
