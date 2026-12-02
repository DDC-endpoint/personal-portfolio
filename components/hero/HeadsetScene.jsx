"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ARRIVAL, ease, timing } from "@/lib/heroArrival";
import { FINE_HOVER } from "@/lib/motion";
import { SCAN, fitFor, sceneFlags, scanAt, stageRect } from "@/lib/headsetFit";
import { parkHeadset, takeHeadset, tokenRgb } from "./headsetMaterials";
import { helmetState, loadHelmet } from "./helmetState";
import useTrailMask from "./useTrailMask";

// The hero's 3D headset (docs/v5/design.md § 6.1), drawn by the one Stage
// canvas through the hero stage's SceneView (components/Hero.jsx). The model
// is public/models/headset.glb; headsetMaterials.js builds its wireframe and
// its in-game layer. The headset never moves: its life is the draw-on, the
// idle scan and the trail (components/hero/useTrailMask.js: the pointer, the
// ghost's lap and taps paint the mask that reveals the in-game headset, on
// the headset's own surfaces only).
//
// The camera sees the stage as 1 unit tall at z = 0 (lib/headsetFit.js), so
// HEADSET_FIT holds at any stage size. Renders on demand: it asks the stage
// for frames only while the draw runs, a scan passes or the trail is alive
// (and the stage is on screen and the headset not drawn away by the scroll's
// exit); otherwise the canvas rests. Once the in-game layer is warm the ghost
// laps the headset for good on touch and no-hover devices, so the hero then
// animates for as long as it's on screen; off screen, or drawn away, it
// stops. With a fine hovering pointer (lib/motion.js → FINE_HOVER) there is
// no ghost (Damian, 2026-12-02: "on desktop remove the auto hover animation
// on the headset. only leave it on mobile"): only the visitor's own pointer
// paints the in-game headset, and once the draw-on and the scan rest the
// canvas does too. The class is read on load and again whenever the media
// query changes.
//
// When the draw starts: on "ddc:hero-drawn" (components/hero/
// useHeroArrival.js), or at once if the hero already carries
// data-hero-drawn (the scene loaded after the event). It plays over
// ARRIVAL.draw's length, or not at all when the event says instant, or when
// the still has already been shown (data-headset-still="shown": the scene
// came late, components/hero/useHeadsetStill.js), so the live headset takes
// over from the still with no erase. The first scan follows it, and a scan
// restarts whenever the stage comes back on screen. When the draw has
// finished, the stage gets data-headset="drawn", and once the in-game layer
// has been readied on idle, data-headset-warm.
//
// The helmet easter egg (docs/v5/helmet.md): the HUD's toggle
// (components/hero/HelmetToggle.jsx) sets helmetState.on, and this scene
// suits the helmet up or down in place of the headset (components/hero/
// helmet.js: the model, its materials and the suit-up's poses, loaded on
// the first press, or built on idle after the toggle's first hover or
// focus). It's attached to the headset's build, so it's kept and freed
// with it. The suit-up runs in this render loop and asks for frames only
// while it moves. The stage's data-helmet says where it is: "off", "on" or
// "suiting" (none until the helmet is built).
const MODEL = "/models/headset.glb";
const FOV = 20;
const DIST = 0.5 / Math.tan((FOV / 2) * (Math.PI / 180));
const DRAW_MS = timing(ARRIVAL.draw).duration;
// The in-game layers' shown state as a fresh build leaves it: the trail
// empty, the headset on, no helmet.
const GAME_REST = "false|true|false";

// The ghost's route frame: the headset's bounds on screen, in stage px.
const corner = new Vector3();
function headsetBox(headset, camera, w, h, out) {
  const { min, max } = headset.bounds;
  headset.root.updateWorldMatrix(true, false);
  camera.updateMatrixWorld();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
    corner.applyMatrix4(headset.root.matrixWorld).project(camera);
    const x = ((corner.x + 1) / 2) * w, y = ((1 - corner.y) / 2) * h;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  out.x = x0; out.y = y0; out.w = x1 - x0; out.h = y1 - y0;
  return out;
}

export default function HeadsetScene({ stageRef, exit }) {
  const gltf = useLoader(GLTFLoader, MODEL);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const getState = useThree((s) => s.get);
  const [flags] = useState(() => sceneFlags(window.location.search, process.env.NODE_ENV !== "production"));
  // The GPU-side build (buffers, the PMREM bake) happens in a commit, never
  // in render: a render React throws away would leak it. A layout effect, so
  // the headset is in the scene before the View's first frame. Unmounting
  // parks it rather than freeing it, and the next mount takes it back
  // (headsetMaterials.js → takeHeadset), so a return to Home doesn't rebuild,
  // rebake or recompile it.
  const [headset, setHeadset] = useState(null);
  // The helmet, once built (it lives on the headset's build: attach). The
  // suit-up's timeline: p (0 headset, 1 helmet), its speed v, the target,
  // the last step's time, the pose drawn and what it shows.
  const [helmet, setHelmet] = useState(null);
  const helmetRef = useRef(null);
  const suit = useRef({ p: 0, v: 0, target: 0, last: 0, posed: -1, vis: { headset: true, helmet: false }, label: null });
  // The trail's mask, ours to free (the headset frees only its own). Off in
  // the still's capture mode, and held full by the dev-only ?trail=1.
  const trail = useTrailMask({ stageRef, enabled: !flags.trail && !flags.still });
  useLayoutEffect(() => {
    const built = takeHeadset(gltf.scene, gl, { invalidate, trail: flags.trail });
    clock.current.game = GAME_REST;
    clock.current.base3d = null;
    // A kept helmet comes back with it, already in the visit's state.
    const kept = built.attached();
    helmetRef.current = kept;
    setHelmet(kept);
    const on = helmetState.get().on ? 1 : 0;
    Object.assign(suit.current, { p: on, v: 0, target: on, posed: -1, vis: { headset: true, helmet: false }, label: null });
    setHeadset(built);
    helmetState.set({ live: true });
    return () => {
      helmetState.set({ live: false });
      helmetRef.current = null;
      parkHeadset(built, gltf.scene, gl);
    };
  }, [gltf, gl, invalidate, flags]);

  // The helmet's toggle: follow its state, and build the helmet on the first
  // press (or on idle after the first hover or focus).
  useEffect(() => {
    if (!headset) return;
    let alive = true;
    let idle = null;
    const build = (mod) => {
      idle = null;
      if (!alive || helmetRef.current) return;
      const { camera, scene } = getState();
      // The camera's place in the head's frame, for the helmet's outlines.
      headset.root.updateWorldMatrix(true, false);
      const view = headset.root.worldToLocal(camera.getWorldPosition(new Vector3()));
      const h = headset.attached() ?? mod.buildHelmet(headset, gl, { view });
      headset.attach(h);
      h.prewarm(camera, scene);
      helmetRef.current = h;
      setHelmet(h);
      invalidate();
    };
    const sync = () => {
      const st = helmetState.get();
      const s = suit.current;
      const target = st.on ? 1 : 0;
      if (target !== s.target) {
        s.target = target;
        s.last = performance.now();
        invalidate();
      }
      if (helmetRef.current || !(st.on || st.warm)) return;
      loadHelmet().then((mod) => {
        if (!alive || helmetRef.current) return;
        if (helmetState.get().on) {
          idle?.();
          return build(mod);
        }
        if (idle) return;
        if (window.requestIdleCallback) {
          const id = window.requestIdleCallback(() => build(mod), { timeout: 2000 });
          idle = () => window.cancelIdleCallback(id);
        } else {
          const id = setTimeout(() => build(mod), 200);
          idle = () => clearTimeout(id);
        }
      }, () => {});
    };
    sync();
    const off = helmetState.subscribe(sync);
    return () => {
      alive = false;
      off();
      idle?.();
    };
  }, [headset, gl, invalidate, getState]);
  // The trail's texture arrives from an effect (useTrailMask), after the
  // first render: it's wired in without rebuilding the headset.
  useLayoutEffect(() => {
    if (headset && trail.texture) headset.uniforms.uTrail.value = trail.texture;
  }, [headset, trail.texture]);
  const [fit, setFit] = useState(() => fitFor(window.innerWidth));
  // Whether the ghost laps on its own: not with a fine hovering pointer.
  const autoGhost = useRef(!window.matchMedia(FINE_HOVER).matches);
  useEffect(() => {
    const mq = window.matchMedia(FINE_HOVER);
    const sync = () => {
      autoGhost.current = !mq.matches;
      invalidate();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [invalidate]);
  // The draw and scan clocks (performance.now() ms), read each frame.
  const clock = useRef({ drawFrom: null, base: 0, scanFrom: null, onScreen: true, wake: 0, idle: null, game: GAME_REST, base3d: null, box: { x: 0, y: 0, w: 0, h: 0 } });

  // Re-fit when the window crosses the phone line.
  useEffect(() => {
    const onResize = () => setFit(fitFor(window.innerWidth));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => invalidate(), [fit, invalidate]);
  // With no Lenis (reduced motion has no stage; this is the page without it)
  // the exit asks for its own frames: components/hero/useHeroExit.js.
  useEffect(() => {
    if (!exit) return;
    exit.current.invalidate = invalidate;
    return () => delete exit.current.invalidate;
  }, [exit, invalidate]);

  // The theme's ink-faint and electric, read where the hero is, again whenever <html> changes theme.
  useEffect(() => {
    if (!headset) return;
    const read = () => {
      if (!stageRef.current) return;
      const s = getComputedStyle(stageRef.current);
      headset.uniforms.uInk.value.copy(tokenRgb(s.getPropertyValue("--c-ink-faint")));
      headset.uniforms.uElectric.value.copy(tokenRgb(s.getPropertyValue("--c-electric")));
      invalidate();
    };
    read();
    // Lenis toggles its own classes on <html> as a scroll starts and stops:
    // only a change of theme is worth a frame.
    const themeKey = () => `${document.documentElement.dataset.theme}|${document.documentElement.classList.contains("dark")}`;
    let seen = themeKey();
    const mo = new MutationObserver(() => {
      const now = themeKey();
      if (now === seen) return;
      seen = now;
      read();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => mo.disconnect();
  }, [headset, stageRef, invalidate]);

  // The draw's start.
  useEffect(() => {
    const c = clock.current;
    const hero = stageRef.current?.closest("[data-hero]");
    const begin = (instant) => {
      if (c.drawFrom !== null) return;
      c.drawFrom = instant ? -Infinity : performance.now();
      invalidate();
    };
    const onDrawn = (e) => begin(Boolean(e.detail?.instant));
    if (flags.still) begin(true);
    else {
      window.addEventListener("ddc:hero-drawn", onDrawn);
      if (hero?.hasAttribute("data-hero-drawn")) begin(false);
    }
    return () => window.removeEventListener("ddc:hero-drawn", onDrawn);
  }, [stageRef, invalidate, flags]);

  // The scan runs only while the stage is on screen; coming back restarts it.
  useEffect(() => {
    const c = clock.current;
    const io = new IntersectionObserver(([e]) => {
      c.onScreen = e.isIntersecting;
      clearTimeout(c.wake);
      // Off screen the ghost pauses too; coming back wakes the trail.
      if (!c.onScreen) trail.sleep();
      else {
        if (c.scanFrom !== null) c.scanFrom = performance.now();
        invalidate();
      }
    });
    if (stageRef.current) io.observe(stageRef.current);
    return () => {
      io.disconnect();
      clearTimeout(c.wake);
    };
  }, [stageRef, invalidate, trail.sleep]);

  useEffect(() => {
    const stage = stageRef.current;
    return () => {
      delete stage?.dataset.headset;
      delete stage?.dataset.headsetWarm;
      delete stage?.dataset.helmet;
    };
  }, [stageRef]);

  // Once drawn, the in-game layer is readied on idle (headsetMaterials.js →
  // prewarm), so the visitor's first trail never waits on its light bake or
  // its shaders. Cancelled if the scene goes first.
  useEffect(() => {
    const c = clock.current;
    return () => {
      c.idle?.();
      c.idle = null;
    };
  }, [headset]);
  const prewarmOnIdle = (state) => {
    const c = clock.current;
    if (c.idle) return;
    const run = () => {
      headset.prewarm(state.camera, state.scene);
      if (stageRef.current) stageRef.current.dataset.headsetWarm = "";
      invalidate(); // the ghost may start now
    };
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(run, { timeout: 2000 });
      c.idle = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 200);
      c.idle = () => clearTimeout(id);
    }
  };

  // The uniforms for this frame. The default priority (0) runs before the
  // View, which draws the scene at priority 1.
  useFrame((state) => {
    const c = clock.current;
    const stage = stageRef.current;
    // A page change unmounts the hero a moment before the canvas drops the scene.
    if (!stage || !headset) return;
    const u = headset.uniforms;
    const now = performance.now();
    const rect = stage.getBoundingClientRect();
    u.uStage.value.fromArray(stageRect(rect, state.gl.domElement.clientHeight, state.gl.getPixelRatio()));

    if (c.drawFrom !== null && c.base < 1) {
      // The still showed first (the scene was late): take over from it whole.
      if (stage.dataset.headsetStill === "shown") c.drawFrom = -Infinity;
      const p = Math.min(1, (now - c.drawFrom) / DRAW_MS);
      c.base = ease(p);
      if (p < 1) invalidate();
      else {
        stage.dataset.headset = "drawn";
        prewarmOnIdle(state);
        if (!flags.still) c.scanFrom = now;
      }
    }

    // The scroll's exit (components/hero/useHeroExit.js) draws the headset
    // back down: its share is 1 at rest. The Stage redraws on scroll.
    u.uDraw.value = c.base * (exit?.current.draw ?? 1);

    // The helmet's suit-up: one step of its timeline, and the pose for it
    // (which also drops and fades the headset). Frames only while it moves.
    const h = helmetRef.current;
    const s = suit.current;
    if (h) {
      if (s.p !== s.target || s.v !== 0) {
        if (h.step(s, s.target, (now - s.last) / 1000)) invalidate();
        s.last = now;
      }
      if (s.p !== s.posed) {
        s.vis = h.pose(s.p);
        s.posed = s.p;
      }
      const label = s.p !== s.target || s.v !== 0 ? "suiting" : s.p === 1 ? "on" : "off";
      if (label !== s.label) stage.dataset.helmet = s.label = label;
    }
    const { headset: withHeadset, helmet: withHelmet } = s.vis;

    // Drawn away, it draws nothing at all: not even the occluder's depth,
    // which would cut the headset's shape out of the scenes drawn after it
    // (headsetMaterials.js → showBase). The same goes for whichever of the
    // headset and the helmet the suit-up has taken off.
    const base = (exit?.current.draw ?? 1) > 0;
    const shown = `${base}|${withHeadset}|${withHelmet}`;
    if (shown !== c.base3d) {
      c.base3d = shown;
      headset.showBase(base && withHeadset);
      h?.showBase(base && withHelmet);
      stage.dataset.headsetBase = base ? "on" : "off";
    }

    // Drawn away (the photo has gone to About's card), the scene is as good
    // as off screen: no trail, no scan, no timers, whatever the scroll does.
    const away = (exit?.current.draw ?? 1) <= 0;
    if (away) clearTimeout(c.wake);

    // The trail: the pointer, the ghost (touch and no-hover devices only,
    // once the light is baked; it laps the headset's own box on screen) and
    // taps. Never while the exit has
    // drawn the headset away: the photo is on its way to About's card then,
    // and the in-game layer must not ride along.
    if (trail.texture) {
      const ghostOk = flags.ghost && autoGhost.current && stage.hasAttribute("data-headset-warm");
      // The ghost laps whichever is on the head.
      const ghostBox = ghostOk ? headsetBox(h && s.p >= 0.5 ? h : headset, state.camera, rect.width, rect.height, c.box) : null;
      const lit = trail.step(now, { onScreen: c.onScreen && !away, ghostOk, ghostBox }) && (exit?.current.draw ?? 1) > 0;
      const game = `${lit}|${withHeadset}|${withHelmet}`;
      if (game !== c.game) {
        c.game = game;
        headset.showGame(lit && withHeadset);
        h?.showGame(lit && withHelmet);
      }
    }

    if (c.scanFrom === null || !c.onScreen || away) return;
    const t = (now - c.scanFrom) / 1000;
    u.uScan.value = t;
    if (scanAt(t) !== null) invalidate();
    else {
      // Resting: wake for the next pass.
      clearTimeout(c.wake);
      c.wake = setTimeout(() => (exit?.current.draw ?? 1) > 0 && invalidate(), (SCAN.periodS - (t % SCAN.periodS)) * 1000);
    }
  });

  return (
    <>
      <PerspectiveCamera makeDefault fov={FOV} position={[0, 0, DIST]} near={DIST - 0.5} far={DIST + 0.5} />
      <directionalLight position={[-1.5, 2, 2.5]} intensity={1.2} />
      <group position={fit.position} rotation={fit.rotation} scale={fit.scale}>
        {headset && <primitive object={headset.root} />}
        {helmet && <primitive object={helmet.root} />}
      </group>
    </>
  );
}
