"use client";
import dynamic from "next/dynamic";
import StageBoundary from "./StageBoundary";
import { useStageReady, useTierControl } from "./TierProvider";

// The single 3D stage (docs/v5/design.md § 7), mounted once by the site
// layout so it persists across page changes. Its code (three, fiber, drei)
// is its own chunk, fetched only on the "full" tier and only once the first
// page is revealed: the hero's first paint and LCP never wait on it. On
// "lite" or "none" it isn't mounted, so there's no canvas at all.
const StageCanvas = dynamic(() => import("./StageCanvas"), { ssr: false });

export default function Stage() {
  const ready = useStageReady();
  const control = useTierControl();
  if (!ready) return null;
  return (
    <StageBoundary onError={control.stageLost}>
      <StageCanvas />
    </StageBoundary>
  );
}
