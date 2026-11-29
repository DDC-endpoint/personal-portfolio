"use client";
import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { View } from "@react-three/drei";
import { medianOf } from "@/lib/deviceTier";
import { useTierControl } from "./TierProvider";

// The one WebGL canvas for the whole site, loaded by Stage.jsx. Fixed over
// the page, transparent and click-through: each SceneView's DOM box is a
// drei View, drawn here through <View.Port />, and pointer events reach
// the scenes from the page (eventSource is the body).
const STYLE = { position: "fixed", inset: 0, zIndex: 30, pointerEvents: "none" };
const PROBE_FRAMES = 60;

// Times PROBE_FRAMES rendered frames: the canvas only draws on demand, so
// each frame asks for one. Calls back with the median frame time in ms.
function probeFrames(invalidate, done) {
  const deltas = [];
  let last;
  let raf = requestAnimationFrame(function step(t) {
    if (last !== undefined) deltas.push(t - last);
    last = t;
    if (deltas.length === PROBE_FRAMES) return done(medianOf(deltas));
    invalidate();
    raf = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(raf);
}

export default function StageCanvas() {
  const control = useTierControl();
  const stop = useRef([]);
  // Phones get a lower pixel-density cap (design § 7).
  const [isPhone] = useState(() => window.matchMedia("(pointer: coarse)").matches);

  useEffect(() => () => stop.current.forEach((fn) => fn()), []);

  const onCreated = ({ gl, invalidate }) => {
    const canvas = gl.domElement;
    // A lost context removes the stage: the tier drops to "lite", Stage
    // unmounts and every scene shows its fallback.
    const onLost = () => control.contextLost();
    canvas.addEventListener("webglcontextlost", onLost);
    stop.current.push(
      () => canvas.removeEventListener("webglcontextlost", onLost),
      probeFrames(invalidate, (ms) => control.reportFrameMs(ms))
    );
  };

  return (
    <Canvas
      data-stage=""
      aria-hidden="true"
      style={STYLE}
      eventSource={document.body}
      eventPrefix="client"
      frameloop="demand"
      dpr={[1, isPhone ? 1.5 : 2]}
      gl={{ alpha: true }}
      onCreated={onCreated}
    >
      <View.Port />
    </Canvas>
  );
}
