// Isolation (desk-frames.mjs INIT=): ThemeToggle adds html.crt-switch before
// startViewTransition, which restyles the whole document (its rule is
// `html.crt-switch * { transition: none }`) just to capture the old page.
// Here the class goes on inside the transition's update callback, with the
// theme, so the document restyles once for both. The ::view-transition
// pseudos keyed on it are built after the callback, so the flick is the same.
(() => {
  const add = DOMTokenList.prototype.add;
  let pending = false, inside = false;
  DOMTokenList.prototype.add = function (...t) {
    if (!inside && t.length === 1 && t[0] === "crt-switch" && this === document.documentElement.classList && document.startViewTransition) { pending = true; return; }
    return add.apply(this, t);
  };
  const svt = Document.prototype.startViewTransition;
  if (!svt) return;
  Document.prototype.startViewTransition = function (cb) {
    return svt.call(this, () => {
      if (pending) { pending = false; inside = true; document.documentElement.classList.add("crt-switch"); inside = false; }
      return typeof cb === "function" ? cb() : cb?.update?.();
    });
  };
})();
