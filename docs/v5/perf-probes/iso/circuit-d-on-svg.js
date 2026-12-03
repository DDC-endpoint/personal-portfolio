// Isolation (desk-frames.mjs INIT=): the circuit's sprung --d is written on
// the lit trace's <svg> (its only reader) instead of on the whole list
// ([data-timeline-list] on Home, [data-steps] on /services), so a scroll frame
// restyles one element, not the list's every descendant. Same value, same clip.
(() => {
  const orig = CSSStyleDeclaration.prototype.setProperty;
  CSSStyleDeclaration.prototype.setProperty = function (name, value, prio) {
    if (name === "--d") {
      const list = document.querySelector("[data-timeline-list]");
      if (list && list.style === this) {
        const lit = list.querySelector("[data-trace-lit]");
        if (lit) return orig.call(lit.style, name, value, prio);
      }
      const band = document.querySelector("[data-steps]");
      if (band && band.style === this) {
        const line = band.querySelector("[data-step-line]");
        if (line) return orig.call(line.style, name, value, prio);
      }
    }
    return orig.call(this, name, value, prio);
  };
})();
