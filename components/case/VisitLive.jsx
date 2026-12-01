// "VISIT LIVE ↗": the filled electric pill (revisions R8). The project's own
// href, in a new tab. Shown in the brief and again at the end of the media
// run. Text colour is picked for AA on the fill in both themes: white on
// #2563EB is 5.17:1 (light); on #3B82F6 white would be 3.68:1, so the dark
// theme takes the page-background navy (#06142A), 5.00:1. The outline sits
// off the pill so the electric focus ring still shows against its own fill.
const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";

// Reused by /services' Recent Work rows (revisions R9): `label` and `arrow`
// swap the words, `srText` the screen-reader tail, and `newTab={false}` is for
// a same-site link (the portfolio's own row), which then has no target.
export default function VisitLive({ href, className = "", label = "Visit live", arrow = "↗", srText = " (opens in a new tab)", newTab = true, ...rest }) {
  return (
    <a
      href={href}
      {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
      data-hover
      data-visit-live=""
      className={`${MONO} inline-flex items-center gap-3 whitespace-nowrap rounded-full bg-electric px-6 py-3.5 text-white shadow-[0_10px_24px_-14px_rgb(var(--c-electric)/0.9)] outline-offset-4 transition-[transform,box-shadow] duration-300 ease-out hover:shadow-[0_18px_30px_-14px_rgb(var(--c-electric)/0.9)] motion-safe:hover:-translate-y-0.5 dark:text-ivory ${className}`}
    >
      {label} <span aria-hidden="true">{arrow}</span>
      <span className="sr-only">{srText}</span>
    </a>
  );
}
