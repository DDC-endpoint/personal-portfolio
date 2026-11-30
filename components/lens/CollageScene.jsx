"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { ImageBitmapLoader, LinearFilter, Texture } from "three";
import { COLLAGE, developAt, focusMix } from "@/lib/collage";
import { developMix } from "@/lib/halftone";
import { buildFrames, levelRange } from "./collageMaterial";

// The Lens collage's 3D scene (docs/v5/design.md § 6.6), drawn by the one
// Stage canvas through the Lens's SceneView (components/Lens.jsx).
//
// `collage` is the Lens's shared state (a ref): it writes the camera's z
// (from the pinned scroll, lib/collage.js → cameraZ) and the hovered and
// focused frames (its DOM buttons sit over the frames and take the pointer
// and the keyboard); this writes back `invalidate`.
//
// - Layout: lib/collage.js. The DOM over the canvas (captions, buttons) is
//   placed with the same projection, so the camera here is the same: fov
//   COLLAGE.fov, at (0, 0, camZ), looking down -z, the box's aspect.
// - Each frame develops from the halftone print into the photo as the camera
//   nears it (developAt → developMix), and blends in its pre-blurred copy by
//   focusMix as it falls back. Hover and keyboard focus trace the electric
//   outline round it (collageMaterial.js).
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
// next/image widths, about as drawn up close. They must be in Next's default
// deviceSizes (640, 750, 828, 1080, …) and q=75 in its default qualities:
// next.config.js sets neither, and the optimizer refuses a width or quality
// it isn't configured for. Change one and change the other.
const TEXTURE_W = { desktop: 828, mobile: 640 };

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

export default function CollageScene({ collage, layout, frames, boxRef, sectionRef, mobile }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useRef(null);
  const [built, setBuilt] = useState(null);
  const st = useRef({ last: 0, trace: [], fade: [], loaded: [], aspect: 0 });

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

  const onScreen = useCallback(() => {
    const r = boxRef.current?.getBoundingClientRect();
    return Boolean(r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight);
  }, [boxRef]);
  const kick = useCallback(() => {
    if (onScreen()) invalidate();
  }, [onScreen, invalidate]);

  // The tokens, read where the section is, again whenever the theme or the
  // page's chapter changes.
  useEffect(() => {
    if (!built) return;
    const read = () => {
      if (!sectionRef.current) return;
      built.setTokens(getComputedStyle(sectionRef.current));
      kick();
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-chapter-now"] });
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
    const width = TEXTURE_W[mobile ? "mobile" : "desktop"];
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
          sized(src, width),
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
  }, [built, layout, frames, mobile, gl, sectionRef, onScreen, kick, collage]);

  // drei's View draws into its box without clearing it (autoClear is off
  // for its scissored render), and a WebGL canvas nothing draws to keeps
  // showing its last image: once the camera has passed every frame there'd
  // be no draw at all, and the frames would linger. The scene clears its box
  // before each draw instead (the View has set the scissor by then).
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

  // Each frame: the camera, then every frame's develop, focus, outline and
  // fade. The default priority (0) runs before the View, which draws the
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

    const aspect = box.width / box.height;
    if (cam.fov !== COLLAGE.fov || c.aspect !== aspect) {
      c.aspect = aspect;
      cam.fov = COLLAGE.fov;
      cam.aspect = aspect;
      cam.near = 0.05;
      cam.far = 40;
      cam.updateProjectionMatrix();
    }
    const camZ = Number.isFinite(s.camZ) ? s.camZ : 0;
    cam.position.set(0, 0, camZ);

    let busy = false;
    built.meshes.forEach((m, i) => {
      const u = m.material.uniforms;
      const distance = camZ - layout[i].z;
      m.visible = distance > COLLAGE.near;
      if (!m.visible) return;
      const mix = developMix(developAt(distance));
      u.uDots.value = mix.dots;
      u.uPhoto.value = mix.photo;
      u.uGrow.value = mix.grow;
      u.uFocus.value = focusMix(distance);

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
