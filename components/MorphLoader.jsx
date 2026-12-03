"use client";
import { Fragment, useEffect, useRef } from "react";
import { N, TARGETS, LOAD, blobPath, stepCount, blobLabel, loadKind } from "@/lib/loader";
import { shouldPlayIntro } from "@/lib/motion";
import { TICK_MS, scrambleText } from "@/lib/decode";
import { HUD, STATUS } from "@/lib/site";

// The morph loader (docs/v3/plan-phase-6.md → "The morph loader"; text and
// solid blob: docs/v5/design.md § 5.6), on the curtain's middle panel, so it
// leaves with it. It's in the server HTML, so the first paint is the loader on
// the covering panels, never a blank page; CSS gates (globals.css →
// .morph-loader) hide it with the curtain for reduced motion, forced colours
// and no JS, with a 15 s failsafe.
//
// A full load: a solid electric blob morphs at the centre (a ghost outline
// trailing it) with the count, 001 to 100, in white inside it (JetBrains
// Mono, tabular figures, three fixed-width digit cells so nothing shifts).
// "DAMIAN DE CRUZ" and then the hero's status ("P1 · ONLINE — BUILDING
// WEBSITES", from lib/site.js) decode under it: the text is mono, and mono
// text decodes (lib/decode.js), it doesn't wipe. The count follows real
// readiness (lib/loader.js): fonts, and on Home the hero's photo loaded. At
// 100 the blob settles into a circle and one ring pulses out; then `onDone`
// lifts the curtain. The count already rises from the first paint
// (lib/loader.js → firstPaintCount, which writes into the same digit cells);
// the loader takes it over here.
// A short load (later loads in the session): the same blob settles in about
// 0.8 s while the text decodes faster; no count in the blob.
//
// The decode: the loader drives scrambleText (lib/decode.js) from its own
// animation loop, because Scramble.jsx's DecodeLabel waits for the page to
// scroll into view and the curtain's reveal is this loader's own end. Each
// part keeps its real text in the layout (hidden while the decode runs, or
// before it starts, under the js: gate in globals.css) and an overlay carries
// the scrambled text on top. The text is monospace, so noise never changes a
// part's width.
//
// Before the decode starts the real text is hidden (js: only; no-JS visitors
// never see the curtain anyway). If CSS has already revealed it (the scripts
// came very late, globals.css → ml-late), the decode is skipped, so the text
// is never shown and then decoded again.
//
// It sits in a box as wide as the middle panel and sizes itself from it
// (globals.css → .morph-loader), so it never crosses a seam: on a narrow
// panel the name and the status stack, two or three lines each.
//
// Hidden from screen readers: the hero carries the name.

// Each part is its own span, so a narrow panel can stack them; joined with
// spaces, they read as one line.
const NAME = ["DAMIAN", "DE CRUZ"];
const STATUS_PARTS = [`${HUD.player} · ${STATUS.label}`.toUpperCase(), "—", ...STATUS.activity.toUpperCase().split(" ")];
const SETTLE_S = { full: 0.42, short: 0.3 };
const SHORT = { min: 0.5, max: 0.8 };
// How long each line takes to decode, and how long after the first one's start
// the second begins (ms). The reload's decode is faster and runs both lines
// together.
const DECODE = {
  full: { ms: 500, staggerMs: 320 },
  short: { ms: 320, staggerMs: 0 },
};
// How long the decode waits for the fonts before starting anyway (seconds).
const FONT_WAIT = 1.2;

const FIRST_BLOB = blobPath(TARGETS[0], null);

// One part: the real text and the overlay the decode writes into.
const Parts = ({ parts, sep }) =>
  parts.map((s, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className={i === sep ? "ml-part ml-sep" : "ml-part"}>
        <span className="ml-real">{s}</span>
        <span className="ml-ov" aria-hidden="true" />
      </span>
    </Fragment>
  ));

// The decode's lines: for each text line, its parts with each one's offset in
// the joined text.
function decodeLines(root) {
  return [...root.querySelectorAll("[data-decode-text]")].map((el) => {
    let off = 0;
    const parts = [...el.querySelectorAll(".ml-part")].map((part) => {
      const real = part.querySelector(".ml-real");
      const p = { part, real, ov: part.querySelector(".ml-ov"), len: real.textContent.length, off };
      off += p.len + 1;
      return p;
    });
    return { parts, text: parts.map((p) => p.real.textContent).join(" "), at: -Infinity };
  });
}

// One decision per document: an effect that runs twice (React's dev double
// mount) must not read the flag it has just set.
let documentKind;

// The page is ready: fonts, and (on Home) the hero's photo loaded or given
// up (a failed image is complete too), so the arrival never uncovers an
// empty stage.
const pageReady = (fonts) => {
  const photo = document.querySelector("[data-hero-photo]");
  return fonts.done && (!photo || photo.complete);
};

export default function MorphLoader({ onDone }) {
  const rootRef = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const root = rootRef.current;
    // Reduced motion and forced colours never see it (the curtain is hidden):
    // don't run it, or spend the session's full load.
    if (!root || !shouldPlayIntro() || window.matchMedia("(forced-colors: active)").matches) return;
    const kind = (documentKind ??= loadKind(window.sessionStorage));
    root.dataset.kind = kind;
    const full = kind === "full";
    const q = (sel) => root.querySelector(sel);
    const body = q("[data-blob]"), ghost = q("[data-ghost]"), ring = q("[data-ring]");
    const digits = [...root.querySelectorAll("[data-digit]")];
    const lines = decodeLines(root);
    const opts = DECODE[kind];
    const fonts = { done: false };
    document.fonts.ready.then(() => (fonts.done = true));

    const t0 = performance.now();
    let last = t0, raf = 0, shown = -1;
    let radii = TARGETS[0].slice(), trail = radii.slice(), target = 1, swapAt = 0.8, t = 0;
    let p = 0, speed = 70, phase = "load", phaseAt = 0;
    // The decode: not started (decodeAt null), running, or finished.
    let decodeAt = null, decodeDone = false, decodeTotal = 0;
    // The count the server HTML's script has reached, and whether the
    // scripts came late (lib/loader.js → LOAD.late).
    const early = window.__ddcCount;
    if (early) {
      early.taken = true;
      if (full) p = early.p;
    }
    const late = t0 > LOAD.late * 1000;

    const finishDecode = () => {
      decodeDone = true;
      for (const l of lines) for (const x of l.parts) x.ov.textContent = "";
      root.dataset.run = "done";
    };
    const startDecode = (now) => {
      // Already revealed by the CSS failsafe: don't decode it a second time.
      if (getComputedStyle(lines[0].parts[0].real).visibility === "visible") return finishDecode();
      decodeAt = now;
      decodeTotal = (lines.length - 1) * opts.staggerMs + opts.ms;
      root.dataset.run = "running";
    };
    const decodeFrame = (now) => {
      const tw = now - decodeAt;
      if (tw >= decodeTotal) return finishDecode();
      lines.forEach((l, i) => {
        const elapsed = tw - i * opts.staggerMs;
        // A later line is blank until its start; then it re-rolls every tick.
        if (elapsed < 0 || now - l.at < TICK_MS) return;
        l.at = now;
        const text = scrambleText(l.text, elapsed / opts.ms);
        for (const x of l.parts) x.ov.textContent = text.slice(x.off, x.off + x.len);
      });
    };

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const el = (now - t0) / 1000;
      if (phase === "load") {
        const ready = pageReady(fonts);
        const k = 1 - Math.exp(-dt * 4.5), kg = 1 - Math.exp(-dt * 2.2);
        for (let i = 0; i < N; i++) {
          radii[i] += (TARGETS[target][i] - radii[i]) * k;
          trail[i] += (radii[i] - trail[i]) * kg;
        }
        if (t >= swapAt) {
          target = (target + 1 + ((Math.random() * 3) | 0)) % TARGETS.length;
          swapAt = t + 0.55 + Math.random() * 0.4;
          speed = 45 + Math.random() * 60;
        }
        if (full) {
          p = stepCount({ p, el, ready, speed, dt, late });
        } else {
          const finished = (ready && el >= SHORT.min) || el >= SHORT.max;
          p = finished ? 100 : Math.min(LOAD.hold, (el / SHORT.min) * 100);
        }
        if (p >= 100) {
          phase = "settle";
          phaseAt = el;
          root.dataset.phase = "settle";
        }
      } else if (phase === "settle") {
        const k = 1 - Math.exp(-dt * (full ? 10 : 14));
        for (let i = 0; i < N; i++) {
          radii[i] += (1 - radii[i]) * k;
          trail[i] += (1 - trail[i]) * k * 0.8;
        }
        if (el - phaseAt > SETTLE_S[kind]) {
          phase = "done";
          root.dataset.phase = "done";
          if (!decodeDone) finishDecode();
          done.current?.();
        }
      }

      const settled = phase !== "load";
      body.setAttribute("d", blobPath(radii, settled ? null : t));
      ghost.setAttribute("d", blobPath(trail, settled ? null : t - 0.25));
      if (full && Math.round(p) !== shown) {
        shown = Math.round(p);
        const label = blobLabel(p);
        digits.forEach((d, i) => d.textContent !== label[i] && (d.textContent = label[i]));
      }
      if (settled) {
        const rk = Math.min(1, (el - phaseAt) / SETTLE_S[kind]);
        ring.setAttribute("r", (34 + rk * 16).toFixed(2));
        ring.style.opacity = ((1 - rk) * 0.9).toFixed(2);
      }
      // The decode starts once the fonts are in (or after FONT_WAIT), so the
      // monospace never swaps mid-run.
      if (decodeAt === null && !decodeDone && (fonts.done || el >= FONT_WAIT)) startDecode(now);
      if (decodeAt !== null && !decodeDone) decodeFrame(now);
      if (phase !== "done") raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={rootRef} data-nosnippet="" className="morph-loader absolute inset-y-0 grid place-content-center justify-items-center gap-[22px]"
      // The CSS failsafe that shows the text if the scripts never start the
      // decode: LOAD.max plus half a second (globals.css → ml-late).
      style={{ "--ml-late": `${LOAD.max + 0.5}s` }}>
      <div data-orb className="relative aspect-square">
        <svg viewBox="0 0 100 100" className="absolute -inset-[10%] h-[120%] w-[120%] overflow-visible">
          <path data-ghost d={FIRST_BLOB} className="fill-none stroke-electric opacity-[0.32] [stroke-width:0.8]" />
          <path data-blob d={FIRST_BLOB} className="fill-electric stroke-electric [stroke-width:1.3]" />
          <circle data-ring cx="50" cy="50" r="34" className="fill-none stroke-electric opacity-0 [stroke-width:0.9]" />
        </svg>
        {/* The count, white on the blob: three fixed-width digit cells, so
            the number never shifts. Written by script from the first paint
            (lib/loader.js → firstPaintCount), so React leaves the digits
            alone. */}
        <div data-count className="absolute inset-0 flex items-center justify-center font-mono font-medium leading-none tabular-nums text-white">
          {blobLabel(0).split("").map((d, i) => (
            <span key={i} data-digit suppressHydrationWarning className="inline-block w-[1ch] text-center">
              {d}
            </span>
          ))}
        </div>
      </div>
      {/* The left padding matches the tracking, which also trails the last
          letter, so the letters themselves are centred. */}
      <div data-name data-decode-text className="ml-line whitespace-nowrap pl-[0.32em] text-center font-mono font-normal tracking-[0.32em] text-ink">
        <Parts parts={NAME} />
      </div>
      <div data-status data-decode-text className="ml-line -mt-3 whitespace-nowrap pl-[0.22em] text-center font-mono text-[11px] tracking-[0.22em] text-ink-faint">
        <Parts parts={STATUS_PARTS} sep={1} />
      </div>
    </div>
  );
}
