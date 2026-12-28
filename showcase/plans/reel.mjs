// The reel: the best moment of ten crafts, one after another, about three and a half seconds each.
// Each scene is cut out of that craft's own plan: its page, its performance, and the beats named here.
import { serve } from "../site.mjs";
import cardSpread from "./card-spread.mjs";
import cometText from "./comet-text.mjs";
import featureCards from "./feature-cards.mjs";
import folder from "./folder.mjs";
import mailbox from "./mailbox.mjs";
import prizeCard from "./prize-card.mjs";
import softIcons from "./soft-icons.mjs";
import subscriptionCalendar from "./subscription-calendar.mjs";
import tactileButton from "./tactile-button.mjs";
import toast from "./toast.mjs";

// [plan, index of the first beat, how many beats]
const picks = [
  [featureCards, 2, 1],
  [subscriptionCalendar, 1, 1],
  [prizeCard, 2, 1],
  [cardSpread, 1, 1],
  [tactileButton, 1, 1],
  [mailbox, 1, 1],
  [folder, 1, 1],
  [toast, 1, 1],
  [softIcons, 1, 1],
  [cometText, 0, 1],
];

const owner = new Map();
const scenes = picks.map(([plan, first, count]) => {
  const source = plan.scene ?? plan.scenes[0];
  const from = source.beats.slice(0, first).reduce((sum, beat) => sum + beat.len, 0);
  const scene = { ...source, ui: source.ui ?? plan.ui, slab: source.slab ?? plan.slab, radius: source.radius ?? plan.radius, from, beats: source.beats.slice(first, first + count), reveal: false };
  owner.set(scene, plan);
  return scene;
});

export default {
  name: "reel",
  title: "Craft reel",
  line: "Craft",
  sub: "bearerop.in/craft",
  serve,
  scenes,
  takes: ["studio", "void", "gallery", "noir", "studio:2"],
  // A craft's own changes for a director (a wider pool in the dark, say) still apply to its scene.
  variant(scene, take) {
    const plan = owner.get(scene);
    if (typeof plan?.variant !== "function") return scene;
    const made = plan.variant(scene, take) ?? scene;
    return made;
  },
};
