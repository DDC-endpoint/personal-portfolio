"use client";
import { useEffect } from "react";
import { HALFTONE, dotRadius, developMix, levels, dotTone, scrollDevelop, dotGrid } from "@/lib/halftone";

// Drives one Lens photo's halftone → colour develop on its canvas (maths in
// lib/halftone.js), in one of two ways:
// - Tied to scroll (Damian; the static strip's tiles): it starts as the
//   tile's top enters the bottom of the screen, is complete when the tile's
//   centre reaches the screen's centre, and runs back as you scroll up; above
//   the screen a tile stays developed.
// - Driven (`driveRef`; the viewfinder, round 2 Q5, where each shutter click
//   develops the next photo on a clock): the hook sets driveRef.current to
//   { set(t), swap(), ready() }. swap() is called once the <img> has its next
//   photo: the print goes back to the bare field until that photo is sampled,
//   and ready() resolves once it is (or it failed); set(t) shows the develop
//   at t. Nothing here listens to the scroll.
// The photo's root carries the state as data-develop:
//   halftone (0) ↔ developing ↔ developed (1)
//   static (reduced motion: the photo shows in colour, nothing runs)
// The canvas sits under the photo and draws an ivory field of electric dots
// sized by tone; the photo fades in over it. Scroll work is shared by every
// tile: one rAF reads all their positions, then writes all their develops
// (repainting only a tile whose develop changed), so a scrolled frame lays
// the page out once however many tiles there are; tiles whose section is
// more than a screen away sit it out. The photo
// is hidden from JS, so without JS it simply shows. A photo that fails to load
// leaves the bare mat.

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The tiles on the page: { near, settle, read(), write(t) }.
const tiles = new Set();
let frame = 0;
function run() {
  frame = 0;
  const due = [];
  for (const tile of tiles) {
    if (!tile.near && !tile.settle) continue;
    tile.settle = false;
    due.push(tile, tile.read()); // every read first…
  }
  for (let i = 0; i < due.length; i += 2) due[i].write(due[i + 1]); // …then every write
}
const schedule = () => {
  if (!frame) frame = requestAnimationFrame(run);
};
function join(tile) {
  if (!tiles.size) {
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
  }
  tiles.add(tile);
}
function leave(tile) {
  tiles.delete(tile);
  if (tiles.size) return;
  window.removeEventListener("scroll", schedule);
  window.removeEventListener("resize", schedule);
  cancelAnimationFrame(frame);
  frame = 0;
}
const RESAMPLE_MS = 150; // resizes settle before the photo is sampled again

export function useDevelop({ rootRef, canvasRef, imgRef, driveRef = null }) {
  useEffect(() => {
    const root = rootRef.current, canvas = canvasRef.current, img = imgRef.current;
    if (!root || !canvas || !img) return;
    if (reducedMotion()) {
      root.dataset.develop = "static";
      if (driveRef) driveRef.current = { set() {}, swap() {}, ready: () => Promise.resolve() };
      return;
    }
    const ctx = canvas.getContext("2d");
    const { CELL } = HALFTONE;
    let W = 0, H = 0, cols = 0, rows = 0, lum = null, colours = null;
    let t = -1, failed = false, disposed = false, sampleRun = 0, resample = 0;
    // The photo and the size the latest sample was taken at: a load event
    // for a photo already sampled at this size (the first one, sampled on the
    // first resize) doesn't decode it a second time.
    let sampled = "";
    const sampleKey = () => `${img.currentSrc}|${W}|${H}`;
    // The print for the photo now in the <img>: settled once it's sampled
    // (or failed), for a driven develop to wait on.
    let printed = null;
    const nextPrint = () => {
      let done;
      const p = new Promise((r) => (done = r));
      printed = { p, done };
    };
    const settle = () => printed?.done();
    nextPrint();

    const readColours = () => {
      // The tone follows the tokens: dark when the page colour is dark (the
      // dark theme).
      const s = getComputedStyle(canvas);
      const v = (n) => `rgb(${s.getPropertyValue(n).trim().split(/\s+/).join(",")})`;
      const ivory = s.getPropertyValue("--c-ivory").trim().split(/\s+/).map(Number);
      colours = { ivory: v("--c-ivory"), electric: v("--c-electric"), dark: ivory[0] < 128 };
    };

    function paint({ dots, grow }) {
      ctx.clearRect(0, 0, W, H);
      if (!lum) return;
      ctx.globalAlpha = 1;
      ctx.fillStyle = colours.ivory;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = dots;
      ctx.fillStyle = colours.electric;
      ctx.beginPath();
      // Dots sit at the centres of the cells the photo was sampled into,
      // stretched to the tile's current size (a resize repaints before the
      // resample lands), so the print always registers with the photo.
      const cw = W / cols, ch = H / rows, cell = Math.min(cw, ch);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const rad = dotRadius(dotTone(lum[r * cols + c], colours.dark), cell) * grow;
          if (rad < 0.25) continue;
          const x = (c + 0.5) * cw, y = (r + 0.5) * ch;
          ctx.moveTo(x + rad, y);
          ctx.arc(x, y, rad, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Shows the develop at the current t: the photo's opacity, and the print
    // under it until the photo has fully taken over.
    function draw() {
      const mix = developMix(t);
      img.style.opacity = String(mix.photo);
      if (t >= 1) ctx.clearRect(0, 0, W, H);
      else paint(mix);
    }

    // The develop for where the tile is now (a layout read)…
    const read = () => {
      const r = root.getBoundingClientRect();
      return scrollDevelop(r.top, r.height, window.innerHeight);
    };
    // …and showing it (writes only).
    const write = (next) => {
      if (next === t) return;
      t = next;
      root.dataset.develop = t === 0 ? "halftone" : t === 1 ? "developed" : "developing";
      draw();
    };
    const tile = { near: true, settle: false, read, write };

    function fail() {
      failed = true;
      sampled = "";
      lum = null;
      ctx.clearRect(0, 0, W, H);
      settle();
    }

    // Reads one luminance value per dot cell from an object-cover crop of the
    // photo. The crop is worked out on the decoded file's own pixels: with
    // srcset, naturalWidth is the photo's CSS size, not the size of the file
    // the screen's density picked, and a crop in those units lands off the
    // photo. The downscale happens in createImageBitmap, so the main thread
    // only ever reads a cols × rows bitmap.
    //
    // The file is decoded off the main thread: createImageBitmap(img) decodes
    // it on the main thread (54-57 ms a shutter on a mid-range phone, for an
    // image the page already decodes on a raster worker to show it), where
    // the same file, read back from the HTTP cache as a Blob, decodes on a
    // worker. Same decoder, same pixels: the print is unchanged. If the file
    // can't be read back, the <img> itself is decoded, as before.
    async function decodeFile() {
      try {
        const res = await fetch(img.currentSrc, { cache: "force-cache" });
        if (res.ok) return await createImageBitmap(await res.blob());
      } catch {
        // read back below
      }
      return createImageBitmap(img);
    }
    async function sample() {
      if (failed || !W || !H || !img.complete || !img.naturalWidth) return;
      const run = ++sampleRun;
      sampled = sampleKey();
      const { cols: c, rows: r } = dotGrid(W, H, CELL);
      let full, bitmap;
      try {
        full = await decodeFile();
        const nw = full.width, nh = full.height;
        const scale = Math.max(W / nw, H / nh);
        const sw = W / scale, sh = H / scale;
        bitmap = await createImageBitmap(full, (nw - sw) / 2, (nh - sh) / 2, sw, sh, {
          resizeWidth: c,
          resizeHeight: r,
          resizeQuality: "medium",
        });
      } catch {
        if (run === sampleRun) fail();
        return;
      } finally {
        full?.close();
      }
      if (disposed || run !== sampleRun) return bitmap.close();
      const off = document.createElement("canvas");
      off.width = c;
      off.height = r;
      const octx = off.getContext("2d", { willReadFrequently: true });
      octx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const px = octx.getImageData(0, 0, c, r).data;
      const next = new Float32Array(c * r);
      for (let i = 0; i < next.length; i++)
        next[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
      cols = c;
      rows = r;
      lum = levels(next);
      draw();
      settle();
    }

    // Sized from the observer entry, so it never forces a layout of its own.
    const ro = new ResizeObserver(([entry]) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = entry.contentRect.width;
      H = entry.contentRect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Resizing the canvas clears it: repaint from the last sample at once,
      // then sample again once the resize settles.
      if (!lum) return sample();
      draw();
      clearTimeout(resample);
      resample = setTimeout(sample, RESAMPLE_MS);
    });
    ro.observe(canvas);

    // The dots follow a theme change, at any point in the develop.
    const mo = new MutationObserver(() => {
      readColours();
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    readColours();
    let io = null;
    if (driveRef) {
      write(0);
      driveRef.current = {
        set: write,
        // The <img> has its next photo: back to the bare field until it's
        // sampled. Swapped in a commit, so its load event always follows,
        // even from the cache: the photo is sampled there, once, and not in
        // the commit (a decode on the main thread is the costly part, and in
        // React's commit it held the shutter's next frame).
        swap() {
          sampleRun++;
          failed = false;
          sampled = "";
          lum = null;
          nextPrint();
          t = -1;
          write(0);
        },
        ready: () => printed.p,
      };
    } else {
      write(read());
      join(tile);
      // Near: the tile's section within a screen of the view. Leaving, it
      // settles once more where it ended up.
      io = new IntersectionObserver(
        (entries) => {
          const e = entries[entries.length - 1]; // the latest, if several queued
          tile.near = e.isIntersecting;
          tile.settle = true;
          schedule();
        },
        { rootMargin: "100% 0px 100% 0px" }
      );
      io.observe(root.closest("section") ?? root);
    }
    // A photo that has come in: sampled, unless this photo at this size
    // already was (a decode on the main thread is the costly part).
    const onLoad = () => {
      if (sampleKey() !== sampled) sample();
    };
    img.addEventListener("load", onLoad);
    img.addEventListener("error", fail);
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) fail();

    return () => {
      disposed = true;
      clearTimeout(resample);
      settle();
      if (driveRef) driveRef.current = null;
      else leave(tile);
      io?.disconnect();
      ro.disconnect();
      mo.disconnect();
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", fail);
    };
  }, [rootRef, canvasRef, imgRef, driveRef]);
}
