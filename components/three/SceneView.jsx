"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import StageBoundary from "./StageBoundary";
import { useStageReady, useTierControl } from "./TierProvider";

// One 3D scene's place in the page (docs/v5/design.md § 7). The server HTML
// and every tier but "full" render only the DOM fallback, so no-JS, reduced
// motion, no WebGL and weak devices all get it. Mounting one asks for the
// Stage (TierProvider → wantStage). On "full", once the first page is
// revealed (the Stage's own gate), a tracked box (a drei View, drawn
// by the Stage's canvas) covers the scene's area; the fallback stays until
// the scene's first frame, then turns invisible. It keeps holding its space,
// so the box never collapses; `className` sizes the box where the scene
// needs a size the fallback doesn't give it.
// data-scene says which shows: "fallback" or "live".
const SceneViewport = dynamic(() => import("./SceneViewport"), { ssr: false });

export default function SceneView({ className = "", fallback, label, children }) {
  const ready = useStageReady();
  const control = useTierControl();
  const ref = useRef(null);
  const [drawn, setDrawn] = useState(false);
  const onFirstFrame = useCallback(() => setDrawn(true), []);
  const live = ready && drawn;

  // A page with a scene is what mounts the Stage (on "full"): a page
  // without one never loads the 3D code.
  useEffect(() => control?.wantStage(), [control]);

  // A View mounted again (reduced motion turned off) waits for its own first frame.
  useEffect(() => {
    if (!ready) setDrawn(false);
  }, [ready]);

  // A live scene's box is the Stage's to watch: it redraws on scroll while
  // one is on screen.
  useEffect(() => {
    if (live && control) return control.trackScene(ref.current);
  }, [live, control]);

  return (
    <div ref={ref} data-scene={live ? "live" : "fallback"} className={`relative ${className}`}>
      <div data-scene-fallback="" className={live ? "contents invisible" : "contents"}>
        {fallback}
      </div>
      {/* Its chunk failing to load, or the scene throwing, drops the tier
          like the Stage's own failures: the fallback stays. */}
      {ready && (
        <StageBoundary onError={control.stageLost}>
          <SceneViewport label={label} live={live} onFirstFrame={onFirstFrame}>
            {children}
          </SceneViewport>
        </StageBoundary>
      )}
    </div>
  );
}
