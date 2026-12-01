"use client";
import { useEffect } from "react";
import { onReveal } from "@/lib/motion";
import { ARRIVAL, EASE_CSS, FADE_S, RISE_EASE_CSS, lineWindow, riseFrom, timing } from "@/lib/heroArrival";
import { EXIT, exitProgress } from "@/lib/heroExit";
import { NAV_OFFSET } from "@/lib/scrollTarget";
import { LABEL_MS, THEME_SWITCH, TICK_MS, scrambleText } from "@/lib/decode";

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
    // A theme switch settles the HUD's decode (lib/decode.js → THEME_SWITCH):
    // the labels go to their real text and a decode not yet started won't run.
    let settled = false;
    const settle = () => {
      settled = true;
      cancelAnimationFrame(raf);
      for (const [el, text] of labels) el.textContent = text;
    };
    window.addEventListener(THEME_SWITCH, settle);
    // Animations let go to the scroll exit (name lines, HUD text): their
    // remaining time still counts toward "done" at the normal moment.
    const handed = new Map();

    const drawn = (instant) => {
      if (hero.hasAttribute("data-hero-drawn")) return;
      hero.setAttribute("data-hero-drawn", "");
      window.dispatchEvent(new CustomEvent("ddc:hero-drawn", { detail: { instant } }));
    };

    const unwatch = () => window.removeEventListener("scroll", handoff);

    const stop = () => {
      unwatch();
      window.removeEventListener(THEME_SWITCH, settle);
      for (const t of timers) clearTimeout(t);
      timers = [];
      cancelAnimationFrame(raf);
      for (const [el, text] of labels) el.textContent = text;
    };

    // The first scroll while playing: the name's lines and the HUD's text go
    // to the scroll exit at once (components/hero/useHeroExit.js follows
    // data-handoff), instead of holding their arrival state until it ends and
    // snapping. Cancelled, not finished: a finished fill: both animation
    // would keep holding its end state over the exit's inline styles. The
    // photo's rise, the brackets, the bar and the draw's timing are untouched.
    function handoff() {
      unwatch();
      if (!live || hero.dataset.arrival !== "playing") return;
      hero.dataset.handoff = "";
      for (const a of anims) {
        if (!a.handable) continue;
        const t = a.effect.getComputedTiming();
        handed.set(a, Math.max(0, t.endTime - (a.currentTime ?? 0)));
        a.cancel();
      }
    }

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
      if (settled) return;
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
        if (!el) return;
        const a = el.animate(keyframes, { ...timing(span), easing, fill: "both" });
        a.handable = handable;
        anims.push(a);
      };
      let handable = false;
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
      handable = true;
      lines.forEach((el, i) => run(el, [{ transform: "translateY(110%)" }, { transform: "translateY(0)" }], lineWindow(i, lines.length)));
      // 4. The headset's draw (plan Task 13) starts on this event.
      timers.push(setTimeout(() => drawn(false), timing(ARRIVAL.draw).delay));
      // 5. The HUD's text fades in as it decodes, and the XP bar fills to
      //    its --xp (components/hero/Hud.jsx, the one place it's set).
      const [h0] = ARRIVAL.hud;
      handable = true;
      for (const el of q("[data-hud-decode], [data-hud-fade], [data-hud-hint]")) run(el, [{ opacity: 0 }, { opacity: 1 }], [h0, h0 + FADE_S], "linear");
      handable = false;
      for (const el of q("[data-hud-fill]")) {
        const xp = getComputedStyle(el).getPropertyValue("--xp").trim() || "1";
        run(el, [{ transform: "scaleX(0)" }, { transform: `scaleX(${xp})` }], ARRIVAL.hud);
      }
      timers.push(setTimeout(decode, timing(ARRIVAL.hud).delay));
      window.addEventListener("scroll", handoff, { passive: true, once: true });
      const waited = (a) =>
        a.finished.then(
          () => {},
          () => (handed.has(a) ? new Promise((r) => timers.push(setTimeout(r, handed.get(a)))) : new Promise(() => {})),
        );
      Promise.all(anims.map(waited)).then(() => done(false), () => {});
    };

    const off = onReveal(() => {
      if (!live) return;
      if (still()) return done(true);
      // Nothing to watch: a hidden tab, or a load that lands below the hero
      // or already into its scroll exit, past the HUD's fade (a reload or
      // Back mid-exit: components/hero/useHeroExit.js has the photo on its way
      // to About, and the name and the HUD would only rise to be sunk). The
      // fade's end is EXIT.hud[1] of p, which runs over the exit's own scroll
      // distance, so it's read once here, as the exit measures it.
      // And if the CSS failsafe has already let the hero show (scripts so
      // late the curtain's 15 s failsafe ran), don't hide it again to replay.
      const r = hero.getBoundingClientRect();
      const aboutTop = document.getElementById("about")?.getBoundingClientRect().top;
      const end = aboutTop === undefined ? window.scrollY + r.bottom : aboutTop + window.scrollY - NAV_OFFSET;
      const p = exitProgress(window.scrollY, r.top + window.scrollY, end);
      const offscreen = r.bottom <= 0 || r.top >= window.innerHeight || p >= EXIT.hud[1];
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
