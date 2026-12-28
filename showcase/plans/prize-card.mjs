// Prize Card: hold to open. Floats on the ground with no slab under it.
import { serve } from "../site.mjs";

export default {
  name: "prize-card",
  title: "Prize Card",
  line: "Prize Card",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 900, h: 640 },
  slab: false,
  scene: {
    url: "/prize-card.html?variant=vault",
    settle: 900,
    actions: [
      { at: 1.2, do: "move", to: ".pz button", dur: 0.5 },
      { at: 2.0, do: "hold", to: ".pz button", dur: 2.6 },
    ],
    beats: [
      { len: 2.0, on: ".pz", scale: "medium" },
      { len: 2.8, on: ".pz button", scale: "xmacro" },
      { len: 3.6, on: ".pz", scale: "macro" },
      // A small card with no slab: the wide may come closer than a page would.
      { len: 2.6, on: ".pz", scale: "wide", cam: { max: 2.3, fillH: 0.7 } },
    ],
  },
};
