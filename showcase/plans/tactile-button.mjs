// Tactile Button: press, the bars turn, the check draws. A family of them floats on the ground.
import { serve } from "../site.mjs";

export default {
  name: "tactile-button",
  title: "Tactile Button",
  line: "Tactile Button",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 900, h: 560 },
  slab: false,
  scene: {
    url: "/tactile-button.html",
    settle: 600,
    actions: [
      // Save changes: the pointer arrives (the fill lifts), a held press (the surface gives), then it loads.
      { at: 0.4, do: "move", to: ".tb-save", dur: 0.4 },
      { at: 1.0, do: "hold", to: ".tb-save", dur: 0.4 },      // loading from 1.4, Saved at 3.8
      // Deploy, on its own.
      { at: 6.1, do: "move", to: ".tb-deploy", dur: 0.2 },
      { at: 6.4, do: "hold", to: ".tb-deploy", dur: 0.3 },    // loading from 6.7, Live at 8.4
      // The rest, one after another, in the wide.
      { at: 9.8, do: "hold", to: ".tb-invite", dur: 0.15 },   // Sent at 11.25
      { at: 10.15, do: "hold", to: ".tb-copy", dur: 0.15 },   // Copied at 11.4
      { at: 10.5, do: "hold", to: ".tb-next", dur: 0.15 },    // its check at 13.65, in the last close-up
      { at: 10.8, do: "leave" },
    ],
    beats: [
      { len: 2.6, on: ".tb-save", scale: "macro", still: 0.75 },
      { len: 3.2, on: ".tb-save", scale: "xmacro", still: 0.55 },
      { len: 3.6, on: ".tb-deploy", scale: "macro", cam: { max: 5.6 }, toward: ".tb-save", still: 0.85 },
      { len: 3.6, on: ".tb", scale: "wide", cam: { mag: 2.6 }, still: 0.9 },
      { len: 2.6, on: ".tb-next", scale: "xmacro", still: 0.8 },
    ],
  },
};
