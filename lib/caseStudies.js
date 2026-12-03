// The /work/<slug> case studies (docs/v5/design.md § 9), one per live
// project in lib/projects.js. Each one has the meta column (client, role,
// stack), the brief (the pill question), the statement line, two paragraphs,
// and what the capture script shoots for it (scripts/capture-projects.mjs,
// V5 Task 9):
// - `pages`: the extra paths for the mosaic, resolved against the project's
//   href by pageUrl (below): `new URL(page, new URL(href, SITE))`, so a
//   GitHub Pages project keeps its folder and a self project (an href
//   starting with "/", i.e. this site) resolves against the site's origin,
//   SITE (https://damiandc.com). A one-page site lists its sections by
//   anchor.
// - `anchors` (optional): for a fragment in `pages` that isn't a real id on
//   the live site, the CSS selector the capture script scrolls to instead.
//   Such a fragment is a capture hint only, so pageUrl's result must not be
//   used as a link for it.
// - `phone`: whether to shoot a 390×844 phone frame.
// ai-studio sits behind a login: its shots were taken by hand from Damian's
// logged-in session (2026-12-03, the Aloys team, Damian's pick), so its
// `pages` are only what was shot, in order, never links.
//
// All copy here is drafted from docs/v3/copy.md and the live sites, and waits
// for Damian's approval (V5 Task 29 collects the drafts).

import { asset, hasAsset } from "./assets.js";
import { PROJECTS, caseStudyProjects } from "./projects.js";
import { SITE } from "./site.js";

export const CASE_STUDIES = {
  // COPY DRAFT — Damian approves
  "interact-district-3220": {
    client: "Interact District 3220",
    role: ["Design", "Build"],
    stack: ["Next.js"],
    brief: "How does a district of more than 100 school clubs explain itself in one place?",
    statement: "One home for 3,500 students in two countries.",
    paragraphs: [
      "Interact District 3220 has about 3,500 students in more than 100 school clubs across Sri Lanka and the Maldives. The site speaks to two readers at once: a school thinking about starting a club, and the Interactors and club officers who already run one.",
      // CONFIRM (Damian): "five avenues of service" and "an archive that goes back to 1988" (both read off the live site).
      "The home page leads with the projects the district is known for and its five avenues of service. The working side sits one click away: the calendar, admin documents, the newsletter, the council and an archive that goes back to 1988.",
    ],
    pages: ["/about", "/archives", "/calendar", "/council/2026-27", "/media-crew", "/contact"],
    phone: true,
  },

  // COPY DRAFT — Damian approves
  "aloys-travels": {
    client: "Aloys Travels",
    role: ["Design", "Build"],
    stack: ["Astro"],
    brief: "How do you make a booking site sell the journey?",
    statement: "Every tour and every place, one booking form away.",
    paragraphs: [
      // CONFIRM (Damian): "family-run" (from the site's meta description), and the spelling "Aloy's Travel Services" (the site's own name) next to the client line "Aloys Travels".
      // CONFIRM (Damian): "since 1980", "a dozen round tours" (12 listed), "nearly thirty destinations" (29 listed) and "14 languages besides English" (all read off the live site, 2026-11-30).
      "Aloy's Travel Services is a family-run Sri Lankan tour operator, in business since 1980. The site has a lot to carry: a dozen round tours, nearly thirty destinations, private drivers, honeymoons and travel styles.",
      "Each tour and each destination has its own page, written to be found in search, and every one of them leads to the same short booking form. The site also reads in 14 languages besides English.",
    ],
    pages: [
      "/tours/",
      "/tours/a-lap-around-the-island/",
      "/destinations/",
      "/destinations/sigiriya/",
      "/book-your-tour/",
      "/about/",
    ],
    phone: true,
  },

  // COPY DRAFT — Damian approves
  "danella-de-cruz": {
    client: "Danella De Cruz",
    role: ["Design", "Build"],
    stack: ["Next.js"],
    brief: "How does a cover artist get booked from one page?",
    statement: "Her covers, her story and her stages, on one page.",
    paragraphs: [
      "Danella De Cruz is a cover artist and vocalist in Colombo. She shares her covers on Instagram and TikTok and takes on a small number of collaborations and bookings each season.",
      "The site is one page, in the order someone decides to book her: featured covers that open on Instagram, her story in her own words, a record of recent performances around Colombo, then a way to get in touch. It stays quiet so the music leads.",
    ],
    pages: ["/#portfolio", "/#about", "/#performances", "/#contact"],
    phone: true,
  },

  // COPY DRAFT — Damian approves
  "spades-solutions": {
    client: "Spades Solutions",
    role: ["Design", "Build"],
    stack: ["HTML", "CSS", "JavaScript", "GitHub Pages"],
    brief: "How do you sell T-shirts and event crews on the same site?",
    statement: "Two services, each with its own way to a quote.",
    paragraphs: [
      "Spades Solutions does two things in Colombo: custom apparel, printed or embroidered from a single piece, and event logistics, with sound, lighting, staging and crew. Clients book one, the other, or both.",
      "The design gives each service its own lane, with who books it and how long it takes, and ends each lane in its own quote button. It's a client design that hasn't launched yet; this build lives on GitHub Pages.",
    ],
    pages: ["index.html#who-title", "services.html", "contact.html"],
    phone: true,
  },

  // COPY DRAFT — Damian approves
  "kahatagaha-graphite": {
    // CONFIRM (Damian): the client line's wording, "Kahatagaha Graphite (concept)" (a concept, not a commission).
    client: "Kahatagaha Graphite (concept)",
    role: ["Concept", "Design", "Build"],
    stack: ["HTML", "CSS", "JavaScript", "GitHub Pages"],
    // CONFIRM (Damian): "150 years of history" here and the "150-year timeline" below (from the editorial concept's timeline).
    brief: "What should a graphite mine with 150 years of history look like online?",
    statement: "The same content in two visual languages.",
    paragraphs: [
      "Kahatagaha Graphite Lanka Limited produces crystalline graphite in Sri Lanka. I built two homepage concepts for it on the same content and structure, eleven material grades included.",
      "One is dark and technical, like an instrument panel, with a purity chart plotting all eleven grades and a cross-section of the shaft. The other is light and editorial, on stone-coloured paper with an iron-oxide accent taken from the Kurunegala terrain, a 150-year timeline and grade cards. Neither is a live site.",
    ],
    pages: [
      "mockup-a-seam.html",
      "mockup-a-seam.html#grades",
      "mockup-b-archive.html",
      "mockup-b-archive.html#grades",
    ],
    phone: true,
  },

  // COPY DRAFT — Damian approves
  portfolio: {
    client: "Personal project",
    role: ["Design", "Build"],
    // CONFIRM (Damian): "Three.js" is true only if V5 ships with its 3D scenes.
    stack: ["Next.js", "Tailwind CSS", "Framer Motion", "Three.js"],
    brief: "What does a portfolio look like when it's also the first piece in it?",
    statement: "The site is the first piece of work you see.",
    paragraphs: [
      // CONFIRM (Damian): "Every animation respects reduced motion" (true of V3; V5's must keep it).
      "This is where I keep my work: client sites, concepts and my own tools, newest first. It's built with Next.js, Tailwind and Framer Motion, and I keep refining it as I go through university.",
      "Every animation respects reduced motion, and the first screen reads before any script runs. A change that only makes the site faster has to look the same, and I check that with frame-matched screenshots, not by eye.",
    ],
    pages: ["/portfolio", "/services", "/#about", "/#timeline", "/#lens"],
    phone: true,
  },

  // COPY DRAFT — Damian approves
  "personal-dashboard": {
    client: "Personal project",
    role: ["Design", "Build"],
    stack: ["HTML", "CSS", "JavaScript", "Python", "GitHub Actions", "GitHub Pages"],
    brief: "What do I want to read first every morning?",
    statement: "A homepage that updates itself before I wake up.",
    paragraphs: [
      "A static homepage I open every morning: daily AI news, a reading queue, and the tools and courses I'm working through, split into cybersecurity and design tracks.",
      "There's no server. Early each morning a GitHub Actions job runs a Python script that reads public RSS feeds, rewrites the news section and commits it, and GitHub Pages republishes the site.",
    ],
    // Not real ids on the live site (see `anchors` in the header): don't link them.
    pages: ["#cyber", "#design"],
    anchors: { "#cyber": "section.track-cyber", "#design": "section.track-design" },
    phone: true,
  },

  // COPY DRAFT — Damian approves
  "ai-studio": {
    // CONFIRM (Damian): "Personal project", or something neutral like "In-house tool"? (The live site's meta names the team it's for; that name stays out of this repo.)
    client: "Personal project",
    role: ["Design", "Build"],
    // CONFIRM (Damian): the stack. Next.js is confirmed (/_next/ assets on the login page); "Claude API" is inferred from the claude-haiku-4-5 verifier in the Insights shot.
    stack: ["Next.js", "Claude API"],
    brief: "How does a team draft posts with AI and keep control of them?",
    statement: "AI drafts the post, the team decides.",
    paragraphs: [
      "ai-studio is a tool for writing marketing posts. A team member starts a post, the studio drafts it, and they refine it with plain instructions until it's right. Posts are kept in a shared library, grouped by project, with brand kits set up for each team.",
      "It sits behind a login, with users, teams and an admin side. Its Insights page tracks what happens to drafts across every team: how often a refine instruction is applied, which image styles and models get chosen, and where drafts fail.",
    ],
    // Shot by hand (see the top): the Library, a post's draft page, New post and Insights (90 days).
    pages: ["/library", "/drafts/<a post>", "/brief", "/admin/insights"],
    phone: true,
  },
};

export const caseStudyFor = (slug) => CASE_STUDIES[slug];

// A mosaic page's full URL: against the project's href, or, for a self
// project (href "/"), against SITE.
export const pageUrl = (href, page) => new URL(page, new URL(href, SITE)).href;

// "More projects": the next two case studies in PROJECTS order, wrapping
// round (an upcoming project has none, so it's skipped).
export const moreProjects = (slug) => {
  const live = caseStudyProjects(PROJECTS);
  const i = live.findIndex((p) => p.slug === slug);
  return [1, 2].map((k) => live[(i + k) % live.length]);
};

// A case study's images, made by the capture script under
// public/projects/<slug>/. The hero is that folder's hero.webp once it
// exists, else the card's shot (public/projects/<slug>.webp).
export const shotsFor = (slug) => {
  const dir = `/projects/${slug}`;
  const c = caseStudyFor(slug);
  return {
    hero: asset(hasAsset(`${dir}/hero.webp`) ? `${dir}/hero.webp` : `${dir}.webp`),
    phone: c?.phone ? asset(`${dir}/phone.webp`) : null,
    mosaic: (c?.pages ?? []).map((_, i) => asset(`${dir}/page-${i + 1}.webp`)),
  };
};
