import { vi } from "vitest";
import { PROJECTS, caseStudyProjects, isLive, live, upcoming } from "@/lib/projects";
import { moreProjects } from "@/lib/caseStudies";
import { pageOf } from "@/lib/pageTransition";
import { filterProjects } from "@/lib/portfolio";
import sitemap from "@/app/sitemap";

// The upcoming path (docs/v5/design.md § 9, V5 final review M3), with a stub
// upcoming project slotted in third: it has no case study page, no sitemap
// entry, no page-transition page and no place in "More projects", but it
// still lists on /portfolio (its card shows the build loop, with no link).
vi.mock("@/lib/projects", async (importOriginal) => {
  const real = await importOriginal();
  const next = real.upcoming({ n: "09", slug: "next-build", title: "Next build", year: "2027", cats: ["client"], blurb: "Stub.", domain: "next.example" });
  return { ...real, PROJECTS: [...real.PROJECTS.slice(0, 2), next, ...real.PROJECTS.slice(2)] };
});

const STUB = "next-build";

test("the stub is in PROJECTS, upcoming, with no link or shot", () => {
  const p = PROJECTS.find((q) => q.slug === STUB);
  expect(p).toBeDefined();
  expect(isLive(p)).toBe(false);
  expect(p.href).toBeNull();
  expect(p.shot).toBeNull();
  expect(p.cats).toContain("upcoming");
});

test("caseStudyProjects keeps the live ones only", () => {
  const list = caseStudyProjects(PROJECTS);
  expect(list.map((p) => p.slug)).not.toContain(STUB);
  expect(list).toHaveLength(PROJECTS.length - 1);
  expect(list.every(isLive)).toBe(true);
  // Any list.
  expect(caseStudyProjects([live({ slug: "a", cats: [] }), upcoming({ slug: "b", cats: [] })]).map((p) => p.slug)).toEqual(["a"]);
});

test("the sitemap lists no upcoming project", () => {
  const urls = sitemap().map((e) => e.url);
  expect(urls).not.toContain(`https://damiandc.com/work/${STUB}`);
  expect(urls.filter((u) => u.includes("/work/"))).toHaveLength(PROJECTS.length - 1);
});

test("an upcoming project's /work/<slug> isn't one of the pages", () => {
  expect(pageOf(`/work/${STUB}`)).toBeNull();
  expect(pageOf(`/work/${PROJECTS[0].slug}`)).toBe(`/work/${PROJECTS[0].slug}`);
});

test("More projects skips it, wrapping round the live ones", () => {
  // PROJECTS[1] is followed by the stub, then PROJECTS[3].
  expect(moreProjects(PROJECTS[1].slug).map((p) => p.slug)).toEqual([PROJECTS[3].slug, PROJECTS[4].slug]);
  for (const p of caseStudyProjects(PROJECTS)) {
    const next = moreProjects(p.slug);
    expect(next.every(isLive)).toBe(true);
    expect(next.map((q) => q.slug)).not.toContain(p.slug);
  }
});

test("/portfolio still lists it, under its own category and In progress", () => {
  expect(filterProjects("all").map((p) => p.slug)).toContain(STUB);
  expect(filterProjects("client").map((p) => p.slug)).toContain(STUB);
  expect(filterProjects("upcoming").map((p) => p.slug)).toEqual([STUB]);
});
