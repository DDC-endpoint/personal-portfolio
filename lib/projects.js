// Every project, newest first (Damian, 2026-10-28; Interact District 3220
// launched and went to the top, 2026-11-15), as /portfolio lists them.
// Home's § 04 strip shows five of them (HOME_STRIP), numbered by the strip.
// Copy is from docs/v3/copy.md. Live cards carry a screenshot
// (public/projects/<slug>.webp, made by `npm run capture-projects`). All
// eight are live (V5: ai-studio launched, 2026-11-30). ai-studio is the
// exception: it sits behind a login, so its shot is one Damian supplied
// (metadata stripped). Each project's case study (/work/<slug>) is in
// lib/caseStudies.js.
//
// The upcoming path stays for the next one (docs/v5/design.md § 9): add it
// with upcoming({ n, slug, title, year, cats, blurb, domain }). An upcoming
// project has no link, no screenshot and no case study: its cards (the
// /portfolio grid and list, Home's arc) show UpcomingBuild's build loop and
// aren't links, and it has no /work/<slug> page, no sitemap entry, no zoom
// and no place in "More projects" (caseStudyProjects below). Nothing of an
// unreleased client design goes in this public repo. When it launches, make
// it live({ ... }) with an href, a shot and a case study.

import { asset } from "./assets.js";

export const live = (p) => ({
  status: "live",
  self: false,
  shot: asset(`/projects/${p.slug}.webp`),
  ...p,
});
export const upcoming = (p) => ({
  status: "upcoming",
  self: false,
  href: null,
  shot: null,
  tags: [],
  ...p,
  cats: [...p.cats, "upcoming"],
});

export const PROJECTS = [
  live({
    n: "01",
    slug: "interact-district-3220",
    title: "Interact District 3220",
    year: "2026",
    cats: ["client"],
    blurb:
      "Website for Interact District 3220: about 3,500 students in more than 100 school clubs across Sri Lanka and the Maldives.",
    tags: ["Client Work", "Next.js", "Nonprofit"],
    href: "https://www.interactdistrict3220.org/",
    domain: "interactdistrict3220.org",
  }),
  live({
    n: "02",
    slug: "aloys-travels",
    title: "Aloys Travels",
    year: "2026",
    cats: ["client"],
    blurb: "Website for a travel company: clean booking flows and a design that sells the journey.",
    tags: ["Client Work", "Travel", "Design"],
    href: "https://aloys-travels.com/",
    domain: "aloys-travels.com",
  }),
  live({
    n: "03",
    slug: "danella-de-cruz",
    title: "Danella De Cruz",
    year: "2026",
    cats: ["client"],
    blurb:
      "Portfolio and booking site for a Colombo cover artist, putting her music, story and performance schedule on one clean stage.",
    tags: ["Next.js", "Client Work", "Music"],
    href: "https://danelladc.com",
    domain: "danelladc.com",
  }),
  live({
    n: "04",
    slug: "spades-solutions",
    title: "Spades Solutions",
    year: "2026",
    cats: ["client"],
    blurb: "Website for a growing solutions company, built to look sharp and turn visitors into enquiries.",
    // Not launched yet (Damian): the client design lives on GitHub Pages.
    tags: ["Client design · not launched", "Business", "Design"],
    href: "https://ddc-endpoint.github.io/spades-solutions/index.html",
    domain: "ddc-endpoint.github.io/spades-solutions",
  }),
  live({
    n: "05",
    slug: "kahatagaha-graphite",
    title: "Kahatagaha Graphite",
    year: "2026",
    cats: ["concept"],
    blurb:
      "Two homepage concepts for a Sri Lankan crystalline graphite producer, one dark and technical, one light and editorial, built from the same content and eleven material grades.",
    tags: ["HTML/CSS/JS", "Concept", "Design"],
    href: "https://ddc-endpoint.github.io/kgll-website/",
    domain: "ddc-endpoint.github.io/kgll-website",
  }),
  live({
    n: "06",
    slug: "portfolio",
    title: "This Portfolio",
    year: "2026",
    cats: ["personal"],
    blurb: "The site you're on: Next.js, Tailwind and Framer Motion, kept as a living journal of my work.",
    tags: ["Next.js", "Framer Motion", "Design"],
    href: "/",
    domain: "damiandc.com",
    self: true,
  }),
  live({
    n: "07",
    slug: "personal-dashboard",
    title: "Personal Dashboard",
    year: "2026",
    cats: ["personal"],
    blurb: "A self-updating homepage I open every morning, with RSS feeds, a reading queue and quick links.",
    tags: ["HTML/CSS/JS", "Static Site", "GitHub Pages"],
    href: "https://ddc-endpoint.github.io/personal-dashboard/",
    domain: "ddc-endpoint.github.io/personal-dashboard",
  }),
  live({
    n: "08",
    slug: "ai-studio",
    title: "ai-studio",
    year: "2026",
    cats: ["personal"],
    // COPY DRAFT — Damian approves (the upcoming card read "In the works · 2026").
    blurb: "A studio where a team drafts marketing posts with AI, refines them in plain words and keeps them in a shared library.",
    tags: [],
    href: "https://studio.damiandc.com/",
    domain: "studio.damiandc.com",
  }),
];

// Has it launched? Only a live project has a link, a shot and a case study.
export const isLive = (p) => p.status === "live";

// The projects with a case study page (/work/<slug>): the live ones. The
// page's static params, the sitemap, the page transition's pages and "More
// projects" all read this.
export const caseStudyProjects = (list = PROJECTS) => list.filter(isLive);

// Home § 04: Damian's five, strongest first, then the end card.
export const HOME_STRIP = [
  "aloys-travels",
  "danella-de-cruz",
  "interact-district-3220",
  "spades-solutions",
  "personal-dashboard",
];

// The strip's cards, numbered 01–05 in strip order.
export const homeStrip = () =>
  HOME_STRIP.map((slug, i) => ({
    ...PROJECTS.find((p) => p.slug === slug),
    n: String(i + 1).padStart(2, "0"),
  }));

// /portfolio's filter chips. "In progress" cards also count under their own
// category. With none in progress, its chip hides (lib/portfolio.js →
// visibleFilters); it stays here for the next upcoming project.
export const FILTERS = [
  { id: "all", label: "All" },
  { id: "client", label: "Client" },
  { id: "concept", label: "Concept" },
  { id: "personal", label: "Personal" },
  { id: "upcoming", label: "In progress" },
];

export const inFilter = (p, filter) => filter === "all" || p.cats.includes(filter);
export const countFor = (filter) => PROJECTS.filter((p) => inFilter(p, filter)).length;

// The strip's last card: an empty window whose address bar types itself out.
export const END_CARD = {
  domain: "your-site.com",
  line: "Your project next.",
  cta: "Start a project", // the button draws its arrow beside it, outside the scramble
  href: "#contact",
};
