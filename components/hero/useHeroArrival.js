"use client";
import { useEffect } from "react";
import { onReveal } from "@/lib/motion";
import { ARRIVAL, EASE_CSS, FADE_S, RISE_EASE_CSS, lineWindow, riseFrom, timing } from "@/lib/heroArrival";
import { LABEL_MS, TICK_MS, scrambleText } from "@/lib/decode";

// Plays the hero's arrival (lib/heroArrival.js) once the curtain clears
// (lib/motion.js → onReveal), on every arrival on Home.
//
// Everything that moves is a transform or opacity on WAAPI, so it runs on the
// compositor while the main thread is busy with the lift and the 3D stage's
// chunk. The start states are CSS (globals.css → "The hero"), set only with
// JS and motion allowed, so the server HTML and no-JS visitors get the
// finished hero. The photo is never hidden by opacity: it paints in place
// under the curtain, under a page-coloured cover (so it's the LCP element);
// as the arrival starts, the cover goes (its CSS hold ends with the hero's
// data-arrival) and in the same frame the rise puts the photo, the glow and
// the headset ([data-hero-rise]) with their top on the screen's bottom edge.
//
// The hero's data-arrival says where it is: (none) → "playing" → "done".
// At "done" the CSS start states stop applying and the animations are
// cancelled, so every element is back on its plain styles (later scroll work,
// plan Task 15, owns them from there).
//
// "ddc:hero-drawn" fires on window once per arrival as the headset's draw
// starts (ARRIVAL.draw), and the hero gets data-hero-drawn at the same
// moment, for a scene that mounts later than the event. detail.instant is
// true when the hero arrived with no animation (reduced motion, forced
// colours, a hidden tab, a load below the hero): draw the headset whole.
const still = () => window.matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches;

export function useHeroArrival(ref) {
  useEffect(() => {
    const hero = ref.current;
    if (!hero) return;
    const q = (sel) => [...hero.querySelectorAll(sel)];
    // The decoding labels' real text, from the server HTML.
    const labels = q("[data-hud-decode]").map((el) => [el, el.textContent]);
    let anims = [];
    let timers = [];
    let raf = 0;
    let live = true;

    const drawn = (instant) => {
      if (hero.hasAttribute("data-hero-drawn")) return;
      hero.setAttribute("data-hero-drawn", "");
      window.dispatchEvent(new CustomEvent("ddc:hero-drawn", { detail: { instant } }));
    };

    const stop = () => {
      for (const t of timers) clearTimeout(t);
      timers = [];
      cancelAnimationFrame(raf);
      for (const [el, text] of labels) el.textContent = text;
    };

    const done = (instant) => {
      if (!live) return;
      stop();
      hero.dataset.arrival = "done";
      for (const a of anims) a.cancel();
      anims = [];
      drawn(instant);
    };

    // The P1 tag and the status resolve out of noise (they're text).
    const decode = () => {
      const start = performance.now();
      let last = -Infinity;
      const step = (now) => {
        const p = (now - start) / LABEL_MS;
        if (p >= 1) return labels.forEach(([el, text]) => (el.textContent = text));
        if (now - last >= TICK_MS) {
          last = now;
          for (const [el, text] of labels) el.textContent = scrambleText(text, p);
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const play = () => {
      hero.dataset.arrival = "playing";
      const run = (el, keyframes, span, easing = EASE_CSS) => {
        if (el) anims.push(el.animate(keyframes, { ...timing(span), easing, fill: "both" }));
      };
      // 1. The corner brackets draw in from their corners.
      for (const el of q("[data-hud-bracket]")) run(el, [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], ARRIVAL.brackets);
      // 2. The photo rises from below the screen into place. The stage
      //    itself never moves, so its box is where the photo comes to rest.
      const [rise] = q("[data-hero-rise]"), [stage] = q("[data-hero-stage]");
      if (rise && stage) {
        const from = riseFrom(stage.getBoundingClientRect().top, window.innerHeight);
        run(rise, [{ transform: `translateY(${from}px)` }, { transform: "translateY(0)" }], ARRIVAL.rise, RISE_EASE_CSS);
      }
      // 3. The name's lines rise behind their masks, one after the other.
      const lines = q("[data-hero-line]");
      lines.forEach((el, i) => run(el, [{ transform: "translateY(110%)" }, { transform: "translateY(0)" }], lineWindow(i, lines.length)));
      // 4. The headset's draw (plan Task 13) starts on this event.
      timers.push(setTimeout(() => drawn(false), timing(ARRIVAL.draw).delay));
      // 5. The HUD's text fades in as it decodes, and the XP bar fills to
      //    its --xp (components/hero/Hud.jsx, the one place it's set).
      const [h0] = ARRIVAL.hud;
      for (const el of q("[data-hud-decode], [data-hud-fade], [data-hud-hint]")) run(el, [{ opacity: 0 }, { opacity: 1 }], [h0, h0 + FADE_S], "linear");
      for (const el of q("[data-hud-fill]")) {
        const xp = getComputedStyle(el).getPropertyValue("--xp").trim() || "1";
        run(el, [{ transform: "scaleX(0)" }, { transform: `scaleX(${xp})` }], ARRIVAL.hud);
      }
      timers.push(setTimeout(decode, timing(ARRIVAL.hud).delay));
      Promise.all(anims.map((a) => a.finished)).then(() => done(false), () => {});
    };

    const off = onReveal(() => {
      if (!live) return;
      if (still()) return done(true);
      // Nothing to watch: a hidden tab, or a load that lands below the hero
      // or already into its scroll exit (a reload or Back mid-exit, past the
      // HUD's fade: components/hero/useHeroExit.js has the photo on its way
      // to About, and the name and the HUD would only rise to be sunk).
      // And if the CSS failsafe has already let the hero show (scripts so
      // late the curtain's 15 s failsafe ran), don't hide it again to replay.
      const r = hero.getBoundingClientRect();
      const offscreen = r.bottom <= 0 || r.top >= window.innerHeight || r.top < -0.05 * r.height;
      const held = hero.querySelector("[data-hero-line]")?.getAnimations().length > 0;
      if (document.hidden || offscreen || !held) return done(true);
      play();
    });

    return () => {
      off();
      stop();
      live = false;
      for (const a of anims) a.cancel();
    };
  }, [ref]);
}
