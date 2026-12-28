// Mailbox: a full envelope, one button, an empty envelope.
import { serve } from "../site.mjs";

export default {
  name: "mailbox",
  title: "Mailbox",
  line: "Mailbox",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1280, h: 720 },
  scene: {
    url: "/mailbox.html",
    settle: 900,
    // What happens, in seconds from the start of the scene. No pointer is drawn.
    actions: [
      { at: 2.6, do: "move", to: ".mbx button", dur: 0.5 },
      { at: 3.5, do: "click", to: ".mbx button" },
    ],
    // What to look at, and for how long. The directors choose the cameras.
    beats: [
      { len: 2.4, on: ".mbx svg", scale: "macro" },
      { len: 2.6, on: ".mbx button", scale: "xmacro", still: 0.8 },
      // .mbx is as wide as the page, so its own size gives no magnification: set here.
      { len: 3.2, on: ".mbx svg", offset: [0, 70], scale: "medium", cam: { mag: 2.1 }, still: 0.6 },
      { len: 2.8, on: ".set", scale: "wide", cam: { fillH: 0.8 } },
    ],
  },
};
