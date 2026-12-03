// The 404 for every URL no route matches. With two root layouts — (site) and
// (lab) — there's no top-level layout, and a not-found.jsx inside (site) only
// renders client-side: Next sent an empty error shell, so the layout's
// pre-paint script never ran, <html> never got `js` or `dark`, and the curtain
// (nojs:hidden) stayed hidden on every page after it. global-not-found
// (next.config.mjs → experimental.globalNotFound) is Next's answer for
// multiple root layouts: it returns a whole document, so it reuses the site's
// root layout, theme script, curtain, fonts and cursor included.
//
// V5: a big "404" that wipes in (WipeLines), one short line and three links home
// (docs/v5/design.md § 10). The 404 is its own document tree, so a link is a
// full load: the curtain covers, the page loads under it, the short loader
// resolves and the curtain lifts (Damian, 2026-10-28). No Nav or Footer: the
// three links are the way out.
import RootLayout from "./(site)/layout";
import { DecodeLabel } from "@/components/Scramble";
import WipeLines from "@/components/WipeLines";

export const metadata = {
  title: "Page not found | Damian De Cruz",
};

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/portfolio", label: "Work" },
  { href: "/services", label: "Services" },
];

export default function GlobalNotFound() {
  return (
    <RootLayout>
      <main className="grid min-h-screen place-items-center px-6 py-24">
        <div className="text-center">
          {/* COPY DRAFT — Damian approves */}
          <DecodeLabel className="section-label">Page not found</DecodeLabel>
          <WipeLines as="h1" className="mt-6 block font-display text-[clamp(7rem,28vw,18rem)] leading-[0.9] tracking-tightest text-ink">
            404
          </WipeLines>
          {/* COPY DRAFT — Damian approves */}
          <p className="mx-auto mt-6 max-w-md text-lg leading-relaxed text-ink-soft">
            That page doesn’t exist, or it has moved. These will get you somewhere.
          </p>
          <nav aria-label="Where to go" className="mt-10 flex flex-wrap justify-center gap-x-8 gap-y-3 font-mono text-sm uppercase tracking-[0.15em]">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} className="link-line text-electric">
                {l.label}
              </a>
            ))}
          </nav>
        </div>
      </main>
    </RootLayout>
  );
}
