// Feature Cards: eight live scenes in a features grid. A design tool's selection walks an agent's rows,
// its status is pressed to Done, a diff writes itself, a command is allowed, and then the whole grid at once.
//
// Every scene keeps time from the moment it mounts, so the scene file has window.__cue(id), which remounts
// a tile: its cycle then starts on the film's clock. A tile is only cued while it shows its opening state,
// so no cue is ever seen.
import { serve } from "../site.mjs";

const CODER = ".fc-agents .fs-agent:not([data-dim])";

export default {
  name: "feature-cards",
  title: "Feature Cards",
  line: "Feature Cards",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1680, h: 1032 },
  scene: {
    url: "/feature-cards.html",
    settle: 900,
    actions: [
      { at: 0, do: "eval", js: "window.__cue()" },
      // 1. The selection walks down the agent's rows.
      { at: 0.7, do: "hover", to: `${CODER} [data-row="Task"]` },
      { at: 2.1, do: "hover", to: `${CODER} [data-row="Meta"]` },
      // The diff starts its cycle here: it empties at 5.7 (off camera) and writes at 6.8, 7.9 and 9.0.
      { at: 1.3, do: "eval", js: "window.__cue('diff')" },
      // The approval is kept at its start until 7.0: it is pressed at 10.9 and allowed at 12.2.
      { at: 3.5, do: "eval", js: "window.__cue('approval')" },
      // 2. The status is pressed: Running becomes Done.
      { at: 4.2, do: "click", to: ".fc-agents button.fs-pill" },
      { at: 6.0, do: "leave" },
      { at: 7.0, do: "eval", js: "window.__cue('approval')" },
      // 5. In the wide: one more app is switched on, and the pointer crosses the wall of agents.
      { at: 13.9, do: "click", to: ".fc-apps li:nth-child(5) .fs-apps__row" },
      { at: 14.6, do: "hover", to: ".fc-fleet .fs-fleet__tile:nth-child(8)" },
      { at: 14.7, do: "move", to: ".fc-fleet .fs-fleet__tile:nth-child(14)", dur: 1.3 },
    ],
    beats: [
      { len: 3.6, on: CODER, scale: "macro", toward: `${CODER} [data-row="Meta"]`, still: 0.45 },
      { len: 2.6, on: ".fc-agents button.fs-pill", scale: "xmacro", still: 0.8 },
      { len: 4.2, on: '.fc-diff .fs-diff__line[data-kind="-"]', offset: [0, 22], scale: "macro", still: 0.9 },
      { len: 2.8, on: ".fc-approval .fs-ask__acts", scale: "macro", still: 0.9 },
      { len: 3.2, on: ".fc-page", scale: "wide", cam: { fillH: 0.76 }, still: 0.7 },
    ],
  },
  // On the black stage the diff's grey code needs a wider pool than a macro gets.
  variant(scene, { dark }) {
    if (!dark) return scene;
    return { ...scene, beats: scene.beats.map((beat, i) => (i === 2 ? { ...beat, light: { along: 0.62, across: 0.44 } } : beat)) };
  },
};
