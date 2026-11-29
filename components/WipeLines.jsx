"use client";
import { useInView } from "framer-motion";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { VIEWPORT, isRevealed, onReveal } from "@/lib/motion";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { TICK_MS } from "@/lib/decode";
import { WIPE, lineTiming, wipeState, wipeText } from "@/lib/wipe";
import { groupLines, tokenize, wordsText } from "./splitMeasure";
import { WordSpan } from "./SplitLines";

// Cursor wipe, the V5 heading reveal (docs/v5/design.md § 5.1). An electric
// block travels left to right along each line; the characters behind it show
// as noise, then resolve to the real letters (timing: lib/wipe.js).
//
// - The server HTML holds the real text in its natural flow. Under the js:
//   variant it starts invisible (visibility, so the layout never moves); no-JS
//   visitors, crawlers and reduced motion see it at once.
// - It plays once, when it's in view, the page has been revealed (the
//   first-load curtain, lib/motion.js → onReveal) and, given `startEvent`,
//   once window has dispatched that event (see `fired` below for an event
//   that came first). `delay` is in seconds.
// - At the start the text is measured into its real wrapped lines (as
//   SplitLines does, after the display font). Each line keeps an invisible
//   copy of its real text for the layout; an overlay on top holds the text
//   swapped each frame (straight to the DOM, never React state), clipped at
//   the block (and, once it has left, at the line's real right edge) so wider
//   noise glyphs never run ahead of it or overflow the line. The block's x is
//   read from the real characters' positions, so it rides the final glyphs.
// - When done it renders the natural flow again, the same markup as the
//   server's, so a later resize wraps like any heading.
// - The root's data-wipe is idle, running or done.
// - Screen readers always get the real text: an sr-only copy comes first and
//   the whole visual layer (hidden, noise or done) is aria-hidden. The same
//   pattern as SplitLines; aria-label would name nothing on a p, div or span.
// - Children other than text and <span>s render as they are, without the
//   wipe (a console warning in development says so).

// startEvent bookkeeping. One window listener per event name, added the
// first time any WipeLines asks for it, records that the event has fired, so
// an instance mounted after it (a remount, a later heading) still plays. An
// event dispatched before anything listened can't be seen: as a failsafe, a
// heading that's in view and revealed plays anyway after
// START_FAILSAFE_MS without its event, rather than staying invisible.
const fired = new Set();
const watched = new Set();
function watchEvent(name) {
  if (watched.has(name)) return;
  watched.add(name);
  window.addEventListener(name, () => fired.add(name));
}
export const START_FAILSAFE_MS = 6000;

const joinWords = (words, render) => words.map(render).reduce((acc, el, i) => (i ? [...acc, " ", el] : [el]), []);

// The x of each character boundary in a line's layout copy, relative to `box`:
// xs[i] is character i's left edge, xs[len] the last one's right edge.
function charEdges(layout, box) {
  const left = box.getBoundingClientRect().left;
  const range = document.createRange();
  const xs = [];
  const walk = document.createTreeWalker(layout, NodeFilter.SHOW_TEXT);
  let right = 0;
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    for (let i = 0; i < node.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      xs.push(r.left - left);
      right = r.right - left;
    }
  }
  xs.push(right);
  return xs;
}

// Writes a line's wiped text across its overlay segments (word parts and the
// spaces between words, in order).
function writeSegments(segs, text) {
  let at = 0;
  for (const seg of segs) {
    const next = at + seg.len;
    const part = text.slice(at, next);
    if (seg.el.textContent !== part) seg.el.textContent = part;
    at = next;
  }
}

export default function WipeLines({ children, as: Tag = "h2", className = "", delay = 0, startEvent }) {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const words = useMemo(() => tokenize(children), [children]);
  const label = useMemo(() => (words ? wordsText(words) : undefined), [words]);

  const [phase, setPhase] = useState("idle");
  // The measured lines (word indices) and the words they index, kept
  // together: inline children are a new object on every parent render, and
  // that mustn't restart the run.
  const [run, setRun] = useState(null);
  const inView = useInView(ref, { once: true, margin: VIEWPORT.margin });
  const [revealed, setRevealed] = useState(isRevealed);
  useEffect(() => onReveal(() => setRevealed(true)), []);
  const [started, setStarted] = useState(!startEvent);
  useEffect(() => {
    if (!startEvent) return;
    watchEvent(startEvent);
    if (fired.has(startEvent)) return setStarted(true);
    const go = () => setStarted(true);
    window.addEventListener(startEvent, go, { once: true });
    return () => window.removeEventListener(startEvent, go);
  }, [startEvent]);
  useEffect(() => {
    if (started || !inView || !revealed) return;
    const t = setTimeout(() => setStarted(true), START_FAILSAFE_MS);
    return () => clearTimeout(t);
  }, [started, inView, revealed]);

  useEffect(() => {
    if (!words && process.env.NODE_ENV !== "production") {
      console.warn("WipeLines: children must be text and <span>s; rendering them without the wipe.");
    }
  }, [words]);

  // Reduced motion, or children it can't split: the text simply shows.
  const state = reduce || !words ? "done" : phase;
  const go = state === "idle" && inView && revealed && started;

  // Split into the real lines once the display font is in.
  useEffect(() => {
    if (!go) return;
    let cancelled = false;
    let raf;
    (async () => {
      try {
        await document.fonts.ready;
      } catch {}
      if (cancelled) return;
      raf = requestAnimationFrame(() => {
        if (cancelled || !ref.current) return;
        const groups = groupLines(ref.current.querySelectorAll("[data-word]"));
        if (!groups.length) return setPhase("done");
        setRun({ lines: groups, words });
        setPhase("running");
      });
    })();
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
    };
    // words is read once, when the run is measured.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);

  // The wipe itself.
  useEffect(() => {
    if (state !== "running" || !run) return;
    const { lines, words } = run;
    const data = [...ref.current.querySelectorAll("[data-wipe-line]")].map((box, i) => {
      const segLens = [];
      lines[i].forEach((wi, k) => {
        if (k) segLens.push(1);
        for (const p of words[wi]) segLens.push(p.text.length);
      });
      const segs = [...box.querySelectorAll("[data-seg]")].map((el, j) => ({ el, len: segLens[j] }));
      const text = lines[i].map((wi) => words[wi].map((p) => p.text).join("")).join(" ");
      const baseline = box.querySelector("[data-baseline]").getBoundingClientRect().bottom - box.getBoundingClientRect().top;
      const block = box.querySelector("[data-wipe-block]");
      block.style.top = `${baseline}px`;
      return {
        text,
        segs,
        xs: charEdges(box.querySelector("[data-layout]"), box),
        overlay: box.querySelector("[data-overlay]"),
        block,
        last: null,
      };
    });
    const timing = lineTiming(data.map((d) => d.text.length));
    // Done when the last character of the slowest line has resolved.
    const total = Math.max(...timing.map((t) => t.endMs)) + WIPE.resolveMs;
    const t0 = performance.now() + delay * 1000;
    let raf;

    const frame = (now) => {
      const t = now - t0;
      if (t >= total) return setPhase("done");
      data.forEach((d, i) => {
        const len = d.text.length;
        const elapsed = t - timing[i].startMs;
        const st = wipeState(len, elapsed);
        // The block shows while it crosses the line.
        const crossing = elapsed >= 0 && st.block < len;
        const c = Math.min(Math.floor(st.block), len - 1);
        const x = d.xs[c] + (st.block - c) * (d.xs[c + 1] - d.xs[c]);
        d.block.style.visibility = crossing ? "visible" : "hidden";
        d.block.style.transform = `translate(${x}px, -100%)`;
        // Clipped from the line's start on: at the block while it crosses,
        // then at the real right edge (x = xs[len]) while the noise resolves.
        d.overlay.style.clipPath = elapsed >= 0 ? `inset(-1em calc(100% - ${x}px) -1em -1em)` : "";
        // New noise when a character is passed or resolves, else every tick.
        const last = d.last;
        if (!last || last.revealed !== st.revealed || last.resolved !== st.resolved || now - last.at >= TICK_MS) {
          writeSegments(d.segs, wipeText(d.text, st));
          d.last = { revealed: st.revealed, resolved: st.resolved, at: now };
        }
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // delay is read once, at the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, run]);

  if (!words) {
    return (
      <Tag ref={ref} data-wipe="done" className={className}>
        {children}
      </Tag>
    );
  }

  return (
    <Tag ref={ref} data-wipe={state} className={className}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className={state === "idle" ? "block js:motion-safe:invisible" : "block"}>
        {state === "running" && run ? (
          run.lines.map((line, li) => (
            <span key={li} className="block">
              <span data-wipe-line="" className="relative inline-block whitespace-nowrap">
                <span data-layout="" className="invisible">
                  <span data-baseline="" className="inline-block" />
                  {joinWords(line, (wi) => (
                    <WordSpan key={wi} word={run.words[wi]} />
                  ))}
                </span>
                <span data-overlay="" className="absolute left-0 top-0 whitespace-nowrap">
                  {line.map((wi, k) => (
                    <Fragment key={wi}>
                      {k ? <span data-seg="" /> : null}
                      <span className="inline-block whitespace-nowrap">
                        {run.words[wi].map((p, j) => (
                          <span key={j} data-seg="" className={p.className || undefined} />
                        ))}
                      </span>
                    </Fragment>
                  ))}
                </span>
                <span
                  data-wipe-block=""
                  className="absolute left-0 w-[0.6em] h-[0.7em] supports-[height:1cap]:h-[1cap] bg-electric"
                  style={{ visibility: "hidden" }}
                />
              </span>
            </span>
          ))
        ) : (
          <span>
            {joinWords(words, (w, i) => (
              <WordSpan key={i} word={w} />
            ))}
          </span>
        )}
      </span>
    </Tag>
  );
}
