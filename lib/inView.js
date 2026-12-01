// "Is this block in view yet?" for the scroll-in entrances (Enter, and any
// block whose hidden start state is a clip-path).
//
// Why not an IntersectionObserver alone: Chrome applies a target's own
// clip-path to its intersection rect. A mask entrance starts at
// inset(0 0 100% 0), which collapses the rect to a zero-height strip at the
// block's top edge, so the observer only ever reports it while that top edge
// is inside the root. After an instant jump, a reload or a scroll restoration
// that leaves the block's top above the viewport (its body still showing), no
// intersection change ever fires and the block stays hidden until the 15 s
// failsafe. So the observer stays (it covers layout shifts and keeps the
// reveal point for normal scrolling exactly where it was), and a geometry
// check, which ignores clip-path, runs on mount, scroll and resize to catch
// the rest. `margin` is the share of the viewport's bottom that does not count.

const watched = new Set();
let listening = false;

const inView = (el, margin) => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight * (1 - margin) && r.right > 0 && r.left < innerWidth && r.height + r.width > 0;
};

function sweep() {
  for (const w of [...watched]) if (inView(w.el, w.margin)) w.fire();
}

// Scroll and resize events arrive many times a frame; sweep once per frame.
let frame = 0;
function sweepInFrame() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    sweep();
  });
}

function listen(on) {
  if (on === listening) return;
  listening = on;
  const f = on ? "addEventListener" : "removeEventListener";
  window[f]("scroll", sweepInFrame, { passive: true });
  window[f]("resize", sweepInFrame);
  if (!on && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

// Calls `fn` once when `el` is in view. Returns a function that stops watching.
export function whenInView(el, margin, fn) {
  let done = false;
  const w = { el, margin, fire };
  // One callback can carry several entries for the block (a busy main thread
  // batches them: [out, in] after a jump into view). The latest is now.
  const io = new IntersectionObserver((entries) => entries.at(-1)?.isIntersecting && fire(), { rootMargin: `0px 0px -${margin * 100}% 0px` });
  function stop() {
    io.disconnect();
    watched.delete(w);
    if (!watched.size) listen(false);
  }
  function fire() {
    if (done) return;
    done = true;
    stop();
    fn();
  }
  io.observe(el);
  watched.add(w);
  listen(true);
  if (inView(el, margin)) fire();
  return stop;
}
