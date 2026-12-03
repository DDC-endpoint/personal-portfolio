"use client";
import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { View } from "@react-three/drei";
import { medianOf } from "@/lib/deviceTier";
import { getLenis, onLenis } from "@/lib/lenis";
import { useTierControl } from "./TierProvider";

// The one WebGL canvas for the whole site, loaded by Stage.jsx. Fixed over
// the page, transparent and click-through: each SceneView's DOM box is a
// drei View, drawn here through <View.Port />, and pointer events reach
// the scenes from the page (eventSource is the body).
const STYLE = { position: "fixed", inset: 0, zIndex: 30, pointerEvents: "none" };
const PROBE_FRAMES = 60;

// Times PROBE_FRAMES rendered frames: the canvas only draws on demand, so
// each frame asks for one. Calls back with the median frame time in ms.
function timeFrames(invalidate, done) {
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

// The frame probe times a scene running (design § 7: the first ~1 s of the
// hero rendering), not the canvas: it starts once a scene has drawn its first
// frame (its chunk, its model and its textures in), which is when the scene
// reports its box (trackScene). If every scene goes before the 60 frames are
// in (a page change), the count is dropped and starts again with the next
// scene: a probe that timed no scene isn't a verdict on the device.
function probeScenes(control, invalidate) {
  const live = new Set();
  let stop = null;
  let done = false;
  const unwatch = control.watchScenes({
    add: (el) => {
      live.add(el);
      if (done || stop) return;
      stop = timeFrames(invalidate, (ms) => {
        done = true;
        stop = null;
        control.reportFrameMs(ms);
      });
    },
    delete: (el) => {
      live.delete(el);
      if (live.size || !stop) return;
      stop();
      stop = null;
    },
  });
  return () => {
    stop?.();
    unwatch();
  };
}

// The canvas is fixed and draws on demand, so a scene's View only re-reads
// its DOM box when a frame is asked for. While the page scrolls and at least
// one live scene is on screen, each scroll step asks for one. Lenis is the
// one scroll source (it reports native scrolls too); a page without it
// (none under reduced motion, where there's no stage anyway) just doesn't
// redraw on scroll.
function redrawOnScroll(control, invalidate) {
  const onScreen = new Set();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target);
  });
  const unwatch = control.watchScenes({
    add: (el) => io.observe(el),
    delete: (el) => {
      io.unobserve(el);
      onScreen.delete(el);
    },
  });
  // A scene whose hero has landed (its layer is held, hidden, in the centre of
  // the screen behind About's card) is on screen as far as the browser knows,
  // but draws nothing: it doesn't ask for a frame (final fix I1).
  const parked = (el) => el.closest('[data-exit="landed"]') !== null;
  const onScroll = () => {
    for (const el of onScreen) {
      if (parked(el)) continue;
      invalidate();
      return;
    }
  };
  let offScroll;
  const follow = (lenis) => {
    offScroll?.();
    offScroll = lenis?.on("scroll", onScroll);
  };
  follow(getLenis());
  const offLenis = onLenis(follow);
  return () => {
    offLenis();
    offScroll?.();
    unwatch();
    io.disconnect();
  };
}

// Every frame starts blank. Each View draws only inside its own box, with no
// clear of its own (drei), and the canvas keeps no drawing buffer between
// frames, so a frame normally starts empty anyway. But a frame in which no
// View draws anything (the hero's headset drawn away by the scroll's exit,
// with nothing else on screen) touches no pixel, and the browser then never
// shows it: the canvas keeps its last picture, the in-game headset mid-ghost
// included, over About's card. A clear before the Views (priority -1) makes
// every frame reach the screen, so what's on the canvas is always what the
// Views drew this frame.
function FrameStart() {
  useFrame(({ gl }) => {
    const target = gl.getRenderTarget();
    if (target) gl.setRenderTarget(null);
    gl.setScissorTest(false);
    gl.clear(true, true, true);
    if (target) gl.setRenderTarget(target);
  }, -1);
  return null;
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
    const onLost = () => control.stageLost();
    canvas.addEventListener("webglcontextlost", onLost);
    stop.current.push(
      () => canvas.removeEventListener("webglcontextlost", onLost),
      probeScenes(control, invalidate),
      redrawOnScroll(control, invalidate)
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
      {/* All Views share one depth buffer: a depth-only mesh in a View whose box is only CSS-hidden still punches holes in later Views (Q4b). */}
      <FrameStart />
      <View.Port />
    </Canvas>
  );
}
