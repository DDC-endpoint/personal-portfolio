"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useTier } from "./TierProvider";

// One 3D scene's place in the page (docs/v5/design.md § 7). The server HTML
// and every tier but "full" render only the DOM fallback, so no-JS, reduced
// motion, no WebGL and weak devices all get it. On "full" a tracked box
// (a drei View, drawn by the Stage's canvas) covers the scene's area, and
// the fallback stays until the scene's first frame, then hides.
// data-scene says which shows: "fallback" or "live".
const SceneViewport = dynamic(() => import("./SceneViewport"), { ssr: false });

export default function SceneView({ className = "", fallback, label, children }) {
  const tier = useTier();
  const [drawn, setDrawn] = useState(false);
  const onFirstFrame = useCallback(() => setDrawn(true), []);
  const full = tier === "full";
  const live = full && drawn;
  // A View mounted again (reduced motion turned off) waits for its own first frame.
  useEffect(() => {
    if (!full) setDrawn(false);
  }, [full]);

  return (
    <div data-scene={live ? "live" : "fallback"} className={`relative ${className}`}>
      <div data-scene-fallback="" className="contents" hidden={live}>
        {fallback}
      </div>
      {full && (
        <SceneViewport label={label} onFirstFrame={onFirstFrame}>
          {children}
        </SceneViewport>
      )}
    </div>
  );
}
