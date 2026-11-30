import WipeLines from "@/components/WipeLines";
import Enter from "./Enter";

// The brief (ivory): a "The brief" pill with the question the page answers,
// the statement as a cursor-wiped line, the first paragraph and "Visit live ↗"
// (the project's own href, in a new tab).
const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";

export default function CaseBrief({ project: p, study: c }) {
  return (
    <section data-case-brief="" aria-labelledby="case-statement" className="px-5 py-24 md:px-10 md:py-40">
      <div className="mx-auto max-w-[1500px]">
        <Enter kind="rise" className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <span className={`${MONO} rounded-full border border-ink px-4 py-2 text-ink`}>The brief</span>
          <p className="text-[17px] text-ink-soft">{c.brief}</p>
        </Enter>
        <WipeLines
          as="h2"
          id="case-statement"
          className="mt-8 max-w-[18ch] font-display text-[clamp(44px,7.5vw,118px)] leading-[0.95] tracking-[-0.015em] text-ink md:mt-12 md:max-w-[22ch]"
        >
          {c.statement}
        </WipeLines>
        <div className="mt-12 grid grid-cols-12 items-end gap-x-6 gap-y-8 md:mt-16">
          <Enter kind="rise" className="col-span-12 md:col-span-6 md:col-start-5">
            <p className="text-[17px] leading-relaxed text-ink-soft md:text-[19px]">{c.paragraphs[0]}</p>
          </Enter>
          {p.href ? (
            <Enter kind="rise" delay={120} className="col-span-12 md:col-span-2 md:justify-self-end">
              <a
                href={p.href}
                target="_blank"
                rel="noopener noreferrer"
                data-hover
                className={`${MONO} inline-flex items-center gap-3 rounded-full border border-ink px-5 py-3 text-ink transition-colors duration-500 hover:bg-ink hover:text-ivory`}
              >
                Visit live <span aria-hidden="true">↗</span>
              </a>
            </Enter>
          ) : null}
        </div>
      </div>
    </section>
  );
}
