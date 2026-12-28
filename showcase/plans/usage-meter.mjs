// Usage Meter: a pointer reads along the bar; Rescan drains, sweeps and refills it; Caches is picked
// and cleared, its pixels set loose; the trash is emptied and the whole bar closes up.
import { serve } from "../site.mjs";

const BAR = ".usage-meter__bar";
const CACHES = ".usage-meter__legend li:nth-child(8) button";
const TRASH = ".usage-meter__legend li:nth-child(9) button";
const ACTION = ".usage-meter__action";

export default {
  name: "usage-meter",
  title: "Usage Meter",
  line: "Usage Meter",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 940, h: 600 },
  slab: false,
  // On the black stage the drained bar gives no light of its own: the scan shot needs a wider pool to read.
  variant: (scene, { dark }) => (dark ? { ...scene, beats: scene.beats.map((b, i) => (i === 1 ? { ...b, light: { along: 0.7, across: 0.46 } } : b)) } : scene),
  scene: {
    url: "/usage-meter.html",
    settle: 2600, // the bar fills from empty when it is first seen: let it finish
    actions: [
      // 1. the pointer reads along the bar: each segment lights as the rest dim
      { at: 0.3, do: "hover", to: BAR, offset: [-330, 0] },
      { at: 0.35, do: "move", to: BAR, offset: [100, 0], dur: 1.9 },
      { at: 2.4, do: "leave" },
      // 2. Rescan: the bar drains, a bright column sweeps it, the paths flicker past
      { at: 2.7, do: "move", to: ".usage-meter__rescan", dur: 0.3 },
      { at: 3.05, do: "click", to: ".usage-meter__rescan" },
      { at: 3.3, do: "leave" },
      // 3. (the reading comes back 2.6 s later and the segments fill one after another)
      // 4. Caches is picked
      { at: 8.3, do: "click", to: CACHES },
      // 5. …and cleared: its pixels drift up and go out, the rest close up
      { at: 10.3, do: "move", to: ACTION, dur: 0.3 },
      { at: 10.75, do: "click", to: ACTION },
      // 6. the trash, emptied
      { at: 13.6, do: "click", to: TRASH },
      { at: 13.9, do: "move", to: ACTION, dur: 0.3 },
      { at: 14.6, do: "click", to: ACTION },
      { at: 14.8, do: "leave" },
    ],
    beats: [
      { len: 2.6, on: BAR, offset: [-150, 0], scale: "macro", cam: { mag: 3.2 }, still: 0.7 },
      // Framed on the figure and the path under it, so both are in the band (the head's own centre is empty card).
      { len: 2.0, on: ".usage-meter__total", offset: [90, 16], scale: "macro", cam: { mag: 2.4, drift: [0.012, 0] }, still: 0.6 },
      { len: 3.2, on: BAR, offset: [-60, 0], scale: "medium", cam: { mag: 2.2 }, still: 0.5 },
      { len: 2.4, on: CACHES, scale: "macro", toward: ".usage-meter__foot", still: 0.7 },
      { len: 3.0, on: BAR, offset: [82, 0], scale: "macro", cam: { mag: 3.4 }, still: 0.28 },
      { len: 3.4, on: ".usage-meter", scale: "wide", cam: { max: 1.8, fillH: 0.72 }, still: 0.5 },
    ],
  },
};
