// Folder: a frosted cover that tips when pointed at; press and the pictures spread; press one to see it large.
import { serve } from "../site.mjs";

const fd = '[data-f="outdoors"]';
const file = (i) => `${fd} .fd__body button:nth-of-type(${4 - i})`; // i: 0 is the picture in front
export default {
  name: "folder",
  title: "Folder",
  line: "Folder",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1280, h: 720 },
  slab: true,
  scene: {
    url: "/folder.html",
    settle: 1200,
    actions: [
      // 1. pointed at: the cover tips, the pictures lift
      { at: 0.6, do: "move", to: `${fd} .fd__front`, dur: 0.4 },
      // 2. pressed: it opens and the pictures spread; the pointer goes over them
      { at: 3.3, do: "click", to: `${fd} .fd__front` },
      { at: 4.5, do: "move", to: file(3), offset: [25, -25], dur: 0.4 },
      { at: 5.2, do: "move", to: file(2), offset: [25, -25], dur: 0.3 },
      // 3. one picture
      { at: 7.1, do: "move", to: file(1), offset: [25, -25], dur: 0.3 },
      // 4. pressed: the viewer; then another picture
      { at: 9.4, do: "click", to: file(1), offset: [25, -25] },
      { at: 11.0, do: "click", to: ".fd-view__thumb:nth-child(3)" },
      // 5. closed: the picture flies home; the folder shuts
      { at: 13.1, do: "click", to: ".fd-view__top .fd-view__key" },
      { at: 14.3, do: "click", to: `${fd} .fd__front` },
      { at: 14.5, do: "leave" },
    ],
    beats: [
      // the frosted cover: it tips and the pictures lift behind it
      // (cam.max lets the long-lens directors, who shoot a scale wider, come as close as the film camera does)
      { len: 2.8, on: `${fd} .fd__front`, scale: "macro", cam: { max: 4.6 }, still: 0.6 },
      // the folder opens and the pictures spread; the pointer goes over them
      { len: 3.8, on: `${fd} .fd__body`, scale: "medium", still: 0.5 },
      // close on the pictures: one lifts
      { len: 2.4, on: file(1), scale: "macro", cam: { max: 4.6 }, still: 0.7 },
      // the payoff: pressed, the picture flies out into the viewer; then another
      { len: 3.6, on: ".set", scale: "wide", still: 0.3 },
      // closed: the picture flies home; the folder shuts
      { len: 3.2, on: `${fd} .fd__body`, scale: "medium", still: 0.3 },
    ],
  },
};
