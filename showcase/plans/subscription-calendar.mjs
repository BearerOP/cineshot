// Subscription Calendar: today's bill opens from its day, is paid (a receipt, a stamp), goes back ticked;
// an empty day opens into what can be added; Figma lands on it and the month turns.
import { serve } from "../site.mjs";

const TODAY = ".rc__day[data-today]";
const FREE = '.rc__day[aria-label^="16 "]';
const FIGMA = ".rc__shop li:first-child button";

export default {
  name: "subscription-calendar",
  title: "Subscription Calendar",
  line: "Subscription Calendar",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1040, h: 800 },
  scene: {
    url: "/subscription-calendar.html",
    settle: 900,
    actions: [
      // 1. today's tile opens into its bill
      { at: 0.25, do: "move", to: TODAY, dur: 0.35 },
      { at: 0.75, do: "click", to: TODAY },
      // 2. pay: the button goes quiet, the receipt comes out from under the card, the stamp lands
      { at: 2.7, do: "move", to: ".rc__pay", dur: 0.3 },
      { at: 3.15, do: "click", to: ".rc__pay" },
      // 3. close: the card goes back into its day, which is now ticked
      { at: 5.85, do: "click", to: ".rc__top .rc__turn" },
      { at: 6.0, do: "leave" },
      // 4. an empty day shows its plus, and opens into what can be added
      { at: 7.75, do: "move", to: FREE, dur: 0.3 },
      { at: 8.3, do: "click", to: FREE },
      { at: 9.1, do: "move", to: FIGMA, dur: 0.35 },
      // 5. Figma flies to its day, the total counts up; then the month turns
      { at: 10.65, do: "click", to: FIGMA },
      { at: 10.8, do: "leave" },
      { at: 12.0, do: "move", to: '.rc__turn[aria-label="Next month"]', dur: 0.3 },
      { at: 12.4, do: "click", to: '.rc__turn[aria-label="Next month"]' },
    ],
    beats: [
      { len: 2.6, on: TODAY, scale: "macro", still: 0.6 },
      { len: 2.8, on: ".rc__do", offset: [0, 44], scale: "macro", cam: { mag: 3 }, rack: { to: ".rc__paper em", at: 1.05, dur: 0.6 }, still: 0.6 },
      { len: 2.2, on: TODAY, scale: "macro", still: 0.8 },
      { len: 2.6, on: FREE, scale: "medium", still: 0.6 },
      { len: 3.6, on: ".rc__sheet", scale: "wide", cam: { mag: 1.1 }, still: 0.4 },
    ],
  },
};
