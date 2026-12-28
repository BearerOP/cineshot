// The directors. A plan says what happens and what to look at (the performance and its beats);
// a director decides where the camera stands for each beat, which stage it is shot on, and how it ends.
// One plan, several directors, several takes to choose from.
//
//   import { direct, STYLES } from "cineshot"
//   const film = direct(plan, "void:2", "plans/mailbox.mjs")   // "style" or "style:seed"; the plan's own path
//
// A plan is plain data. A plan written as a module may also carry two functions, variant(scene, ctx) and
// tweak(film, ctx), to change a scene or the finished film for one style.
import { dirname, resolve } from "node:path";

export const STYLES = {
  studio: {
    label: "Studio",
    blurb: "High-key studio. A white slab on warm grey, low oblique close-ups, a thin band of focus, hard cuts.",
    stage: "light", camera: "film",
  },
  void: {
    label: "Void",
    blurb: "Black void. The dark theme under a pool of light that trails the subject, steeper angles, flags.",
    stage: "dark", camera: "film", steeper: 4,
  },
  gallery: {
    label: "Gallery",
    blurb: "A photographer's camera: a long lens, a level plane, the frame rolled a few degrees, slow pushes.",
    stage: "light", camera: "photo",
  },
  noir: {
    label: "Noir",
    blurb: "The photographer's long lens on the black stage: calm, wide pools of light, one slow push a shot.",
    stage: "dark", camera: "photo",
  },
  blueprint: {
    label: "Blueprint",
    blurb: "Opens on the wireframe drawing itself; its pieces rise as glass and land; then the film cuts in close.",
    stage: "dark", camera: "film", steeper: 4, reveal: true,
  },
  drafting: {
    label: "Drafting",
    blurb: "The wireframe reveal on the light stage, then the studio cut.",
    stage: "light", camera: "film", reveal: true,
  },
};

// A small seeded generator, so a take is the same on every run and a new seed is a new take.
function rng(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const between = (r, lo, hi) => lo + (hi - lo) * r();
const round = (n, to = 10) => Math.round(n * to) / to;

const FILM = {
  xmacro: { pitch: [40, 48], roll: [12, 18], yaw: [6, 12], drift: [0.03, 0.05], push: [0.02, 0.04] },
  macro: { pitch: [34, 42], roll: [10, 16], yaw: [5, 10], drift: [0.04, 0.07], push: [0.02, 0.04] },
  medium: { pitch: [28, 36], roll: [8, 13], yaw: [5, 9], drift: [0.05, 0.08], push: [0.02, 0.04] },
  wide: { pitch: [9, 12], roll: [0, 0], yaw: [1, 3], drift: [0.0, 0.01], push: [0.04, 0.06] },
};
// The pool must cover the control it lights: an xmacro subject fills most of the frame.
const DARK_LIGHT = { xmacro: [0.58, 0.34], macro: [0.54, 0.35], medium: [0.66, 0.44], wide: [0.82, 0.6] };
const WIDER = { xmacro: "macro", macro: "medium", medium: "medium", wide: "wide" };

function filmCamera(beat, i, style, r, sign) {
  const t = FILM[beat.scale ?? "macro"];
  const steep = style.steeper ?? 0;
  const wide = beat.scale === "wide";
  const cam = {
    pitch: round(between(r, t.pitch[0], t.pitch[1]) + (wide ? 0 : steep)),
    roll: round(sign * between(r, t.roll[0], t.roll[1])),
    yaw: round(-sign * between(r, t.yaw[0], t.yaw[1])),
    push: round(between(r, t.push[0], t.push[1]), 1000),
    turn: wide ? 0 : round(sign * between(r, 0.5, 2.5)),
    anchor: [round(0.5 + (wide ? 0 : sign * between(r, 0.0, 0.05)), 100), round(0.5 + between(r, -0.02, 0.03), 100)],
  };
  if (beat.toward) { cam.toward = beat.toward; cam.travel = round(between(r, t.drift[0], t.drift[1]) + 0.02, 1000); }
  else cam.drift = [round(between(r, t.drift[0], t.drift[1]), 1000), wide ? -0.01 : 0];
  return cam;
}

// A long lens, a level plane, the diagonal from rolling the whole camera: built to sit still.
function photoCamera(beat, i, style, r, sign, FW) {
  const wide = beat.scale === "wide";
  return {
    P: Math.round(FW * between(r, 2.0, 2.3)),
    pitch: round(wide ? between(r, 10, 14) : between(r, 28, 35)),
    roll: 0, yaw: 0,
    camroll: round(wide ? sign * 2 : sign * between(r, 6, 10)),
    push: round(between(r, 0.04, 0.07), 1000),
    drift: [round(sign * between(r, 0.01, 0.02), 1000), 0],
    anchor: wide ? [0.5, 0.5] : [round(0.5 - sign * between(r, 0.12, 0.17), 100), round(between(r, 0.48, 0.54), 100)],
    fill: wide ? undefined : beat.scale === "xmacro" ? 0.6 : beat.scale === "macro" ? 0.5 : 0.42,
    ease: "linear",
  };
}

function shotsFor(scene, style, r, startSign, FW, dark, alt = 0) {
  let sign = startSign;
  const shots = scene.beats.map((beat, i) => {
    const photo = style.camera === "photo";
    const scale = photo ? WIDER[beat.scale ?? "macro"] : (beat.scale ?? "macro");
    const auto = photo ? photoCamera({ ...beat, scale: beat.scale ?? "macro" }, i, style, r, sign, FW) : filmCamera({ ...beat, scale }, i, style, r, sign);
    const shot = {
      len: beat.len, on: beat.on, scale,
      cam: { ...auto, ...(beat.cam ?? {}) },
    };
    for (const key of ["offset", "frame", "at", "scroll", "track", "focus", "rack", "dof", "still", "stills"]) if (beat[key] != null) shot[key] = beat[key];
    // The long lens keeps neighbours at the subject's depth sharp unless the focus is fitted tighter.
    if (photo && scale !== "wide" && beat.dof == null) shot.dof = { band: 0.18, near: 10, far: 16, max: 18 };
    // Another seed must be another film, not the same one a few degrees off.
    if (alt && scale !== "wide" && !beat.cam?.mag) {
      if (beat.cam?.pitch == null) shot.cam.pitch = round(shot.cam.pitch + (photo ? 4 : 5) * alt);
      if (beat.cam?.fill == null) shot.cam.fillScale = alt > 0 ? 0.8 : 1.12;
      if (beat.cam?.anchor == null) shot.cam.anchor = [round(shot.cam.anchor[0] - sign * 0.07, 100), shot.cam.anchor[1]];
    }
    if (dark) {
      const [along, across] = DARK_LIGHT[scale];
      shot.light = { along: photo ? along * 1.25 : along, across: photo ? across * 1.25 : across, key: [round(sign * 0.02, 1000), -0.015], ...(scale === "wide" ? { core: 0 } : {}), ...(beat.grow ? { grow: beat.grow } : {}) };
      if (!photo && scale !== "wide" && i % 3 === 1) shot.light.flag = { angle: sign > 0 ? 112 : 68, at: 58 };
    } else if (beat.grow) shot.light = { grow: beat.grow };
    if (beat.light != null) shot.light = beat.light === false ? false : { ...(shot.light ?? {}), ...beat.light };
    sign = -sign; // every cut reads as a new camera position
    return shot;
  });
  return { shots, sign };
}

// plan → film (the JSON shoot.mjs reads). `take` is "style" or "style:seed".
export function direct(plan, take = "studio", planPath = ".") {
  const [styleName, seedText = "1"] = take.split(":");
  const style = STYLES[styleName];
  if (!style) throw new Error(`No such style: ${styleName}. One of: ${Object.keys(STYLES).join(", ")}`);
  const key = plan.key ?? plan.name;
  const r = rng(`${key}/${styleName}/${seedText}`);
  const dark = style.stage === "dark";
  const FW = plan.frame?.w ?? 1920;
  // Seed 1 picks its first diagonal by chance; even seeds start on the other one and stand back, odd ones come closer.
  const seedN = Number(seedText) || 1;
  const first = rng(`${key}/${styleName}/1`)() < 0.5 ? -1 : 1;
  r();
  let sign = seedN % 2 ? first : -first;
  const alt = seedN === 1 ? 0 : seedN % 2 ? -1 : 1;
  const scenes = [];
  const list = plan.scenes ?? [plan.scene];
  list.forEach((source, n) => {
    const scene = typeof plan.variant === "function" ? (plan.variant(source, { style: styleName, dark, seed: seedText }) ?? source) : source;
    const made = shotsFor(scene, style, r, sign, FW, dark, alt);
    sign = made.sign;
    let shots = made.shots;
    // scene.from: join the performance that many seconds in. What came before still happens, unfilmed.
    // A scene that says it (even from: 0) is a piece cut out of a longer one: what comes after its end is left out on purpose.
    const from = scene.from ?? 0;
    let actions = (scene.actions ?? []).map((a) => ({ ...a, at: a.at - from }));
    if (style.reveal && n === 0 && scene.reveal !== false) {
      // The reveal plays before the performance: everything the plan timed moves later by its length.
      const lead = scene.reveal?.len ?? 5;
      // With no slab the component is the thing drawn: frame it, not the empty page round it.
      const bare = scene.slab === false || plan.slab === false;
      const whole = scene.beats.find((b) => b.scale === "wide" && typeof b.on === "string")?.on;
      // A live page is drawn as its first screen (or the part asked for): its body is the whole length of the
      // document, and a camera framing that looks at a point far below anything it could show.
      const onLive = scene.live ?? plan.live ?? false;
      const part = onLive ? (scene.select ?? plan.select ?? null) : null;
      const screen = scene.ui ?? plan.ui ?? { w: 1280, h: 800 };
      const subject = scene.reveal?.on ?? (bare ? whole : null) ?? part ?? null;
      actions = actions.map((a) => ({ ...a, at: a.at + lead }));
      shots = [{
        len: lead, on: subject ?? (onLive ? { x: 0, y: 0, w: screen.w, h: screen.h } : "body"), scale: "medium",
        cam: { pitch: 40, roll: 0, yaw: 0, fill: scene.reveal?.fill ?? (subject ? 0.5 : 0.6), fillH: subject ? 0.6 : 0.75, min: 0.6, max: 3, push: 0.035, drift: [0, 0.02], P: 1500, ease: "linear" },
        dof: { band: 0.34, near: 4, far: 9, max: 10 },
        light: dark ? { along: 0.7, across: 0.5, core: 0 } : undefined,
        reveal: { pieces: scene.reveal?.pieces ?? null, root: subject, draw: round(lead * 0.5, 100), lift: round(lead * 0.36, 100) },
        stills: [0.25, 0.49, 0.62, 0.8, 0.98],
      }, ...shots];
    }
    const query = [dark ? "theme=dark" : "theme=light", (scene.slab ?? plan.slab) === false ? "bare" : null].filter(Boolean).join("&");
    // A stage of our own is told its theme in the address; a live page is asked through the colour scheme alone.
    const live = scene.live ?? plan.live ?? false;
    scenes.push({
      url: live ? scene.url : scene.url + (scene.url.includes("?") ? "&" : "?") + query,
      ...(live ? { live: true, hide: scene.hide ?? plan.hide, select: scene.select ?? plan.select, still: scene.still ?? plan.still, dsf: scene.dsf ?? plan.dsf } : {}),
      ui: scene.ui ?? plan.ui, slab: scene.slab ?? plan.slab, radius: scene.radius ?? plan.radius,
      settle: scene.settle, setup: scene.setup, lead: from || undefined, cut: scene.from != null || undefined, actions, shots,
    });
  });
  // Leave the last UI shot through a short blur into the stage, then the line of copy.
  const last = scenes[scenes.length - 1].shots;
  if (plan.ending !== false) {
    last[last.length - 1].exit = 0.4;
    scenes.push({ card: { line: plan.line ?? plan.title ?? plan.name, sub: plan.sub ?? "" }, shots: [{ len: plan.endingLen ?? 3.2 }] });
  }
  const film = {
    name: `${plan.name}-${take.replace(":", "-")}`,
    plan: plan.name, take, style: styleName, label: style.label + (seedText === "1" ? "" : ` ${seedText}`), blurb: style.blurb,
    stage: style.stage, frame: plan.frame, ui: plan.ui, slab: plan.slab, radius: plan.radius,
    serve: (plan.serve ?? []).map((p) => resolve(dirname(resolve(planPath)), p)),
    grain: plan.grain, ink: plan.ink, font: plan.font, ground: plan.ground, poster: plan.poster, scenes,
  };
  return typeof plan.tweak === "function" ? (plan.tweak(film, { style: styleName, dark, seed: seedText }) ?? film) : film;
}

export const length = (film) => film.scenes.reduce((sum, scene) => sum + scene.shots.reduce((s, shot) => s + shot.len, 0), 0);
