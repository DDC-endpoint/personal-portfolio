import Nav from "@/components/Nav";
import Hero from "@/components/Hero";
import About from "@/components/About";
import Leadership from "@/components/Leadership";
import Skills from "@/components/Skills";
import Projects from "@/components/Projects";
import Timeline from "@/components/Timeline";
import Resume from "@/components/Resume";
import Lens from "@/components/Lens";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import ClientEnhancements from "@/components/ClientEnhancements";
import ScrollProgress from "@/components/ScrollProgress";
import { ldJson } from "@/lib/jsonld";
import { homeGraph } from "@/lib/structuredData";
import { SHARE } from "@/lib/shareImages";
import { HERO_PHOTO } from "@/lib/heroPhoto";
import { preload } from "react-dom";

export const metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    title: "Damian De Cruz — Freelance Web Designer & Developer",
    description: "Freelance web designer and developer in Colombo, Sri Lanka. Custom, fast websites for businesses and creatives, often live in 2–3 days. See work and prices.",
    type: "website",
    url: "/",
    siteName: "Damian De Cruz",
    images: [SHARE.home],
  },
};

export default function Home() {
  // The hero's photo is the LCP element: fetch it from <head>, first, with
  // the <img>'s own srcset and sizes so the browser reuses the response.
  preload(HERO_PHOTO.src, { as: "image", imageSrcSet: HERO_PHOTO.srcSet, imageSizes: HERO_PHOTO.sizes, fetchPriority: "high" });
  return (
    <>
      <ClientEnhancements />
      <ScrollProgress />
      <Nav />
      <main className="relative">
        <Hero />
        <About />
        <Leadership />
        <Skills />
        <Projects />
        <Timeline />
        <Resume />
        <Lens />
        <Contact />
        <Footer />
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(homeGraph()) }} />
    </>
  );
}
