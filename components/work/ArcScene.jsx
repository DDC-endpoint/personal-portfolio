"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { ImageBitmapLoader, Matrix4, Raycaster, Texture, Vector2, Vector3 } from "three";
import { ARC, arcPose, bendFor, deckPose, mixPose } from "@/lib/arc";
import { CARD, buildCards } from "./arcMaterial";

// The arc shelf's 3D scene (docs/v5/design.md § 6.3), drawn by the one Stage
// canvas through Selected Work's SceneView (components/work/SelectedWork.jsx).
//
// `shelf` is SelectedWork's shared state (a ref): it writes the target
// rotation (from the pinned scroll on desktop, from the deck's swipe on
// phones), the mode ("arc" or "deck"), the focused card, the resting pointer,
// the card a zoom's DOM bridge stands in for (hidden: its plane isn't drawn)
// and whether the shelf is coming back from a zoom (returning: no arrival,
// the cards are simply where they were); this writes back hooks (invalidate,
// pick, rectOf, centreRect, drawn) and reports the hovered card (onHover) and
// the end of the arrival (onArrived).
//
// - Layout: lib/arc.js. The arc on desktop; the phone deck is the same curve,
//   tighter (DECK_ARC), framed so the centre card fills most of the width.
//   Cards more than 90° round are hidden (they'd sit behind the circle).
// - Arrival: when the scene first has enough of its box on screen, the cards
//   go from the stacked deck (deckPose, at the front, the centre card on top)
//   to the arc over ARRIVE_MS, a little staggered.
// - Bend: the rotation shown eases after the target; its speed (cards a
//   second, smoothed) drives bendFor, which the vertex shader curves each
//   card by. A frame with no time step (dt 0) leaves the speed alone.
// - Hover (desktop) and keyboard focus trace an electric outline around the
//   card, in its material. The resting pointer is re-picked every frame, so
//   a card turning under a still pointer lights up.
// - Textures: the screenshots load once the section is within a viewport of
//   the screen, decoded off the main thread and uploaded one per idle moment
//   (renderer.initTexture), so the first draw doesn't stall on them.
//   Until one is in, its card is a plain paper-token plane.
// - Render on demand: it asks for frames only while something moves (the
//   rotation settling, the bend easing off, the arrival, an outline tracing,
//   a screenshot fading in) and only while its box is on screen. Scroll
//   frames come from the Stage (it redraws on Lenis scroll while a live scene
//   is on screen). GPU resources are built in effects and freed in their
//   cleanups.
// The curve per mode: desktop uses lib/arc.js's ARC as it is (tuned on the
// real shelf at 1440×900, R6); the phone deck's is flatter, so the next card
// peeks in at the edge, and overrides it.
export const DECK_ARC = { radius: 6, stepDeg: 20 };
const ARRIVE_MS = 1200;
const STAGGER_MS = 50;
const FOV = 30;
// How the camera frames the centre card: its share of the box's width, at
// most this share of its height, and the camera's lift (in units of its
// distance) so the arc reads as a curve.
const FRAMING = {
  arc: { width: 0.212, height: 0.52, lift: 0.1 },
  deck: { width: 0.74, height: 0.86, lift: 0, opts: DECK_ARC },
};
// How fast the shown rotation follows the target (1/s), per mode: the deck
// follows a finger closely.
const FOLLOW = { arc: 9, deck: 18 };
const TRACE_IN_S = 0.45;
const TRACE_OUT_S = 0.25;
const FADE_S = 0.3;
const ARRIVE_SHARE = 0.35; // of the box on screen, to start the arrival

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// A card's place in the stacked deck: the card at `centre` on top, then
// alternately the ones after and before it.
function stackSlot(i, centre, count) {
  const d = i - centre;
  const rank = d > 0 ? 2 * d - 1 : -2 * d;
  return count - 1 - rank;
}

export default function ArcScene({ shelf, boxRef, sectionRef, cards }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useRef(null);
  const [built, setBuilt] = useState(null);
  const st = useRef({ rot: null, vel: 0, last: 0, arriveFrom: null, arrived: false, hover: null, trace: [], fade: [], loaded: [], frame: "" });

  // The cards: built in a commit, so a render React throws away never leaks
  // them; a layout effect, so they're in the scene before the first frame.
  useLayoutEffect(() => {
    const b = buildCards(
      cards.length,
      cards.map((c) => Boolean(c.end))
    );
    const s = st.current;
    s.trace = cards.map(() => 0);
    s.fade = cards.map(() => 0);
    s.loaded = cards.map(() => false);
    setBuilt(b);
    return () => b.dispose();
  }, [cards]);

  // Asks for a frame only while the box is on screen (the View draws
  // nothing off it anyway, and a draw there would break render on demand).
  const onScreen = useCallback(() => {
    const r = boxRef.current?.getBoundingClientRect();
    return Boolean(r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight);
  }, [boxRef]);
  const kick = useCallback(() => {
    if (onScreen()) invalidate();
  }, [onScreen, invalidate]);

  // The tokens, read where the section is, again whenever the theme
  // changes.
  useEffect(() => {
    if (!built) return;
    const read = () => {
      if (!sectionRef.current) return;
      built.setTokens(getComputedStyle(sectionRef.current));
      kick();
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => mo.disconnect();
  }, [built, sectionRef, kick]);

  // The screenshots, from when the section comes within a viewport. Decoded
  // off the main thread (ImageBitmapLoader → createImageBitmap), then
  // uploaded one per idle moment (renderer.initTexture), so neither the
  // decode nor the upload lands as one long stall mid-scroll.
  useEffect(() => {
    if (!built || !sectionRef.current) return;
    let cancelled = false;
    const textures = [];
    const queue = [];
    let idle = 0;
    const idleCb = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 50));
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout;
    const loader = new ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
    const upload = () => {
      idle = 0;
      const next = queue.shift();
      if (!next || cancelled) return;
      const [i, tex] = next;
      gl.initTexture(tex);
      built.setMap(i, tex);
      const s = st.current;
      s.loaded[i] = true;
      // Off screen it's simply there when the card next shows.
      if (!onScreen()) s.fade[i] = 1;
      kick();
      if (queue.length) idle = idleCb(upload, { timeout: 500 });
    };
    const load = () => {
      cards.forEach((c, i) => {
        if (!c.shot) return;
        loader.load(
          c.shot,
          (bitmap) => {
            if (cancelled) return bitmap.close?.();
            const tex = new Texture(bitmap);
            tex.flipY = false; // flipped in the decode
            tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
            tex.needsUpdate = true;
            textures.push(tex);
            queue.push([i, tex]);
            if (!idle) idle = idleCb(upload, { timeout: 500 });
          },
          undefined,
          () => {} // a failed load keeps the token plane
        );
      });
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        load();
      },
      { rootMargin: "100% 0px 100% 0px" }
    );
    io.observe(sectionRef.current);
    return () => {
      cancelled = true;
      io.disconnect();
      loader.abort(); // in-flight screenshot loads stop with the scene
      if (idle) cancelIdle(idle);
      for (const t of textures) {
        t.dispose();
        t.image?.close?.();
      }
    };
  }, [built, cards, gl, sectionRef, onScreen, kick]);

  // Picking: the card under a client point, or null. Uses the plane (with
  // its outline margin), unbent: close enough for a pointer.
  const ray = useRef(null);
  const pick = useCallback(
    (x, y) => {
      const box = boxRef.current?.getBoundingClientRect();
      const cam = camera.current;
      if (!built || !cam || !box || !box.width || !box.height) return null;
      const nx = ((x - box.left) / box.width) * 2 - 1;
      const ny = -((y - box.top) / box.height) * 2 + 1;
      if (Math.abs(nx) > 1 || Math.abs(ny) > 1) return null;
      ray.current ??= new Raycaster();
      built.group.updateMatrixWorld();
      cam.updateMatrixWorld();
      ray.current.setFromCamera(new Vector2(nx, ny), cam);
      const hits = ray.current.intersectObjects(
        built.meshes.filter((m) => m.visible),
        false
      );
      return hits.length ? built.meshes.indexOf(hits[0].object) : null;
    },
    [built, boxRef]
  );

  // A card's rectangle on screen (client px): its corners, placed by
  // `matrix` (a world matrix), projected.
  const project = useCallback(
    (matrix) => {
      const box = boxRef.current?.getBoundingClientRect();
      const cam = camera.current;
      if (!box || !cam) return null;
      cam.updateMatrixWorld();
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      const v = new Vector3();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.set((sx * CARD.w) / 2, (sy * CARD.h) / 2, 0).applyMatrix4(matrix).project(cam);
        const px = box.left + ((v.x + 1) / 2) * box.width;
        const py = box.top + ((1 - v.y) / 2) * box.height;
        l = Math.min(l, px);
        r = Math.max(r, px);
        t = Math.min(t, py);
        b = Math.max(b, py);
      }
      return new DOMRect(l, t, r - l, b - t);
    },
    [boxRef]
  );
  const rectOf = useCallback(
    (i) => {
      const mesh = built?.meshes[i];
      if (!mesh) return null;
      built.group.updateMatrixWorld();
      return project(mesh.matrixWorld);
    },
    [built, project]
  );
  // Where the centre card sits on screen (the pose of a card square in the
  // middle of the shelf, whichever it is): a zoom's Back lands its card there.
  const centreRect = useCallback(() => {
    if (!built) return null;
    const pose = arcPose(0, 0, FRAMING[shelf.current.mode === "deck" ? "deck" : "arc"].opts);
    built.group.updateMatrixWorld();
    const local = new Matrix4().makeTranslation(pose.x, pose.y, pose.z).multiply(new Matrix4().makeScale(pose.scale, pose.scale, pose.scale));
    return project(built.group.matrixWorld.clone().multiply(local));
  }, [built, project, shelf]);
  // Card i is drawn with its screenshot in full.
  const drawn = useCallback((i) => Boolean(built && st.current.loaded[i] && st.current.fade[i] >= 1), [built]);

  useEffect(() => {
    const s = shelf.current;
    s.invalidate = kick;
    s.pick = pick;
    s.rectOf = rectOf;
    s.centreRect = centreRect;
    s.drawn = drawn;
    kick();
    return () => {
      if (s.invalidate === kick) s.invalidate = null;
      if (s.pick === pick) s.pick = null;
      if (s.rectOf === rectOf) s.rectOf = null;
      if (s.centreRect === centreRect) s.centreRect = null;
      if (s.drawn === drawn) s.drawn = null;
    };
  }, [shelf, kick, pick, rectOf, centreRect, drawn]);

  // For the e2e checks of the card size and how many are in view: the stage
  // element's __arcRects() reports each shown card's rectangle on screen
  // ([x, y, w, h] in client px, null for a hidden card), worked out only when
  // called.
  useEffect(() => {
    const el = boxRef.current;
    if (!built || !el) return;
    const rects = () => built.meshes.map((m, i) => (m.visible && rectOf(i)) || null).map((r) => r && [r.x, r.y, r.width, r.height]);
    el.__arcRects = rects;
    return () => {
      if (el.__arcRects === rects) delete el.__arcRects;
    };
  }, [built, boxRef, rectOf]);

  // The scene going (a lost stage, a resize to a page without it) takes its
  // hover with it.
  useEffect(() => {
    const s = shelf.current;
    const c = st.current;
    return () => {
      if (c.hover !== null) s.onHover?.(null);
      c.hover = null;
    };
  }, [shelf]);

  // Each frame: the camera, the rotation and its speed, the arrival, the
  // hover, then every card's pose and uniforms. The default priority (0)
  // runs before the View, which draws the scene at priority 1.
  useFrame(() => {
    const cam = camera.current;
    const boxEl = boxRef.current;
    if (!built || !cam || !boxEl) return;
    const c = st.current;
    const s = shelf.current;
    const box = boxEl.getBoundingClientRect();
    const vh = window.innerHeight;
    if (!(box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < vh)) {
      c.last = 0; // the next frame on screen starts with no time step
      return;
    }
    const now = performance.now();
    const dt = c.last ? Math.min((now - c.last) / 1000, 0.1) : 0;
    c.last = now;
    const mode = s.mode === "deck" ? "deck" : "arc";
    const frame = FRAMING[mode];
    const count = built.meshes.length;

    // The camera: far enough that the centre card takes its share of the
    // width, and no more than its share of the height.
    const aspect = box.width / box.height;
    const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
    const cw = CARD.w * ARC.centreScale;
    const ch = CARD.h * ARC.centreScale;
    const dist = Math.max(cw / frame.width / (2 * tan * aspect), ch / frame.height / (2 * tan));
    const radius = frame.opts?.radius ?? ARC.radius;
    const key = `${mode}:${dist.toFixed(4)}`;
    if (c.frame !== key) {
      c.frame = key;
      cam.fov = FOV;
      cam.near = Math.max(0.1, dist * 0.25);
      cam.far = dist + 2 * radius + 4;
      cam.position.set(0, frame.lift * dist, radius + dist);
      cam.lookAt(0, 0, radius);
      cam.updateProjectionMatrix();
    }

    // The rotation shown eases after the target; its speed drives the bend.
    const target = Number.isFinite(s.target) ? s.target : 0;
    if (c.rot === null) c.rot = target;
    if (dt > 0) {
      const prev = c.rot;
      c.rot += (target - c.rot) * (1 - Math.exp(-dt * FOLLOW[mode]));
      if (Math.abs(target - c.rot) < 1e-4) c.rot = target;
      const v = (c.rot - prev) / dt;
      c.vel += ((Number.isFinite(v) ? v : 0) - c.vel) * (1 - Math.exp(-dt * 10));
      if (Math.abs(c.vel) < 0.01 && c.rot === target) c.vel = 0;
    }
    const bend = bendFor(c.vel);

    // The arrival starts once enough of the box is on screen; coming back
    // from a zoom, the cards are already in place.
    if (c.arriveFrom === null && s.returning) c.arriveFrom = now - ARRIVE_MS;
    if (c.arriveFrom === null) {
      const shown = (Math.min(box.bottom, vh) - Math.max(box.top, 0)) / box.height;
      if (shown >= ARRIVE_SHARE) c.arriveFrom = now;
    }
    const arrive = c.arriveFrom === null ? 0 : clamp01((now - c.arriveFrom) / ARRIVE_MS);
    if (arrive >= 1 && !c.arrived) {
      c.arrived = true;
      s.onArrived?.();
    }

    // The hover: the card under the resting pointer (desktop, once arrived).
    const hover = mode === "arc" && c.arrived && s.pointer ? pick(s.pointer.x, s.pointer.y) : null;
    if (hover !== c.hover) {
      c.hover = hover;
      s.onHover?.(hover);
    }

    let busy = c.rot !== target || bend !== 0 || (c.arriveFrom !== null && arrive < 1);
    const centre = Math.round(c.rot);
    const stepDeg = frame.opts?.stepDeg ?? ARC.stepDeg;
    const span = ARRIVE_MS - (count - 1) * STAGGER_MS;
    built.meshes.forEach((m, i) => {
      const u = m.material.uniforms;
      const arc = arcPose(i, c.rot, frame.opts);
      let pose = arc;
      let k = 1;
      if (!c.arrived) {
        k = easeInOut(clamp01((arrive * ARRIVE_MS - i * STAGGER_MS) / span));
        const deck = deckPose(stackSlot(i, centre, count), count);
        deck.z += radius; // the deck sits at the front of the circle
        pose = k >= 1 ? arc : mixPose(deck, arc, k);
      }
      // Past 90° round, a card would face away behind the circle.
      const angle = Math.abs(i - c.rot) * stepDeg;
      m.visible = angle <= 90 && s.hidden !== i;
      m.position.set(pose.x, pose.y, pose.z);
      m.rotation.set(0, pose.rotY, pose.rotZ);
      m.scale.setScalar(pose.scale);

      const near = 1 - clamp01(Math.abs(i - c.rot));
      // In the deck only the top card is lit; the light moves out with it.
      u.uLight.value = c.arrived ? near : i === centre ? 1 : near * k;
      u.uFogAmt.value = 0.62 * clamp01(angle / 90) * k;
      u.uBend.value = bend;

      // The outline: hovered or focused.
      const on = hover === i || s.focus === i ? 1 : 0;
      let tr = c.trace[i];
      if (tr !== on) {
        tr = dt > 0 ? (on ? Math.min(1, tr + dt / TRACE_IN_S) : Math.max(0, tr - dt / TRACE_OUT_S)) : tr;
        c.trace[i] = tr;
        busy = true;
      }
      u.uTrace.value = easeOut(tr);

      // A screenshot fades in over the token plane.
      if (c.loaded[i] && c.fade[i] < 1) {
        c.fade[i] = Math.min(1, c.fade[i] + (dt > 0 ? dt : 1 / 60) / FADE_S);
        busy = true;
      }
      u.uFade.value = c.fade[i];
    });
    if (busy) invalidate();
    else c.last = 0; // after an idle the next frame starts with no time step
  });

  return (
    <>
      {/* Placed and aimed each frame (above), never through props: a
          re-render would put it back. */}
      <PerspectiveCamera ref={camera} makeDefault />
      {built && <primitive object={built.group} />}
    </>
  );
}
