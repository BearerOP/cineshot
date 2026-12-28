// Soft Icons: one icon turns into its alternate, then a row of them, then all twelve at once.
// The grid, in order: sound 1, sidebar 2, expand 3, theme 4 / element 5, play 6, menu 7, lock 8 /
// eye 9, add 10, mic 11, heart 12. (A toggle's aria-label changes with its state, so they go by place.)
import { serve } from "../site.mjs";

const icon = (n) => `.si li:nth-child(${n}) .soft-toggle`;
const ALL = "text=Turn all";

export default {
  name: "soft-icons",
  title: "Soft Icons",
  line: "Soft Icons",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 960, h: 480 },
  // On the black stage the pool is tight: for the pan along the row it has to reach from one icon to the next.
  variant: (scene, { dark }) => (dark ? { ...scene, beats: scene.beats.map((b, i) => (i === 1 ? { ...b, light: { along: 0.62, across: 0.4 } } : b)) } : scene),
  scene: {
    url: "/soft-icons.html",
    settle: 700,
    // The demo's own Large size: 40 px icons.
    setup: [{ do: "click", to: '.si [aria-label="Size"] button:nth-child(3)' }, { do: "wait", ms: 500 }],
    actions: [
      // 1. Play becomes Pause: the triangle splits into two bars.
      { at: 0.3, do: "move", to: icon(6), dur: 0.4 },
      { at: 0.85, do: "click", to: icon(6) },
      // 2. Along the top row, one after another: muted, sidebar closed, collapse, the moon.
      { at: 3.0, do: "click", to: icon(1) },
      { at: 3.75, do: "click", to: icon(2) },
      { at: 4.5, do: "click", to: icon(3) },
      { at: 5.25, do: "click", to: icon(4) },
      // 3. The heart fills.
      { at: 7.1, do: "move", to: icon(12), dur: 0.25 },
      { at: 7.45, do: "click", to: icon(12) },
      { at: 8.6, do: "leave" },
      // 4. The payoff: everything back, then all twelve at once.
      { at: 9.7, do: "click", to: ALL },
      { at: 10.9, do: "click", to: ALL },
      { at: 11.4, do: "leave" },
      // 5. One of them, by hand, back to what it was: the closed eye opens.
      { at: 13.0, do: "move", to: icon(9), dur: 0.25 },
      { at: 13.35, do: "click", to: icon(9) },
    ],
    beats: [
      { len: 2.6, on: icon(6), scale: "xmacro", still: 0.42 },
      // A pan along the row with the presses: the camera and the focus both travel from the first to the last.
      { len: 4.2, on: icon(2), offset: [78, 0], scale: "macro", cam: { mag: 2.5, drift: [0.36, 0] }, focus: icon(1), rack: { to: icon(4), at: 0.9, dur: 2.2 }, still: [0.35, 0.9] },
      { len: 2.4, on: icon(12), scale: "xmacro", still: 0.45 },
      { len: 3.4, on: ".si", scale: "wide", still: [0.3, 0.7] },
      { len: 2.6, on: icon(9), scale: "xmacro", still: 0.5 },
    ],
  },
};
