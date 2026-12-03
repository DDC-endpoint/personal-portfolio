// lastModified is the date a page's content last changed, set by hand when
// it does: a build-time `new Date()` tells search engines every page changed
// on every deploy. changeFrequency and priority are left out; Google ignores
// both.
import { PROJECTS, caseStudyProjects } from "@/lib/projects";

const PAGES = [
  { path: "", updated: "2026-12-03" },
  { path: "/portfolio", updated: "2026-12-03" },
  { path: "/services", updated: "2026-12-03" },
  { path: "/privacy", updated: "2026-12-03" },
];

export default function sitemap() {
  // The case studies (/work/<slug>), one per live project.
  const studies = caseStudyProjects(PROJECTS).map((p) => ({ path: `/work/${p.slug}`, updated: "2026-12-03" }));
  return [...PAGES, ...studies].map(({ path, updated }) => ({
    url: `https://damiandc.com${path}`,
    lastModified: updated,
  }));
}
