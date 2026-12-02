// The hero helmet easter egg's state for the visit (docs/v5/helmet.md):
// module memory only, so it survives client navigations (Home and back) and
// a new page load starts with the headphones. No storage.
//   on    the visitor's choice (the HUD toggle's aria-pressed);
//   live  the live 3D headset exists (components/hero/HeadsetScene.jsx sets
//         it while its build is in the scene): the toggle shows only then,
//         so the lite tier, reduced motion, no WebGL and no JS never get it;
//   warm  the toggle was hovered or focused: the scene may build the helmet
//         on idle, ahead of the first press.
// loadHelmet() is the helmet's one way in: its model, materials and motion
// (components/hero/helmet.js) are their own chunk, fetched on the first
// press (or the first hover or focus), never with the page.
let state = { on: false, live: false, warm: false };
const SERVER = { on: false, live: false, warm: false };
const subs = new Set();

export const helmetState = {
  get: () => state,
  server: () => SERVER,
  subscribe(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
  set(patch) {
    const next = { ...state, ...patch };
    if (next.on === state.on && next.live === state.live && next.warm === state.warm) return;
    state = next;
    for (const fn of subs) fn();
  },
};

let loading = null;
export function loadHelmet() {
  loading ??= import("./helmet").catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
