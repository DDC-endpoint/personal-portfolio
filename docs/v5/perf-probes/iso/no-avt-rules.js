(() => {
  const strip = () => {
    let n = 0;
    const walk = (rules, owner) => {
      for (let i = rules.length - 1; i >= 0; i--) {
        const r = rules[i];
        if (r.selectorText && r.selectorText.includes("active-view-transition")) { owner.deleteRule(i); n++; }
        else if (r.cssRules) walk(r.cssRules, r);
      }
    };
    for (const s of document.styleSheets) { try { walk(s.cssRules, s); } catch {} }
    return n;
  };
  const run = () => { window.__avtStripped = (window.__avtStripped || 0) + strip(); };
  addEventListener("load", run);
  document.addEventListener("DOMContentLoaded", run);
})();
