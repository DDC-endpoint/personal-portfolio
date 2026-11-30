import { notFound } from "next/navigation";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ClientEnhancements from "@/components/ClientEnhancements";
import ScrollProgress from "@/components/ScrollProgress";
import ChapterBackdrop from "@/components/ChapterBackdrop";
import CaseHero from "@/components/case/CaseHero";
import CaseBrief from "@/components/case/CaseBrief";
import CaseMedia from "@/components/case/CaseMedia";
import MoreProjects from "@/components/case/MoreProjects";
import { PROJECTS, caseStudyProjects } from "@/lib/projects";
import { caseStudyFor, shotsFor } from "@/lib/caseStudies";

// A case study per project (docs/v5/design.md § 9), built statically from
// lib/projects.js and lib/caseStudies.js, for every live project. Any other
// slug (an upcoming project's too) is a 404.
export const dynamicParams = false;

export const generateStaticParams = () => caseStudyProjects(PROJECTS).map((p) => ({ slug: p.slug }));

const find = (slug) => caseStudyProjects(PROJECTS).find((p) => p.slug === slug);

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = find(slug);
  if (!p) return {};
  const title = `${p.title} — Case study · Damian De Cruz`;
  // The share image is the project's own static shot (no opengraph-image route).
  const image = { url: shotsFor(slug).hero, alt: `${p.title} website, home page` };
  return {
    title,
    description: p.blurb,
    alternates: { canonical: `/work/${slug}` },
    openGraph: { title, description: p.blurb, type: "website", url: `/work/${slug}`, siteName: "Damian De Cruz", images: [image] },
    twitter: { card: "summary_large_image", title, description: p.blurb, images: [image.url] },
  };
}

export default async function CaseStudyPage({ params }) {
  const { slug } = await params;
  const project = find(slug);
  const study = caseStudyFor(slug);
  if (!project || !study) notFound();
  return (
    <>
      <ChapterBackdrop />
      <ClientEnhancements />
      <ScrollProgress />
      <Nav />
      <main className="relative">
        <CaseHero project={project} study={study} />
        <CaseBrief project={project} study={study} />
        <CaseMedia project={project} study={study} />
        <MoreProjects slug={slug} />
      </main>
      <Footer />
    </>
  );
}
