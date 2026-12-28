// Comet Text: a reply streams in behind a comet; its last words land; the speed is turned up;
// the rest of the reply arrives and pours in.
// At 30 characters a second the head leaves line 1 at 2.4 s, line 2 at 4.6 s and lands the last word at 6.6 s.
import { serve } from "../site.mjs";

const SLIDER = ".ct-speed input";

export default {
  name: "comet-text",
  title: "Comet Text",
  line: "Comet Text",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 960, h: 560 },
  scene: {
    url: "/comet-text.html",
    settle: 600,
    actions: [
      // 1. the stream starts
      { at: 0.4, do: "eval", js: "window.__comet.play()" },
      // 3. the speed, dragged from 30 to 90 a second
      { at: 7.6, do: "move", to: SLIDER, offset: [-105, 0], dur: 0.2 },
      { at: 7.85, do: "down", to: SLIDER, offset: [-105, 0] },
      { at: 7.9, do: "move", to: SLIDER, offset: [-42, 0], dur: 0.8 },
      { at: 8.75, do: "up" },
      { at: 9.1, do: "leave" },
      // 4. the second chunk of the reply arrives, and streams at the new speed
      { at: 10.1, do: "eval", js: "window.__comet.more()" },
    ],
    beats: [
      // The comet itself, on the first words: the focus runs along the line with it.
      { len: 2.6, on: "text=Streaming is a small lie told well.", scale: "xmacro", cam: { mag: 4.2 }, focus: "text=Streaming", rack: { to: "text=told well.", at: 0.5, dur: 1.4 }, still: 0.55 },
      // The paragraph at work: two more lines, and the last words land.
      { len: 4.7, on: ".ct-reply", offset: [0, -40], scale: "medium", cam: { mag: 2.3 }, still: [0.35, 0.75] },
      // The thumb is dragged; then the eye goes to the figure it set.
      { len: 2.4, on: SLIDER, offset: [24, 0], scale: "xmacro", cam: { mag: 4 }, focus: SLIDER, rack: { to: ".ct-speed > span:last-child", at: 1.45, dur: 0.5 }, still: 0.92 },
      { len: 3.6, on: ".ct-set", scale: "wide", grow: 0.2, still: 0.45 },
    ],
  },
};
