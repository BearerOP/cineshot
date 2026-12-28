// Peek Card: one hover card for a row of links. It grows out of the first link, slides and swings to the
// next ones and changes height to fit, its button is pressed like a key, and then the whole row is swept.
import { serve } from "../site.mjs";

export default {
  name: "peek-card",
  title: "Peek Card",
  line: "Peek Card",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1200, h: 680 },
  scene: {
    url: "/peek-card.html",
    settle: 900,
    actions: [
      // 1. The pointer comes in from the left, so the card swings as it grows out of the link.
      { at: 0, do: "hover", to: [300, 470] },
      { at: 0.1, do: "move", to: ".pk-x a", dur: 0.35 },
      // 2. Along the row: the card follows, swings behind, and takes each link's height.
      { at: 3.2, do: "move", to: ".pk-linkedin a", dur: 0.6 },
      { at: 4.7, do: "move", to: ".pk-github a", dur: 0.6 },
      // 3. On to Email, up onto the card, and its button goes in like a key.
      { at: 6.8, do: "move", to: ".pk-email a", dur: 0.4 },
      { at: 7.6, do: "move", to: ".peek-action", dur: 0.35 },
      { at: 8.1, do: "hold", to: ".peek-action", dur: 0.3 },
      // 4. Back down to the row, on to the last link, then all the way back across it.
      { at: 9.6, do: "move", to: ".pk-email a", dur: 0.3 },
      { at: 10.0, do: "move", to: ".pk-resume a", dur: 0.5 },
      { at: 10.8, do: "move", to: ".pk-x a", dur: 1.6 },
    ],
    beats: [
      // The card is not there at the cut: the shot is framed on where it will be, and the focus goes from the link to it.
      { len: 2.8, on: ".pk-x a", offset: [0, -112], scale: "macro", cam: { mag: 3.2 }, focus: ".pk-x a", rack: { to: [379, 350], at: 0.35, dur: 0.5 }, still: 0.8 },
      { len: 3.8, on: ".peek-card__shell", offset: [110, 20], scale: "medium", cam: { mag: 2.3 }, toward: ".pk-github a", stills: [0.04, 0.92] },
      // The Email card arrives in this shot, so it is framed from its link.
      { len: 2.8, on: ".pk-email a", offset: [0, -52], scale: "xmacro", cam: { mag: 5 }, still: 0.85 },
      { len: 3.6, on: ".pk-page", scale: "wide", cam: { fillH: 0.8 }, still: 0.3 },
    ],
  },
};
