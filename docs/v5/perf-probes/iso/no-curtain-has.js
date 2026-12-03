// Isolation (desk-frames.mjs INIT=): delete db19f8a's two
// `html.js:has(.curtain:is(...))` rules (mask-wipe start clip lifted under the
// intro curtain) from the stylesheets once they load, so a scroll runs with no
// :has() on the root. Measures what the :has() costs after the curtain is gone.
(() => {
  const strip = () => {
    let n = 0;
    const walk = (rules, owner) => {
      for (let i = rules.length - 1; i >= 0; i--) {
        const r = rules[i];
        if (r.selectorText && r.selectorText.includes(":has(.curtain")) { owner.deleteRule(i); n++; }
        else if (r.cssRules) walk(r.cssRules, r);
      }
    };
    for (const s of document.styleSheets) { try { walk(s.cssRules, s); } catch {} }
    return n;
  };
  const run = () => { window.__hasStripped = (window.__hasStripped || 0) + strip(); };
  addEventListener("load", run);
  document.addEventListener("DOMContentLoaded", run);
})();
