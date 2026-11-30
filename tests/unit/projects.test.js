import {
  PROJECTS,
  END_CARD,
  HOME_STRIP,
  homeStrip,
  FILTERS,
  countFor,
  liveCount,
  upcomingCount,
} from "@/lib/projects";
import { visibleFilters } from "@/lib/portfolio";

// Newest first (Damian, 2026-10-28: decisions.md → "Phase 6 planning";
// Interact District 3220 launched and went to the top, 2026-11-15).
const ORDER = [
  "Interact District 3220",
  "Aloys Travels",
  "Danella De Cruz",
  "Spades Solutions",
  "Kahatagaha Graphite",
  "This Portfolio",
  "Personal Dashboard",
  "ai-studio",
];

// Verbatim from docs/v3/copy.md → § 04 Selected Work, in ORDER; ai-studio's
// is a V5 draft (it went live 2026-11-30), awaiting Damian's approval.
const BLURBS = [
  "Website for Interact District 3220: about 3,500 students in more than 100 school clubs across Sri Lanka and the Maldives.",
  "Website for a travel company: clean booking flows and a design that sells the journey.",
  "Portfolio and booking site for a Colombo cover artist, putting her music, story and performance schedule on one clean stage.",
  "Website for a growing solutions company, built to look sharp and turn visitors into enquiries.",
  "Two homepage concepts for a Sri Lankan crystalline graphite producer, one dark and technical, one light and editorial, built from the same content and eleven material grades.",
  "The site you're on: Next.js, Tailwind and Framer Motion, kept as a living journal of my work.",
  "A self-updating homepage I open every morning, with RSS feeds, a reading queue and quick links.",
  "A studio where a team drafts marketing posts with AI, refines them in plain words and keeps them in a shared library.",
];

const byTitle = (t) => PROJECTS.find((p) => p.title === t);

test("cards run newest first, numbered 01–08", () => {
  expect(PROJECTS.map((p) => p.title)).toEqual(ORDER);
  expect(PROJECTS.map((p) => p.n)).toEqual(["01", "02", "03", "04", "05", "06", "07", "08"]);
  expect(PROJECTS.every((p) => p.year === "2026")).toBe(true);
});

test("blurbs match the approved copy", () => {
  expect(PROJECTS.map((p) => p.blurb)).toEqual(BLURBS);
});

test("Home's strip is Damian's five, strongest first, numbered by the strip", () => {
  expect(HOME_STRIP).toEqual([
    "aloys-travels",
    "danella-de-cruz",
    "interact-district-3220",
    "spades-solutions",
    "personal-dashboard",
  ]);
  const strip = homeStrip();
  expect(strip.map((p) => p.slug)).toEqual(HOME_STRIP);
  expect(strip.map((p) => p.n)).toEqual(["01", "02", "03", "04", "05"]);
  // The strip's numbering never leaks back into PROJECTS.
  expect(byTitle("Interact District 3220").n).toBe("01");
});

test("categories, as in the demo", () => {
  const cats = Object.fromEntries(PROJECTS.map((p) => [p.title, p.cats]));
  expect(cats).toEqual({
    "Interact District 3220": ["client"],
    "Aloys Travels": ["client"],
    "Danella De Cruz": ["client"],
    "Spades Solutions": ["client"],
    "Kahatagaha Graphite": ["concept"],
    "This Portfolio": ["personal"],
    "Personal Dashboard": ["personal"],
    "ai-studio": ["personal"],
  });
});

test("filters and their counts", () => {
  expect(FILTERS).toEqual([
    { id: "all", label: "All" },
    { id: "client", label: "Client" },
    { id: "concept", label: "Concept" },
    { id: "personal", label: "Personal" },
    { id: "upcoming", label: "In progress" },
  ]);
  expect(FILTERS.map((f) => countFor(f.id))).toEqual([8, 4, 1, 3, 0]);
  expect(liveCount).toBe(8);
  expect(upcomingCount).toBe(0);
});

// V5: nothing is in progress, so "In progress" hides (FILTERS keeps it for
// the next upcoming project).
test("visible filters drop any with nothing to show", () => {
  expect(visibleFilters().map((f) => f.id)).toEqual(["all", "client", "concept", "personal"]);
  expect(visibleFilters().map((f) => f.id)).not.toContain("upcoming");
});

test("every project is live", () => {
  expect(PROJECTS.every((p) => p.status === "live")).toBe(true);
});

test("Aloys Travels points at its own domain", () => {
  const aloys = byTitle("Aloys Travels");
  expect(aloys.href).toBe("https://aloys-travels.com/");
  expect(aloys.domain).toBe("aloys-travels.com");
});

test("ai-studio is live on studio.damiandc.com, with no skeleton", () => {
  expect(byTitle("ai-studio")).toMatchObject({
    status: "live",
    slug: "ai-studio",
    href: "https://studio.damiandc.com/",
    domain: "studio.damiandc.com",
    shot: "/projects/ai-studio.webp",
    skeleton: null,
    self: false,
    tags: [],
  });
});

test("Spades Solutions keeps its not-launched tag", () => {
  expect(PROJECTS.find((p) => p.slug === "spades-solutions").tags).toContain("Client design · not launched");
});

test("Interact District 3220 is live on its own domain", () => {
  expect(byTitle("Interact District 3220")).toMatchObject({
    status: "live",
    href: "https://www.interactdistrict3220.org/",
    domain: "interactdistrict3220.org",
    skeleton: "interact",
    tags: ["Client Work", "Next.js", "Nonprofit"],
  });
});

test("live cards link out over https, except This Portfolio, which goes Home", () => {
  const self = byTitle("This Portfolio");
  expect(self).toMatchObject({ self: true, href: "/", domain: "damiandc.com", skeleton: "portfolio" });
  for (const p of PROJECTS.filter((p) => p.status === "live" && !p.self)) {
    expect(p.href).toMatch(/^https:\/\//);
    expect(p.self).toBe(false);
  }
});

test("live cards carry a screenshot named after their slug", () => {
  const live = PROJECTS.filter((p) => p.status === "live");
  expect(live.map((p) => p.slug)).toEqual([
    "interact-district-3220", "aloys-travels", "danella-de-cruz", "spades-solutions", "kahatagaha-graphite", "portfolio", "personal-dashboard", "ai-studio",
  ]);
  for (const p of live) {
    expect(p.shot).toBe(`/projects/${p.slug}.webp`);
    expect(p.cats).not.toContain("upcoming");
  }
});

test("Coursework Archive is gone", () => {
  expect(PROJECTS.some((p) => p.title === "Coursework Archive")).toBe(false);
});

test("end card copy", () => {
  expect(END_CARD).toEqual({
    domain: "your-site.com",
    line: "Your project next.",
    cta: "Start a project", // the arrow sits beside it, outside the scramble
    href: "#contact",
  });
});
