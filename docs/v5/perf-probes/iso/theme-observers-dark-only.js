// Isolation (desk-frames.mjs INIT=): the theme observers on <html> (the arc,
// the headset, the cursor mist, the Lens develop, the glitch field) run only
// when the theme really changed (html.dark flipped), not for every class
// change on <html>: the CRT flick's crt-switch class comes and goes around
// each switch, and each observer's getComputedStyle then forces a full
// restyle. The tokens they read are the same either way.
(() => {
  const Native = window.MutationObserver;
  window.MutationObserver = class extends Native {
    constructor(cb) {
      let last = null;
      super((records, obs) => {
        const html = document.documentElement;
        const onlyHtml = records.every((r) => r.type === "attributes" && r.target === html && (r.attributeName === "class" || r.attributeName === "data-theme"));
        if (onlyHtml) {
          const dark = html.classList.contains("dark") + "|" + html.dataset.theme;
          if (dark === last) return;
          last = dark;
        }
        return cb(records, obs);
      });
      this.__init = () => { last = document.documentElement.classList.contains("dark") + "|" + document.documentElement.dataset.theme; };
    }
    observe(target, opts) {
      if (target === document.documentElement) this.__init();
      return super.observe(target, opts);
    }
  };
})();
