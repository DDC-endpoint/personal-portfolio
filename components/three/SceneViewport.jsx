"use client";
import { Suspense, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { View } from "@react-three/drei";

// SceneView's live part, loaded with the 3D code on the "full" tier only.
// The View's div is the tracked box: it fills the scene's area, receives
// the pointer events for the scene, and names it for assistive tech
// (the canvas itself is aria-hidden). Until the first frame it's inert:
// the fallback underneath is what shows, so its links take the clicks and
// its alt text is what's read.
// A scene that suspends (its own lazy chunk, a model loading) holds its first
// frame back with it: FirstFrame sits in the same Suspense boundary, so the
// fallback stays until the scene can actually draw.
export default function SceneViewport({ label, live, onFirstFrame, children }) {
  return (
    <View
      className={live ? "absolute inset-0" : "pointer-events-none absolute inset-0"}
      role="img"
      aria-label={label}
      aria-hidden={live ? undefined : "true"}
    >
      <Suspense fallback={null}>
        {children}
        <FirstFrame onFrame={onFirstFrame} />
      </Suspense>
    </View>
  );
}

// Calls onFrame once, after the View has drawn its first frame: the View
// renders at priority 1, this runs at 2. The canvas only draws on demand,
// so mounting asks for that frame.
function FirstFrame({ onFrame }) {
  const invalidate = useThree((s) => s.invalidate);
  const done = useRef(false);
  useEffect(() => invalidate(), [invalidate]);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    onFrame();
  }, 2);
  return null;
}
