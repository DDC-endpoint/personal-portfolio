"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { STALE_MS, radiusForSpeed, stampsBetween, fade } from "@/lib/trail";
import { MIST, mistWanted, liveStamps, mistSuppressed } from "@/lib/mist";

// The site-wide cursor mist: a faint electric trail behind the pointer, on
// every page. A light 2D canvas (no three, no WebGL), mounted once by the
// site layout (so the lab, a separate route group, never gets it). The hero's
// own 3D trail keeps its job while it is drawing: the mist neither stamps nor
// draws while the hero is on screen with a headset stage (data-headset), so
// the two never stack.
//
// Not mounted at all on touch (no fine hovering pointer), with reduced
// motion or in forced colours, and it follows those settings live. One rAF
// loop runs only while a stamp is alive; once the trail has faded the canvas
// is cleared and the loop stops. No layout reads: the size is cached on
// resize and the pointer's client coordinates are canvas coordinates.
const QUERIES = ["(hover: hover) and (pointer: fine)", "(prefers-reduced-motion: reduce)", "(forced-colors: active)"];

function allowed() {
  const [fine, reduced, forced] = QUERIES.map((q) => window.matchMedia(q).matches);
  return mistWanted({ finePointer: fine, reducedMotion: reduced, forcedColors: forced });
}

// One soft blob in the theme's electric, drawn scaled for every stamp.
function makeSprite() {
  const rgb = getComputedStyle(document.documentElement).getPropertyValue("--c-electric").trim().split(/\s+/).join(",") || "37,99,235";
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.35, `rgba(${rgb},0.85)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export default function CursorMist() {
  const [on, setOn] = useState(false);
  const canvasRef = useRef(null);
  const watchRef = useRef(null);
  const pathname = usePathname();

  // Whether the mist exists: the three media checks, live.
  useEffect(() => {
    const mqs = QUERIES.map((q) => window.matchMedia(q));
    const sync = () => setOn(allowed());
    sync();
    mqs.forEach((m) => m.addEventListener("change", sync));
    return () => mqs.forEach((m) => m.removeEventListener("change", sync));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!on || !canvas) return;
    const ctx = canvas.getContext("2d");
    let sprite = makeSprite();
    let w = 0;
    let h = 0;
    const size = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MIST.dprCap, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    };
    size();

    // The hero's visibility, by observer (no per-frame layout reads). It is
    // looked up again at pointer time, so a page change finds its own hero;
    // the headset stage is a DOM query at pointer time, not per frame.
    let hero = null;
    let heroOn = false;
    let io = null;
    const watchHero = () => {
      const el = document.querySelector("[data-hero]");
      if (el === hero) return;
      io?.disconnect();
      hero = el;
      heroOn = false;
      if (!el) return;
      io = new IntersectionObserver((es) => (heroOn = es[es.length - 1].isIntersecting));
      io.observe(el);
    };
    watchRef.current = watchHero;
    watchHero();
    const suppressed = () => {
      watchHero();
      return mistSuppressed({ heroOnScreen: heroOn, heroHas3D: Boolean(hero?.querySelector("[data-headset]")) });
    };

    let stamps = [];
    let last = null;
    let speed = 0;
    let raf = 0;
    const dev = process.env.NODE_ENV !== "production";
    const draw = (now) => {
      raf = 0;
      if (dev) window.__mistFrames = (window.__mistFrames || 0) + 1;
      stamps = liveStamps(stamps, now);
      ctx.clearRect(0, 0, w, h);
      for (const q of stamps) {
        ctx.globalAlpha = fade((now - q.t) / 1000);
        ctx.drawImage(sprite, q.x - q.r, q.y - q.r, 2 * q.r, 2 * q.r);
      }
      ctx.globalAlpha = 1;
      canvas.dataset.mist = stamps.length ? "live" : "idle";
      if (stamps.length) raf = requestAnimationFrame(draw);
    };
    const onMove = (e) => {
      if (e.pointerType === "touch") return;
      // rAF and pointer timestamps share one clock (performance.now).
      const now = performance.now();
      if (suppressed()) {
        last = null;
        return;
      }
      const p = { x: e.clientX, y: e.clientY };
      if (last && now - last.t <= STALE_MS) {
        const dt = Math.max(1, now - last.t);
        const v = (Math.hypot(p.x - last.x, p.y - last.y) / dt) * 1000;
        speed += (v - speed) * 0.5;
        const r = radiusForSpeed(speed);
        for (const q of stampsBetween(last, p)) stamps.push({ x: q.x, y: q.y, t: now, r });
      } else {
        speed = 0;
        stamps.push({ x: p.x, y: p.y, t: now, r: radiusForSpeed(0) });
      }
      if (stamps.length > MIST.maxStamps) stamps.splice(0, stamps.length - MIST.maxStamps);
      last = { x: p.x, y: p.y, t: now };
      if (!raf) raf = requestAnimationFrame(draw);
    };
    const onLeave = () => (last = null);

    // The theme's electric changes with the theme class.
    const mo = new MutationObserver(() => (sprite = makeSprite()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave, { passive: true });
    window.addEventListener("resize", size, { passive: true });
    return () => {
      watchRef.current = null;
      cancelAnimationFrame(raf);
      io?.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", size);
    };
  }, [on]);

  // A page change brings its own hero (or none): watch it as soon as it is in.
  useEffect(() => watchRef.current?.(), [pathname, on]);

  if (!on) return null;
  return (
    <canvas
      ref={canvasRef}
      data-cursor-mist=""
      data-mist="idle"
      aria-hidden="true"
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", zIndex: MIST.z, pointerEvents: "none", opacity: MIST.alpha }}
    />
  );
}
