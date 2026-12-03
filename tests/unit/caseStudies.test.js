import { afterEach, expect, test, vi } from "vitest";
import { PROJECTS } from "@/lib/projects";
import { CASE_STUDIES, caseStudyFor, moreProjects, pageUrl, shotsFor } from "@/lib/caseStudies";

const filled = (s) => typeof s === "string" && s.trim().length > 0;

test("every live project has a filled-in case study", () => {
  const live = PROJECTS.filter((p) => p.status === "live");
  expect(Object.keys(CASE_STUDIES).sort()).toEqual(live.map((p) => p.slug).sort());
  for (const p of live) {
    const c = caseStudyFor(p.slug);
    expect(c, p.slug).toBeDefined();
    expect(filled(c.client), p.slug).toBe(true);
    expect(filled(c.brief), p.slug).toBe(true);
    expect(filled(c.statement), p.slug).toBe(true);
    expect(c.paragraphs, p.slug).toHaveLength(2);
    for (const para of c.paragraphs) expect(filled(para), p.slug).toBe(true);
    expect(c.role.length, p.slug).toBeGreaterThan(0);
    expect(c.stack.length, p.slug).toBeGreaterThan(0);
    for (const s of [...c.role, ...c.stack]) expect(filled(s), p.slug).toBe(true);
    expect(Array.isArray(c.pages), p.slug).toBe(true);
    expect(typeof c.phone, p.slug).toBe("boolean");
  }
});

test("an unknown slug has no case study", () => {
  expect(caseStudyFor("nope")).toBeUndefined();
});

test("mosaic pages: up to six relative paths, none of them the home page", () => {
  for (const [slug, c] of Object.entries(CASE_STUDIES)) {
    expect(c.pages.length, slug).toBeLessThanOrEqual(6);
    expect(new Set(c.pages).size, slug).toBe(c.pages.length);
    for (const path of c.pages) {
      expect(path, slug).not.toMatch(/^[a-z]+:/); // a path, never a full URL
      expect(path, slug).not.toBe("/");
    }
  }
});

test("every project's mosaic pages resolve; a self project's against the site", () => {
  for (const p of PROJECTS) {
    for (const page of caseStudyFor(p.slug).pages) expect(() => pageUrl(p.href, page), `${p.slug} ${page}`).not.toThrow();
  }
  const href = (slug) => PROJECTS.find((p) => p.slug === slug).href;
  expect(pageUrl(href("portfolio"), "/portfolio")).toBe("https://damiandc.com/portfolio");
  expect(pageUrl(href("spades-solutions"), "services.html")).toBe("https://ddc-endpoint.github.io/spades-solutions/services.html");
  expect(pageUrl(href("kahatagaha-graphite"), "mockup-a-seam.html#grades")).toBe("https://ddc-endpoint.github.io/kgll-website/mockup-a-seam.html#grades");
  expect(pageUrl(href("aloys-travels"), "/tours/")).toBe("https://aloys-travels.com/tours/");
});

test("ai-studio, shot by hand behind its login: four pages and a phone shot", () => {
  expect(caseStudyFor("ai-studio")).toMatchObject({ phone: true });
  expect(shotsFor("ai-studio").phone).toBe("/projects/ai-studio/phone.webp");
  expect(shotsFor("ai-studio").mosaic).toEqual([1, 2, 3, 4].map((i) => `/projects/ai-studio/page-${i}.webp`));
});

test("more projects: the next two in PROJECTS order, wrapping round", () => {
  expect(moreProjects(PROJECTS[0].slug)).toEqual([PROJECTS[1], PROJECTS[2]]);
  expect(moreProjects(PROJECTS.at(-2).slug)).toEqual([PROJECTS.at(-1), PROJECTS[0]]);
  expect(moreProjects(PROJECTS.at(-1).slug)).toEqual([PROJECTS[0], PROJECTS[1]]);
});

test("shots live under /projects/<slug>/: phone and one page per mosaic path", () => {
  const s = shotsFor("aloys-travels");
  const pages = caseStudyFor("aloys-travels").pages;
  expect(s.phone).toBe("/projects/aloys-travels/phone.webp");
  expect(s.mosaic).toEqual(pages.map((_, i) => `/projects/aloys-travels/page-${i + 1}.webp`));
});

// The hero is /projects/<slug>/hero.webp once Task 9's capture has made it
// (it's then in the build's asset map); until then, the card's shot.
afterEach(() => {
  delete process.env.ASSET_VERSIONS;
  vi.resetModules();
});

const load = async (map) => {
  vi.resetModules();
  process.env.ASSET_VERSIONS = JSON.stringify(map);
  return (await import("../../lib/caseStudies.js")).shotsFor;
};

test("the hero falls back to /projects/<slug>.webp", async () => {
  expect(shotsFor("ai-studio").hero).toBe("/projects/ai-studio.webp");
  const shots = await load({ "/projects/ai-studio.webp": "0123abcd" });
  expect(shots("ai-studio").hero).toBe("/projects/ai-studio.webp?v=0123abcd");
});

test("the hero, phone and mosaic carry their asset versions", async () => {
  const shots = await load({
    "/projects/aloys-travels.webp": "00000000",
    "/projects/aloys-travels/hero.webp": "11111111",
    "/projects/aloys-travels/phone.webp": "22222222",
    "/projects/aloys-travels/page-1.webp": "33333333",
  });
  const s = shots("aloys-travels");
  expect(s.hero).toBe("/projects/aloys-travels/hero.webp?v=11111111");
  expect(s.phone).toBe("/projects/aloys-travels/phone.webp?v=22222222");
  expect(s.mosaic[0]).toBe("/projects/aloys-travels/page-1.webp?v=33333333");
});
