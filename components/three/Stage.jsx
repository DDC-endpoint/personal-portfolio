"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { onReveal } from "@/lib/motion";
import { useTier } from "./TierProvider";

// The single 3D stage (docs/v5/design.md § 7), mounted once by the site
// layout so it persists across page changes. Its code (three, fiber, drei)
// is its own chunk, fetched only on the "full" tier and only once the first
// page is revealed: the hero's first paint and LCP never wait on it. On
// "lite" or "none" it isn't mounted, so there's no canvas at all.
const StageCanvas = dynamic(() => import("./StageCanvas"), { ssr: false });

export default function Stage() {
  const tier = useTier();
  const [revealed, setRevealed] = useState(false);
  useEffect(() => onReveal(() => setRevealed(true)), []);
  return tier === "full" && revealed ? <StageCanvas /> : null;
}
