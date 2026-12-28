// Card Spread: a stack of photographs; point and it opens into an arc; press one and it flies up large.
import { serve } from "../site.mjs";

const card = (n) => `.csp__card:nth-child(${n})`;
export default {
  name: "card-spread",
  title: "Card Spread",
  line: "Card Spread",
  sub: "bearerop.in/craft",
  serve,
  ui: { w: 1280, h: 720 },
  slab: true,
  scene: {
    url: "/card-spread.html",
    settle: 1200,
    actions: [
      // 1. the pointer arrives on the stack: it opens into an arc
      { at: 0.6, do: "move", to: card(3), dur: 0.4 },
      // 2. across the arc: each card rises under the pointer, with its number
      { at: 3.0, do: "move", to: card(1), dur: 0.7 },
      { at: 4.3, do: "move", to: card(5), dur: 1.7 },
      // 3. settle on one
      { at: 7.4, do: "move", to: card(4), dur: 0.45 },
      // 4. press it: it flies up large; then on to the next picture
      { at: 9.8, do: "click", to: card(4) },
      { at: 11.5, do: "click", to: ".csp-view__bar button[aria-label=Next]" },
      // 5. close: it flies home, and the stack gathers
      { at: 13.5, do: "click", to: ".csp-view__bar button[aria-label=Close]" },
    ],
    beats: [
      // the stack, and the arc opening out of the frame
      { len: 2.6, on: card(3), scale: "macro", still: 0.75 },
      // the whole arc while the pointer crosses it
      { len: 4.4, on: ".csp__fan", scale: "medium", toward: card(5), still: 0.7 },
      // close on the top of one card: it rises and its number comes up over it
      { len: 2.4, on: `${card(4)} .csp__number`, offset: [0, 44], scale: "macro", cam: { mag: 4.2 }, still: 0.7 },
      // the payoff: pressed, it flies up large; then the next picture
      { len: 3.6, on: ".set", scale: "wide", still: 0.45 },
      // closed: the picture flies home into its card, and the stack gathers
      { len: 3.0, on: ".csp__fan", scale: "medium", still: 0.4 },
    ],
  },
};
