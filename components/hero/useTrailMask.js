"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CanvasTexture, LinearFilter } from "three";
import { useThree } from "@react-three/fiber";
import { FADE_S } from "@/lib/heroArrival";
import { STALE_MS, TAP, TRAIL, fade, ghostPoint, radiusForSpeed, stampsBetween } from "@/lib/trail";

// The hero's trail mask (docs/v5/design.md § 6.1 → "Hover (desktop)" and
// "Phones"): a 256² offscreen canvas stretched over the stage, white where
// the in-game headset and the mist show (headsetMaterials.js reads its red
// channel as uTrail). Four things paint it:
//   - the pointer's moves (mouse and pen), as a ribbon of stamps that fades
//     over TRAIL.lifeS and widens with speed;
//   - a held reveal (TRAIL.restR) under a pointer resting on the stage, which
//     shrinks away when it leaves;
//   - the ghost loop: after TRAIL.idleS without pointer movement, or with the
//     pointer off the stage, a scripted swoop, then a rest, and again;
//   - taps (touch): a burst at the tap point. Passive listeners, no capture,
//     so touch scrolling is never touched.
//
// The mask is redrawn from its live stamps (and cleared when none are left),
// never decayed in place, so it empties exactly. A frame costs one sprite
// blit per live stamp, and the stamps are capped. It owns its texture.
//
// The caller (HeadsetScene) calls step() once a frame while the stage is on
// screen: step paints the mask, asks for another frame while anything is
// alive (else sets a timer for the ghost's next swoop), and returns whether
// the mask is non-empty.
const SIZE = 256;
const MAX_STAMPS = 320;
const TAP_SLOP_PX = 12;
const TAP_MAX_MS = 600;

// One soft white blob, drawn scaled for every stamp.
function makeSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export default function useTrailMask({ stageRef, enabled }) {
  const invalidate = useThree((s) => s.invalidate);
  // The mask is made in an effect (creating canvases in render is impure and
  // StrictMode runs it twice) and freed by the same effect's cleanup.
  const [mask, setMask] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    const texture = new CanvasTexture(canvas);
    texture.generateMipmaps = false;
    texture.minFilter = texture.magFilter = LinearFilter;
    const made = { canvas, ctx, texture, sprite: makeSprite() };
    setMask(made);
    return () => {
      texture.dispose();
      setMask(null);
    };
  }, [enabled]);
  const st = useRef({
    stamps: [],
    over: false,
    pos: null, // the pointer, in stage px
    last: null, // the previous pointer sample: { x, y, t }
    speed: 0,
    moveAt: -Infinity,
    hold: { x: 0, y: 0, k: 0, t: 0 },
    ghost: { from: null, prev: null, t: 0 },
    tap: null,
    wake: 0,
    hintHide: 0,
    active: false,
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!mask || !stage) return;
    const s = st.current;
    const ready = () => stage.dataset.headset === "drawn";
    const local = (e) => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const push = (stamp) => {
      s.stamps.push(stamp);
      if (s.stamps.length > MAX_STAMPS) s.stamps.splice(0, s.stamps.length - MAX_STAMPS);
    };
    const onMove = (e) => {
      if (e.pointerType === "touch" || !ready()) return;
      const now = performance.now();
      const p = local(e);
      s.over = true;
      s.moveAt = now;
      if (s.last && now - s.last.t <= STALE_MS) {
        const dt = Math.max(1, now - s.last.t);
        const v = (Math.hypot(p.x - s.last.x, p.y - s.last.y) / dt) * 1000;
        s.speed += (v - s.speed) * 0.5;
        const r = radiusForSpeed(s.speed);
        for (const q of stampsBetween(s.last, p)) push({ x: q.x, y: q.y, t: now, r });
      } else {
        s.speed = 0;
        push({ x: p.x, y: p.y, t: now, r: radiusForSpeed(0) });
      }
      s.last = { x: p.x, y: p.y, t: now };
      s.pos = p;
      invalidate();
    };
    const onEnter = (e) => {
      if (e.pointerType === "touch") return;
      s.over = true;
      s.moveAt = performance.now();
      invalidate();
    };
    const onLeave = (e) => {
      if (e.pointerType === "touch") return;
      s.over = false;
      s.pos = null;
      s.last = null;
      s.speed = 0;
      invalidate();
    };
    const onDown = (e) => {
      if (e.pointerType !== "touch") return;
      s.tap = { id: e.pointerId, ...local(e), t: performance.now() };
    };
    const onUp = (e) => {
      const tap = s.tap;
      s.tap = null;
      if (!tap || tap.id !== e.pointerId || e.pointerType !== "touch") return;
      const now = performance.now();
      const p = local(e);
      if (now - tap.t > TAP_MAX_MS || Math.hypot(p.x - tap.x, p.y - tap.y) > TAP_SLOP_PX) return;
      // The hint has done its job: fade it, then take it out of the layout.
      const hint = stage.closest("[data-hero]")?.querySelector("[data-hud-hint]");
      if (hint && hint.style.display !== "none") {
        hint.style.transition = `opacity ${FADE_S}s linear`;
        hint.style.opacity = "0";
        clearTimeout(s.hintHide);
        s.hintHide = setTimeout(() => (hint.style.display = "none"), FADE_S * 1000);
      }
      if (!ready()) return;
      push({ x: p.x, y: p.y, t: now, r: TAP.r0, r1: TAP.r1, life: TAP.lifeS });
      invalidate();
    };
    const onCancel = () => (s.tap = null);
    const opts = { passive: true };
    stage.addEventListener("pointermove", onMove, opts);
    stage.addEventListener("pointerenter", onEnter, opts);
    stage.addEventListener("pointerleave", onLeave, opts);
    stage.addEventListener("pointerdown", onDown, opts);
    stage.addEventListener("pointerup", onUp, opts);
    stage.addEventListener("pointercancel", onCancel, opts);
    return () => {
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerenter", onEnter);
      stage.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onCancel);
      clearTimeout(s.wake);
      clearTimeout(s.hintHide);
    };
  }, [mask, stageRef, invalidate]);

  // Stops the ghost's timer (the stage has left the screen).
  const sleep = useCallback(() => {
    const s = st.current;
    clearTimeout(s.wake);
    s.ghost.from = null;
    s.ghost.prev = null;
  }, []);

  // Paints the mask for this frame. `ghostOk`: the ghost may run (the
  // headset's light is baked, so its first swoop doesn't stall).
  const step = (now, { onScreen, ghostOk }) => {
    const s = st.current;
    const stage = stageRef.current;
    clearTimeout(s.wake);
    if (!mask || !stage) return false;
    if (!onScreen) {
      sleep();
      return s.active;
    }
    const { width: w, height: h } = stage.getBoundingClientRect();
    if (!w || !h) return s.active;

    // The ghost: eligible with the pointer off the stage or idle on it.
    const g = s.ghost;
    const cycle = (TRAIL.swoopS + TRAIL.restS) * 1000;
    const idleLeft = s.moveAt + TRAIL.idleS * 1000 - now;
    const eligible = ghostOk && (!s.over || idleLeft <= 0);
    if (!eligible) {
      g.from = null;
      g.prev = null;
    } else {
      if (g.from === null) g.from = now;
      const p = ghostPoint((now - g.from) / 1000, { x: 0, y: 0, w, h });
      if (p) {
        if (g.prev && now - g.t <= STALE_MS) {
          const v = (Math.hypot(p.x - g.prev.x, p.y - g.prev.y) / Math.max(1, now - g.t)) * 1000;
          const r = radiusForSpeed(v);
          for (const q of stampsBetween(g.prev, p)) s.stamps.push({ x: q.x, y: q.y, t: now, r });
        } else s.stamps.push({ x: p.x, y: p.y, t: now, r: radiusForSpeed(0) });
        g.prev = p;
        g.t = now;
        if (s.stamps.length > MAX_STAMPS) s.stamps.splice(0, s.stamps.length - MAX_STAMPS);
      } else g.prev = null;
    }

    // The held reveal grows under a pointer on the stage and shrinks away
    // when it leaves, over TRAIL.lifeS.
    const hold = s.hold;
    const target = s.over && s.pos ? 1 : 0;
    const was = hold.k;
    hold.k = target === 1 ? Math.min(1, hold.k + (now - (hold.t || now)) / (TRAIL.lifeS * 1000)) : Math.max(0, hold.k - (now - (hold.t || now)) / (TRAIL.lifeS * 1000));
    hold.t = now;
    if (s.pos && (hold.x !== s.pos.x || hold.y !== s.pos.y)) {
      hold.x = s.pos.x;
      hold.y = s.pos.y;
    }

    // Paint: black, then each live stamp (in stage px, stretched to the mask).
    const { ctx, texture, sprite } = mask;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.setTransform(SIZE / w, 0, 0, SIZE / h, 0, 0);
    const live = [];
    for (const q of s.stamps) {
      const age = (now - q.t) / 1000;
      const life = q.life ?? TRAIL.lifeS;
      if (age >= life) continue;
      live.push(q);
      let r = q.r;
      if (q.r1) {
        const k = age / life;
        r = q.r + (q.r1 - q.r) * (1 - (1 - k) * (1 - k));
      }
      ctx.globalAlpha = fade(age, life);
      ctx.drawImage(sprite, q.x - r, q.y - r, 2 * r, 2 * r);
    }
    s.stamps = live;
    if (hold.k > 0) {
      const e = hold.k * hold.k * (3 - 2 * hold.k);
      ctx.globalAlpha = 1;
      const r = TRAIL.restR * e;
      ctx.drawImage(sprite, hold.x - r, hold.y - r, 2 * r, 2 * r);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    texture.needsUpdate = true;

    s.active = live.length > 0 || hold.k > 0;
    if (live.length > 0 || hold.k !== target || hold.k !== was) invalidate();
    else if (ghostOk) {
      // Nothing alive: wake for the ghost's next swoop, or for the pointer's
      // idle moment.
      let wait = null;
      if (eligible) wait = cycle - ((now - g.from) % cycle);
      else if (s.over) wait = idleLeft;
      if (wait !== null) s.wake = setTimeout(invalidate, Math.max(16, wait));
    }
    return s.active;
  };

  return { texture: mask?.texture ?? null, invalidate, step, sleep };
}
