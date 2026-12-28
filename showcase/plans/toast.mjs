// Toast: three notifications arrive and stack, the stack fans out under the pointer, one is dismissed.
import { serve } from "../site.mjs";

const TOP = ".tst .absolute.bottom-0:last-of-type";            // the newest toast's wrapper
const say = (kind, title, message) => ({ do: "eval", js: `window.__toast.${kind}(${JSON.stringify(title)}, ${JSON.stringify(message)})` });

export default {
  name: "toast",
  title: "Toast",
  line: "Toast",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1120, h: 680 },
  scene: {
    url: "/toast.html",
    settle: 600,
    actions: [
      { at: 0.3, ...say("info", "Build started", "main · a3f9c21 · Tighten the seek preview") },
      { at: 3.2, ...say("success", "Deployed to production", "bearerop.in is live · built in 41 s") },
      { at: 5.9, ...say("warning", "Domain renews in 7 days", "bearerop.in · auto-renew is off") },
      // The payoff: the pointer comes to the stack and it opens into a list.
      { at: 9.3, do: "move", to: ".tst-slot", dur: 0.3 },
      // Dismiss the newest (the top of the fan), then leave: the two that remain close up again.
      { at: 12.6, do: "move", to: `${TOP} [aria-label="Close notification"]`, dur: 0.3 },
      { at: 13.1, do: "click", to: `${TOP} [aria-label="Close notification"]` },
      { at: 14.3, do: "leave" },
    ],
    beats: [
      { len: 2.8, on: ".tst-slot", scale: "macro", still: 0.8 },
      { len: 2.6, on: ".tst-slot", scale: "xmacro", offset: [-90, 0], cam: { mag: 4.6 }, still: 0.8 },
      { len: 3.4, on: ".tst-slot", scale: "medium", offset: [0, -12], toward: ".tst-fan", still: 0.85 },
      { len: 3.4, on: ".tst-fan", scale: "wide", cam: { mag: 1.9 }, still: 0.85 },
      { len: 3.4, on: ".tst-fan", scale: "medium", cam: { mag: 2.5 }, focus: "text=Domain renews in 7 days", rack: { to: ".tst-slot", at: 1.5, dur: 0.6 }, toward: ".tst-slot", still: 0.15 },
    ],
  },
};
