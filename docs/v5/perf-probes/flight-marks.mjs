// Performance marks for the theme switch and the zoom since 2026-12-03, when
// neither uses a view transition any more (5eca4e7: the CRT overlay,
// components/crtSwitch.js; 84affbd: the zoom flight,
// components/transition/zoomFlight.js). The probes used to wrap
// document.startViewTransition; these hooks put the same mark names on the
// new mechanisms, so trace-sum.mjs, thread-break.mjs and the probes' output
// read as before. Each is a script string for addInitScript or
// page.evaluate (the prototype wrappers resolve at call time, so either works).
//
// crtHook (the theme switch, crtSwitch.js play()):
//   vt-call        the switch-off starts (the top bar's animate(), data-crt="off"; in the click)
//   vt-ready       that animation's `ready` (its start time is set: the first animated frame)
//   vt-update      the theme flips under the static (html.classList.toggle("dark"), before)
//   vt-update-end  right after the toggle returns
//   crt-on         the switch-on starts (the top bar's animate(), data-crt="on")
//   vt-end         the switch-on's animation has finished (the overlay hides in that microtask)
//
// zoomHook (the zoom flight; install before load, via addInitScript):
//   vt-call        launch(): the .zoom-flight overlay is appended to <body>
//   vt-update      the URL changes: history.pushState (a card's click) or popstate (Back/Forward)
//   vt-update-end  arrive(): the shot it lands on gets data-zoom-hidden (the next page's commit)
//   fly-start      fly(): the overlay's animate() (its landing rectangle read)
//   vt-ready       that animation's `ready` (the flight is moving)
//   fly-end        the flight's animation has finished
//   vt-end         the overlay is removed (landed, or called off): the real shot shows
export const crtHook = `(() => {
  if (window.__crtMarks) return; window.__crtMarks = true;
  const M = (n) => performance.mark(n);
  const oa = Element.prototype.animate;
  Element.prototype.animate = function (kf, o) {
    const a = oa.call(this, kf, o);
    try {
      if (this.classList && this.classList.contains("crt-bar-top")) {
        const st = this.parentNode && this.parentNode.dataset ? this.parentNode.dataset.crt : null;
        if (st === "off") { M("vt-call"); a.ready.then(() => M("vt-ready"), () => {}); }
        else if (st === "on") { M("crt-on"); a.finished.then(() => M("vt-end"), () => {}); }
      }
    } catch {}
    return a;
  };
  const ot = DOMTokenList.prototype.toggle;
  DOMTokenList.prototype.toggle = function (t, f) {
    const hit = t === "dark" && this === document.documentElement.classList;
    if (hit) M("vt-update");
    const r = arguments.length > 1 ? ot.call(this, t, f) : ot.call(this, t);
    if (hit) M("vt-update-end");
    return r;
  };
})();`;

export const zoomHook = `(() => {
  if (window.__zoomMarks) return; window.__zoomMarks = true;
  const M = (n) => performance.mark(n);
  const isFlight = (n) => !!n && n.nodeType === 1 && n.classList.contains("zoom-flight");
  const ap = Element.prototype.append;
  Element.prototype.append = function (...ns) { if (ns.some(isFlight)) M("vt-call"); return ap.apply(this, ns); };
  const rm = Element.prototype.remove;
  Element.prototype.remove = function () { const hit = isFlight(this) && this.isConnected; const r = rm.call(this); if (hit) M("vt-end"); return r; };
  const sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { const r = sa.call(this, n, v); if (n === "data-zoom-hidden") M("vt-update-end"); return r; };
  const oa = Element.prototype.animate;
  Element.prototype.animate = function (kf, o) {
    const a = oa.call(this, kf, o);
    if (isFlight(this)) { M("fly-start"); a.ready.then(() => M("vt-ready"), () => {}); a.finished.then(() => M("fly-end"), () => {}); }
    return a;
  };
  const ps = history.pushState;
  history.pushState = function (...args) { M("vt-update"); return ps.apply(this, args); };
  addEventListener("popstate", () => M("vt-update"), { capture: true });
})();`;

// The marks each hook sets, for clearing before an action.
export const CRT_MARKS = ["vt-call", "vt-ready", "vt-update", "vt-update-end", "crt-on", "vt-end"];
export const ZOOM_MARKS = ["vt-call", "vt-update", "vt-update-end", "fly-start", "vt-ready", "fly-end", "vt-end"];
