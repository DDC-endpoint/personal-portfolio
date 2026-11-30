import WorkRow from "./WorkRow";
import { PROJECTS } from "@/lib/projects";
import { WORK } from "@/lib/services";

// /services § 03 Recent work: full-width editorial rows (WorkRow), each a
// browser frame holding the project's screenshot beside its text, swapping
// sides down the list. V5 (Task 26): no active-row picking and no decode; the
// screenshots are plain images that zoom into their case studies.

const CARDS = WORK.map((w, i) => ({
  ...PROJECTS.find((p) => p.slug === w.slug),
  n: String(i + 1).padStart(2, "0"),
  href: w.href,
  self: w.href === "/",
  blurb: w.note,
  tags: [w.tag],
}));

export default function RecentWork() {
  return (
    <div>
      {CARDS.map((p, i) => (
        <WorkRow key={p.slug} project={p} index={i} linkNote={p.self ? "(portfolio home)" : undefined} />
      ))}
    </div>
  );
}
