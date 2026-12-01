"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { ImageBitmapLoader, LinearFilter, Texture, Vector3 } from "three";
import { COLLAGE, cameraDistance, curvePose, developAt, focusMix, turnFade } from "@/lib/collage";
import { developMix } from "@/lib/halftone";
import { buildFrames, levelRange } from "./collageMaterial";

// The Lens strip's 3D scene (revisions R7: the photos in a row on a shallow
// curve), drawn by the one Stage canvas through the strip's SceneView
// (components/lens/LensCollage.jsx).
//
// `collage` is the strip's shared state (a ref): it writes the strip's offset
// (from the pinned scroll, lib/collage.js → stripOffset) and the hovered and
// focused frames (its DOM buttons sit over the frames and take the pointer
// and the keyboard); this writes back `invalidate`.
//
// - Layout: lib/collage.js. The DOM over the canvas (captions, buttons) is
//   placed with the same projection, so the camera here is the same: fov
//   COLLAGE.fov, at (0, 0, cameraDistance(box)), looking down -z. Each frame
//   sits at curvePose(s), `s` its place along the strip from the centre,
//   turned to lie along the curve; one turning away from the camera fades
//   out and is hidden before it's seen edge-on (lib/collage.js → turnFade,
//   the DOM's rule too).
// - Each frame develops from the halftone print into the photo as it slides
//   in toward the centre from the right (developAt(s) → developMix) and stays
//   developed once it has passed; it blends in its pre-blurred copy by
//   focusMix(s) toward either edge. Hover and keyboard focus trace the
//   electric outline round it (collageMaterial.js).
// - Warm-up: the Lens is far down the page, so nothing waits for it. On idle
//   after the scene mounts, its shader is compiled (one program for every
//   frame); the photos load from three viewports away, decoded off the main
//   thread (ImageBitmapLoader) with their blurred copy and auto-levels made
//   from a tiny downscale, and are uploaded one per idle moment
//   (renderer.initTexture). So the section's first draw only draws. Until a
//   photo is in, its frame is the mat and a plain mist window.
//   section[data-collage-photos] counts the photos in.
// - Render on demand: it asks for frames only while something moves (an
//   outline tracing, a photo fading in) and only while its box is on screen.
//   Scroll frames come from the Stage (it redraws on Lenis scroll while a
//   live scene is on screen). GPU resources are built in effects and freed
//   in their cleanups; in-flight loads are aborted with the scene.
const TRACE_IN_S = 0.45;
const TRACE_OUT_S = 0.25;
const FADE_S = 0.35;
const BLUR = { w: 24, h: 32 }; // the blurred copy's size: magnified, a soft blur
// The next/image width, about as the centre frame is drawn on a 2x screen. It
// must be in Next's default deviceSizes (640, 750, 828, 1080, …) and q=75 in
// its default qualities: next.config.js sets neither, and the optimizer
// refuses a width or quality it isn't configured for. Change one and change
// the other.
const TEXTURE_W = 828;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
// The photo through next/image's optimizer, at width w (its default quality).
const sized = (src, w) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;

// The auto-levels' range from a small bitmap's pixels.
function levelsOf(bitmap) {
  const c = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(bitmap.width, bitmap.height) : document.createElement("canvas");
  c.width = bitmap.width;
  c.height = bitmap.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  return levelRange(ctx.getImageData(0, 0, c.width, c.height).data);
}

export default function CollageScene({ collage, layout, frames, boxRef, sectionRef }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useRef(null);
  const [built, setBuilt] = useState(null);
  const st = useRef({ last: 0, trace: [], fade: [], loaded: [], view: "", D: 1 });

  // The frames: built in a commit, so a render React throws away never leaks
  // them; a layout effect, so they're in the scene before the first frame.
  useLayoutEffect(() => {
    const b = buildFrames(layout);
    const s = st.current;
    s.trace = layout.map(() => 0);
    s.fade = layout.map(() => 0);
    s.loaded = layout.map(() => false);
    setBuilt(b);
    return () => b.dispose();
  }, [layout]);

  // Whether the box is on screen, kept by an observer: the strip asks for a
  // frame from its scroll writes, so this never reads the layout there.
  const shown = useRef(false);
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1]; // the latest, if several queued
      shown.current = e.isIntersecting;
      if (e.isIntersecting) invalidate();
    });
    io.observe(boxRef.current);
    return () => io.disconnect();
  }, [boxRef, invalidate]);
  const onScreen = useCallback(() => shown.current, []);
  const kick = useCallback(() => {
    if (shown.current) invalidate();
  }, [invalidate]);

  // The tokens, read where the section is, again whenever the
  // theme changes.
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

  // The shader, compiled on idle once the frames are in the scene, so the
  // section's first draw doesn't stall on it. section[data-collage-warm]
  // says it's done.
  useEffect(() => {
    if (!built) return;
    const section = sectionRef.current;
    let id = 0;
    const run = () => {
      id = 0;
      if (!camera.current) return;
      gl.compile(scene, camera.current);
      if (section) section.dataset.collageWarm = "";
    };
    const idleCb = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout;
    id = idleCb(run, { timeout: 2000 });
    return () => {
      if (id) cancelIdle(id);
      if (section) delete section.dataset.collageWarm;
    };
  }, [built, gl, scene, sectionRef]);

  // The photos, from three viewports away: decoded off the main thread, then
  // each with its blurred copy and levels uploaded on an idle moment.
  useEffect(() => {
    const section = sectionRef.current;
    if (!built || !section) return;
    let cancelled = false;
    const owned = [];
    const queue = [];
    let idle = 0;
    const idleCb = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 50));
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout;
    const loader = new ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
    const upload = () => {
      idle = 0;
      const next = queue.shift();
      if (!next || cancelled) return;
      const { i, map, blur, levels } = next;
      gl.initTexture(map);
      gl.initTexture(blur);
      built.setMaps(i, map, blur, levels);
      const s = st.current;
      s.loaded[i] = true;
      if (section) section.dataset.collagePhotos = String(s.loaded.filter(Boolean).length);
      if (!onScreen()) s.fade[i] = 1; // off screen it's simply there next time
      kick();
      if (queue.length) idle = idleCb(upload, { timeout: 500 });
    };
    const texture = (image, mipmaps) => {
      const t = new Texture(image);
      t.flipY = false; // flipped in the decode
      if (!mipmaps) {
        t.generateMipmaps = false;
        t.minFilter = LinearFilter;
      } else t.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      owned.push(t);
      return t;
    };
    const failed = (i) => {
      if (!cancelled) collage.current.photoFailed?.(layout[i].n);
    };
    const load = () => {
      layout.forEach((f, i) => {
        const src = frames.find((fr) => fr.n === f.n)?.src;
        if (!src) return;
        loader.load(
          sized(src, TEXTURE_W),
          async (bitmap) => {
            if (cancelled) return bitmap.close?.();
            let small;
            try {
              small = await createImageBitmap(bitmap, { resizeWidth: BLUR.w, resizeHeight: BLUR.h, resizeQuality: "medium" });
            } catch {
              bitmap.close?.();
              return failed(i); // the frame shows its DOM photo instead of a blank window
            }
            if (cancelled) {
              bitmap.close?.();
              return small.close();
            }
            const levels = levelsOf(small);
            queue.push({ i, map: texture(bitmap, true), blur: texture(small, false), levels });
            if (!idle) idle = idleCb(upload, { timeout: 500 });
          },
          undefined,
          () => failed(i) // a failed load: the frame shows its DOM photo instead of a blank window
        );
      });
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        load();
      },
      { rootMargin: "300% 0px 300% 0px" }
    );
    io.observe(section);
    return () => {
      cancelled = true;
      delete section.dataset.collagePhotos;
      io.disconnect();
      loader.abort(); // in-flight photo loads stop with the scene
      if (idle) cancelIdle(idle);
      for (const t of owned) {
        t.dispose();
        t.image?.close?.();
      }
    };
  }, [built, layout, frames, gl, sectionRef, onScreen, kick, collage]);

  // drei's View draws into its box without clearing it (autoClear is off
  // for its scissored render), and a WebGL canvas nothing draws to keeps
  // showing its last image: a frame that slid out of the box would linger
  // there. The scene clears its box before each draw instead (the View has
  // set the scissor by then).
  useEffect(() => {
    const before = scene.onBeforeRender;
    scene.onBeforeRender = (renderer) => renderer.clear();
    return () => {
      scene.onBeforeRender = before;
    };
  }, [scene]);

  useEffect(() => {
    const s = collage.current;
    s.invalidate = kick;
    kick();
    return () => {
      if (s.invalidate === kick) s.invalidate = null;
    };
  }, [collage, kick]);

  // For the e2e checks of the curve (the centre frame largest, the DOM
  // buttons over the frames): the frame element's __lensRects() reports each
  // frame's rectangle as this camera draws it ([x, y, w, h] in client px,
  // null for a hidden frame), worked out only when called.
  useEffect(() => {
    const el = boxRef.current;
    if (!built || !el) return;
    const v = new Vector3();
    const rects = () => {
      const cam = camera.current;
      const box = el.getBoundingClientRect();
      if (!cam) return null;
      built.group.updateMatrixWorld();
      cam.updateMatrixWorld();
      return built.meshes.map((m, i) => {
        if (!m.visible) return null;
        const hw = layout[i].w / 2;
        const hh = (layout[i].w * COLLAGE.aspect) / 2;
        let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          v.set(sx * hw, sy * hh, 0).applyMatrix4(m.matrixWorld).project(cam);
          const px = box.left + ((v.x + 1) / 2) * box.width;
          const py = box.top + ((1 - v.y) / 2) * box.height;
          l = Math.min(l, px);
          r = Math.max(r, px);
          t = Math.min(t, py);
          b = Math.max(b, py);
        }
        return [l, t, r - l, b - t];
      });
    };
    el.__lensRects = rects;
    return () => {
      if (el.__lensRects === rects) delete el.__lensRects;
    };
  }, [built, boxRef, layout]);

  // Each frame: the camera, then every frame's pose, develop, focus, outline
  // and fade. The default priority (0) runs before the View, which draws the
  // scene at priority 1.
  useFrame(() => {
    const cam = camera.current;
    const boxEl = boxRef.current;
    if (!built || !cam || !boxEl) return;
    const c = st.current;
    const s = collage.current;
    const box = boxEl.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight)) {
      c.last = 0; // the next frame on screen starts with no time step
      return;
    }
    const now = performance.now();
    const dt = c.last ? Math.min((now - c.last) / 1000, 0.1) : 0;
    c.last = now;

    // The camera: framed for the box (lib/collage.js → cameraDistance), as
    // the DOM's projection is.
    const key = `${box.width}x${box.height}`;
    if (c.view !== key) {
      c.view = key;
      cam.fov = COLLAGE.fov;
      cam.aspect = box.width / box.height;
      cam.near = 0.05;
      cam.far = 40;
      c.D = cameraDistance(box);
      cam.position.set(0, 0, c.D);
      cam.updateProjectionMatrix();
    }
    const offset = Number.isFinite(s.offset) ? s.offset : 0;

    let busy = false;
    built.meshes.forEach((m, i) => {
      const u = m.material.uniforms;
      const at = i * COLLAGE.pitch - offset; // along the strip from the centre
      const pose = curvePose(at);
      const away = turnFade(pose.rotY, c.D);
      m.visible = away > 0;
      if (!m.visible) return;
      u.uAlpha.value = away;
      m.position.set(pose.x, 0, pose.z);
      m.rotation.set(0, pose.rotY, 0);
      const mix = developMix(developAt(at));
      u.uDots.value = mix.dots;
      u.uPhoto.value = mix.photo;
      u.uGrow.value = mix.grow;
      u.uFocus.value = focusMix(at);

      const on = s.hover === i || s.focus === i ? 1 : 0;
      let tr = c.trace[i];
      if (tr !== on) {
        tr = dt > 0 ? (on ? Math.min(1, tr + dt / TRACE_IN_S) : Math.max(0, tr - dt / TRACE_OUT_S)) : tr;
        c.trace[i] = tr;
        busy = true;
      }
      u.uTrace.value = easeOut(tr);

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
      {/* Placed each frame (above), never through props: a re-render would
          put it back. */}
      <PerspectiveCamera ref={camera} makeDefault fov={COLLAGE.fov} near={0.05} far={40} />
      {built && <primitive object={built.group} />}
    </>
  );
}
