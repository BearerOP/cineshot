"use client";
// One piece of film runs across the floor of a miniature studio, and the scroll bar runs
// the shoot: the page slides out of the terminal onto the set, the camera rides its track while the
// set is relit for each take, the takes stand up on the monitor, and the chosen one is laid back
// down on the film at full size.
//
// Every position is a function of one number, p (0 to 1). Only the light is not: it is a cut, so it
// changes when p passes a take, and the stylesheet softens it.
import { useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { between, css, line, makeIso, poly, type Face, type Iso, type Mat, type Part, type Pt } from "./iso";
import { fileFor, type Preview, type Site } from "./site";
import type { SoundName } from "./sound";

export type Layout = "wide" | "compact";
export type Page = { site: Site; preview: Preview | null };

// ---- The world, in floor units, round the middle of the set ----
const FW = 384, FH = 216; // one frame of the film, 16:9
const PITCH = 243;
const Y = { term: -108 - 2 * PITCH, page: -108 };
const FLOOR = { x0: -320, x1: 270, y0: -216, y1: 216, t: 12 };
// The film in three lengths, cut where a perforation repeats (every 54): before the set, on it, past it.
const FILM = [[-216 - 54 * 22, -216], [-216, 216], [216, 216 + 54 * 30]] as const;
const MON = { x: -200, z: 30, w: 400, h: 216 };
const CELL = { w: 120, h: 67.5, k: 120 / FW };
const cell = (i: number) => ({ u: 10 + (i % 3) * 130, v: 34 + Math.floor(i / 3) * 92 });
const rad = (deg: number) => (deg * Math.PI) / 180;
const RAIL = { cx: 110, r: 410, a0: rad(204), a1: rad(156) };
const U = 1.2247; // the set's props were drawn in stage pixels; this is one of them in floor units

// The five takes of a default run, in the order CineShot shoots them.
export const TAKES = [
  { name: "studio", label: "studio", look: "studio" },
  { name: "void", label: "void", look: "void" },
  { name: "gallery", label: "gallery", look: "gallery" },
  { name: "blueprint", label: "blueprint", look: "blueprint" },
  { name: "studio2", label: "studio:2", look: "studio" },
] as const;
const PICK = 1; // void
const VOID: Mat = [0.85, 0.17, -0.42, 0.5, 0, 0]; // the slab in that take (shoot.css), as a whole frame made small

export const STEPS: { at: number; from: number; title: string; word?: string; body: string }[] = [
  { at: 0.13, from: 0, title: "Give it a URL", word: "URL", body: "A deployed site, a preview or localhost. The page opens in headless Chrome on your machine." },
  { at: 0.265, from: 0.15, title: "It plans the shots", body: "CineShot reads the page and marks what to frame and what to press." },
  { at: 0.52, from: 0.29, title: "It shoots five takes", body: "Each take is another stage and another camera. Drafts first, 960 × 540 at 30 fps." },
  { at: 0.765, from: 0.67, title: "You choose one", body: "The drafts sit side by side on a page in your browser. Nothing is uploaded." },
  { at: 1, from: 0.8, title: "It reshoots at full quality", body: "1920 × 1080 at 60 fps. An mp4 on your disk." },
];
export const stepOf = (p: number) => { let n = 0; STEPS.forEach((s, i) => { if (p >= s.from) n = i; }); return n; };

// ---- p to pose ----
const c01 = (n: number) => Math.min(1, Math.max(0, n));
const seg = (p: number, a: number, b: number) => c01((p - a) / (b - a));
const out = (t: number) => 1 - Math.pow(1 - t, 3);
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const n2 = (n: number) => Math.round(n * 100) / 100;

const T0 = 0.3, TL = 0.066; // the first take, and how long each one lasts
const RETAKE = { from: 0.81, to: 0.93 };
const start = (i: number) => T0 + i * TL;

const LAMPS = 0.115; // the page has all but stopped on its mark

/** What is heard, and where. `back` is what passing it the other way sounds like. */
export const BEATS: { at: number; name: SoundName; n?: number; back?: SoundName }[] = [
  { at: 0.02, name: "slide" },
  { at: LAMPS, name: "lamps", back: "off" },
  ...[0, 1, 2].map((n) => ({ at: 0.172 + n * 0.03, name: "mark" as const, n })),
  ...TAKES.flatMap((_, n) => [{ at: start(n) + TL * 0.19, name: "clap" as const }, { at: start(n) + TL * 1.5, name: "land" as const, n }]),
  { at: 0.731, name: "press" },
  { at: RETAKE.from + (RETAKE.to - RETAKE.from) * 0.19, name: "clap" },
  { at: 0.94, name: "final" },
];

/** What is not a position: how the set is lit, and what the monitor says. */
type Cue = { look: string; head: string; rec: boolean; lamps: boolean };
const cueOf = (p: number): Cue => ({ ...takeOf(p), lamps: p >= LAMPS });
function takeOf(p: number): Omit<Cue, "lamps"> {
  if (p < 0.15) return { look: "work", head: "Standing by", rec: false };
  if (p < T0) return { look: "work", head: "Planning the shots", rec: false };
  const i = Math.floor((p - T0) / TL);
  if (i < TAKES.length) return { look: TAKES[i].look, head: `Take ${i + 1} · ${TAKES[i].label}`, rec: true };
  if (p < RETAKE.from) return { look: "work", head: "Choose a take", rec: false };
  return { look: "void", head: "Final · void", rec: p < RETAKE.to };
}

/** The camera's place on its track, and how far the slate's stick is up. */
type RigPose = { cam: number; clap: number };
function rigOf(p: number): RigPose {
  let cam = 0, clap = 0;
  const shoot = (a: number, len: number, to: number) => {
    cam = mix(cam, to, io(seg(p, a + len * 0.22, a + len * 0.9)));
    clap = Math.max(clap, out(seg(p, a - len * 0.14, a + len * 0.04)) * (1 - seg(p, a + len * 0.13, a + len * 0.2)));
  };
  TAKES.forEach((_, i) => shoot(start(i), TL, i % 2 === 0 ? 1 : 0));
  shoot(RETAKE.from, RETAKE.to - RETAKE.from, 0);
  return { cam: Math.round(cam * 500) / 500, clap: Math.round(clap * 50) / 50 };
}

export type Geo = { iso: Iso; W: number; H: number; cx: number; cy: number; mon: number; final: number; view: [p: number, x: number, y: number, k: number][] };
// `mon` and `final`: where the monitor stands and the final lies along the film. The phone looks down the
// film, so there they are one frame further on, clear of the page. `view`: the point of the scene that stands at the stage's middle, and how close it is.
export const GEO: Record<Layout, Geo> = {
  wide: { iso: makeIso(45, 1), W: 1088, H: 600, cx: 544, cy: 310, mon: 364, final: Y.page + 2 * PITCH, view: [[0, -20, -32, 0.94], [0.13, 6, -26, 0.96], [0.3, 22, -4, 1], [0.64, 28, 0, 1], [0.75, 206, 30, 1.15], [0.81, 210, 34, 1.15], [0.95, 372, 150, 1.22], [1, 376, 156, 1.22]] },
  compact: { iso: makeIso(12, 0.55), W: 358, H: 440, cx: 179, cy: 220, mon: 364 + PITCH, final: Y.page + 3 * PITCH, view: [[0, 0, 4, 0.92], [0.13, 0, 8, 0.92], [0.3, 0, 18, 0.93], [0.64, 2, 28, 0.93], [0.75, 70, 132, 1.28], [0.81, 70, 138, 1.26], [0.95, 84, 200, 1.26], [1, 84, 204, 1.26]] },
};

type Pose = { tf?: string; o?: number };
export function pose(p: number, g: Geo): Record<string, Pose> {
  const { iso } = g;
  const P: Record<string, Pose> = {};
  const V = g.view;
  let i = 1;
  while (i < V.length - 1 && p > V[i][0]) i++;
  const vt = seg(p, V[i - 1][0], V[i][0]);
  const e = vt * vt * (3 - 2 * vt);
  const [vx, vy, vk] = [1, 2, 3].map((n) => mix(V[i - 1][n], V[i][n], e));
  P.world = { tf: `translate(${n2(g.cx - vx * vk)}px, ${n2(g.cy - vy * vk)}px) scale(${Math.round(vk * 10000) / 10000})` };

  // The page slides out from under the terminal and stops on the set.
  P.page = { tf: css(iso.floor(-FW / 2, mix(Y.term + 60, Y.page, io(seg(p, 0.015, 0.13))), 6)) };
  for (let n = 0; n < 3; n++) {
    const a = out(seg(p, 0.165 + n * 0.03, 0.205 + n * 0.03));
    P[`mark${n}`] = { tf: `scale(${n2(1.14 - 0.14 * a)})`, o: n2(a * (1 - seg(p, 0.64, 0.68))) };
  }

  // The band of focus crosses the page once in every take.
  const inTake = p >= T0 && p < start(TAKES.length) ? ((p - T0) / TL) % 1 : 0;
  P.band = { tf: `translateY(${n2(mix(20, FH - 46, io(seg(inTake, 0.2, 0.85))))}px)`, o: n2(seg(inTake, 0.14, 0.24) * (1 - seg(inTake, 0.8, 0.92))) };

  // Each take lifts off the page and stands up in its place on the monitor.
  const upright = (n: number, k: number, fwd = 0): Mat => {
    const c = cell(n);
    const grow = (k - CELL.k) / 2;
    return iso.wall(MON.x + c.u - grow * FW, g.mon + fwd, MON.z + MON.h - c.v + grow * FH, k);
  };
  TAKES.forEach((_, n) => {
    const s = start(n);
    const rise = out(seg(p, s + TL * 0.72, s + TL * 1.02));
    const go = io(seg(p, s + TL * 0.94, s + TL * 1.55));
    let m = between(iso.floor(-FW / 4, -FH / 4, 8 + 62 * rise, 0.5), upright(n, CELL.k, 1), go);
    let o = seg(p, s + TL * 0.72, s + TL * 0.84);
    if (n === PICK) {
      const lift = out(seg(p, 0.735, 0.765));
      m = between(m, upright(n, CELL.k * 1.14, 16), lift);
      m = between(m, iso.floor(-FW / 2, g.final, 5, 1), io(seg(p, 0.81, 0.95)));
    } else {
      o *= 1 - 0.62 * seg(p, 0.735, 0.765);
    }
    P[`take${n}`] = { tf: css(m), o: n2(o) };
    P[`name${n}`] = { o: n2(seg(p, s + TL * 1.35, s + TL * 1.6) * (n === PICK ? 1 : 1 - 0.5 * seg(p, 0.735, 0.765))) };
  });
  // The final is the site itself: the slab the void take shows grows until it fills the frame.
  const fill = io(seg(p, 0.835, 0.95));
  P.full = { tf: css(between(VOID, [1, 0, 0, 1, 0, 0], fill)), o: n2(seg(p, 0.812, 0.83)) };
  P.slab = { o: n2(1 - seg(p, 0.83, 0.845)) };
  P.ring = { o: n2(seg(p, 0.732, 0.74) * (1 - seg(p, 0.84, 0.9))) };

  // The pointer comes in, presses the take, and goes.
  const c = cell(PICK);
  const to = iso.at(MON.x + c.u + CELL.w * 0.64, g.mon + 16, MON.z + MON.h - c.v - CELL.h * 0.62);
  const come = out(seg(p, 0.675, 0.725));
  const press = seg(p, 0.727, 0.735) * (1 - seg(p, 0.738, 0.75));
  P.cursor = { tf: `translate(${n2(to[0] + 90 * (1 - come))}px, ${n2(to[1] + 120 * (1 - come))}px) scale(${n2(1 - 0.14 * press)})`, o: n2(seg(p, 0.675, 0.69) * (1 - seg(p, 0.79, 0.81))) };

  // The slate printed on the film rolls from the draft's size to the final's.
  P.roll = { tf: `translateY(${n2(-50 * io(seg(p, 0.935, 0.98)))}%)` };
  P.slate = { o: n2(seg(p, 0.88, 0.92)) };
  P.file = { o: n2(seg(p, 0.965, 0.995)) };
  return P;
}

/** Writes the pose for p onto the scene inside `root`. Transform and opacity only. */
export function apply(root: HTMLElement, p: number) {
  const stage = root.querySelector<HTMLElement>(".rs-stage");
  const P = pose(p, GEO[stage?.dataset.layout === "compact" ? "compact" : "wide"]);
  root.querySelectorAll<HTMLElement>("[data-k]").forEach((el) => {
    const q = P[el.dataset.k!];
    if (!q) return;
    if (q.tf !== undefined) el.style.transform = q.tf;
    if (q.o !== undefined) el.style.opacity = String(q.o);
  });
}

// ---- The solids ----
const Faces = ({ faces }: { faces: Face[] }) => (
  <>{faces.map((f) => { const c = f.kind ? undefined : `color-mix(in srgb, var(--rs-lo), var(--rs-hi) ${Math.round(f.l * 100)}%)`; return <path key={f.id} d={f.d} className={f.kind ? `rs-face rs-face--${f.kind}` : "rs-face"} style={c ? { fill: c, stroke: c } : undefined} />; })}</>
);
const byDepth = (parts: Part[]) => [...parts].sort((a, b) => a.depth - b.depth);

function Camera({ iso, t }: { iso: Iso; t: number }) {
  const a = RAIL.a0 + (RAIL.a1 - RAIL.a0) * t;
  const x = RAIL.cx + RAIL.r * Math.cos(a), y = RAIL.r * Math.sin(a);
  const rot = Math.atan2(-y, -x); // facing the middle of the page
  const f = [Math.cos(rot), Math.sin(rot)], s = [-f[1], f[0]];
  const off = (df: number, ds = 0): [number, number] => [x + U * (df * f[0] + ds * s[0]), y + U * (df * f[1] + ds * s[1])];
  const box = (o: [number, number], z: number, l: number, w: number, h: number, r: number, along: "f" | "d" | "z", front?: string) => iso.box(...o, z * U, l * U, w * U, h * U, rot, r * U, along, front);
  const tube = (o: [number, number], z: number, r: number, len: number, turn = 0) => iso.tube(...o, z * U, r * U, len * U, rot + turn);
  const parts = [
    ...[-21, 21].map((d) => tube(off(0, d), 4, 3.5, 34)),
    box(off(0), 5, 34, 56, 5, 7, "z"),
    box(off(0), 10, 9, 9, 18, 3, "z"),
    ...byDepth([box(off(1), 28, 42, 20, 22, 5, "d"), tube(off(28), 39, 7.5, 14), box(off(37.5), 29, 5, 24, 20, 4, "f", "glass"), box(off(-12, -13.5), 40, 14, 6, 7, 2.5, "d")]),
    ...byDepth([tube(off(-9), 60, 10, 8, Math.PI / 2), tube(off(11), 59, 9, 8, Math.PI / 2)]),
  ];
  return <g><path className="rs-shadow" d={iso.disc(x, y, 36)} />{parts.map((q, i) => <Faces key={i} faces={q.faces} />)}</g>;
}

function Slate({ iso, up }: { iso: Iso; up: number }) {
  const x = -128, y = 172, rot = rad(112), w = 50, h = 32;
  const f = [Math.cos(rot), Math.sin(rot)], s = [-f[1], f[0]];
  const face = (d: number, z: number): Pt => iso.at(x + U * (1.6 * f[0] + d * s[0]), y + U * (1.6 * f[1] + d * s[1]), z * U);
  // A point on the stick: d along it from the hinge, n across it.
  const stick = (d: number, n: number, turn: number, z0: number) => face(w / 2 - (d * Math.cos(turn) - n * Math.sin(turn)), z0 + d * Math.sin(turn) + n * Math.cos(turn));
  const stripes = (turn: number, z0: number, lean: number) => [0, 1, 2, 3].map((i) => { const d = 5 + i * 12; return poly([stick(d, 0, turn, z0), stick(d + 6, 0, turn, z0), stick(d + 6 + lean, 6, turn, z0), stick(d + lean, 6, turn, z0)]); });
  const phi = up * rad(30);
  return (
    <g>
      <Faces faces={iso.box(x, y, 0, 3 * U, w * U, (h + 6) * U, rot, 4, "f").faces} />
      <path className="rs-clap__rule" d={line([face(-w / 2 + 6, 12), face(w / 2 - 6, 12)]) + line([face(-w / 2 + 6, 22), face(w / 2 - 6, 22)])} />
      {stripes(0, h, 4).map((d, i) => <path key={i} className="rs-clap__stripe" d={d} />)}
      <path className="rs-clap__stick" d={poly([stick(0, 0, phi, h + 6.5), stick(w, 0, phi, h + 6.5), stick(w, 6, phi, h + 6.5), stick(0, 6, phi, h + 6.5)])} />
      {stripes(phi, h + 6.5, -4).map((d, i) => <path key={i} className="rs-clap__stripe" d={d} />)}
    </g>
  );
}

function props({ iso, mon }: Geo) {
  const grid: string[] = [];
  for (let x = FLOOR.x0 + 59; x < FLOOR.x1; x += 59) grid.push(line([iso.at(x, FLOOR.y0), iso.at(x, FLOOR.y1)]));
  for (let y = FLOOR.y0 + 61.4; y < FLOOR.y1 - 1; y += 61.4) grid.push(line([iso.at(FLOOR.x0, y), iso.at(FLOOR.x1, y)]));
  const ties: string[] = [];
  for (let d = 206; d >= 154; d -= 2.6) ties.push(line([RAIL.r - 15, RAIL.r + 15].map((r) => iso.at(RAIL.cx + r * Math.cos(rad(d)), r * Math.sin(rad(d))))));
  const { x0, x1, y0, y1, t } = FLOOR;
  const deck = iso.box((x0 + x1) / 2, (y0 + y1) / 2, -t, x1 - x0, y1 - y0, t, 0, 22, "z").faces;
  const softbox = (x: number, y: number) => {
    const rot = Math.atan2(-y, -x);
    return {
      feet: [0, 2.1, 4.2].map((n) => line([iso.at(x, y, 18), iso.at(x + 20 * Math.cos(rot + 1 + n), y + 20 * Math.sin(rot + 1 + n))])).join(""),
      pole: iso.box(x, y, 0, 3.6, 3.6, 92, rot, 1.8),
      head: iso.box(x + 4 * Math.cos(rot), y + 4 * Math.sin(rot), 84, 14, 66, 52, rot, 9, "f", "lamp"),
      face: iso.at(x + 11 * Math.cos(rot), y + 11 * Math.sin(rot), 110),
      spill: iso.disc(x * 0.62, y * 0.62, 150),
    };
  };
  return {
    top: deck.find((f) => f.id === "cap")!.d,
    edge: deck.find((f) => f.id === "edge")!.d,
    // Its two sides have a colour each; round the corner one becomes the other.
    sides: deck.filter((f) => f.id[0] === "s").map((f) => ({ id: f.id, d: f.d, c: `color-mix(in srgb, var(--rs-floor-l), var(--rs-floor-r) ${Math.round((100 * Math.abs(f.n![1])) / (Math.abs(f.n![0]) + Math.abs(f.n![1])))}%)` })),
    pool: iso.disc(0, 0, 212),
    grid: grid.join(""), ties: ties.join(""),
    rails: [RAIL.r - 10, RAIL.r + 10].map((r) => iso.arc(RAIL.cx, 0, r, rad(207), rad(153))).join(""),
    lamps: [softbox(254, -132), softbox(254, 34)],
    foot: iso.disc(0, mon - 9, 42),
    pole: iso.box(0, mon - 9, 0, 7, 7, MON.z, 0, 3.5),
    panel: iso.box(0, mon - 9, MON.z - 8, MON.w + 16, 17, MON.h + 16, 0, 13, "d"),
  };
}

/** What moves and is drawn, not placed: the camera and the slate. The scrub sets it through a handle. */
function Rig({ iso, p, handle }: { iso: Iso; p: number; handle?: Ref<(p: number) => void> }) {
  const [r, setR] = useState(() => rigOf(p));
  useImperativeHandle(handle, () => (q: number) => { const n = rigOf(q); setR((old) => (old.cam === n.cam && old.clap === n.clap ? old : n)); }, []);
  return <><Slate iso={iso} up={r.clap} /><Camera iso={iso} t={r.cam} /></>;
}

type Handles = { rig?: Ref<(p: number) => void>; cue?: Ref<(p: number) => void>; onReady?: () => void };

/** The stage, held at p. With the handles the caller scrubs it afterwards. It is drawn at one size and
    scaled to its column; until it has been measured it is not shown. */
export function ShootStage({ p = 0, site, page, ...h }: { p?: number; site: Site; page: Page } & Handles) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ layout: Layout; scale: number }>({ layout: "wide", scale: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const small = window.matchMedia("(max-width: 783.98px)"); // the same line as in shoot.css
    const measure = () => {
      const layout: Layout = small.matches ? "compact" : "wide";
      const scale = el.clientWidth / GEO[layout].W;
      setFit((old) => (old.layout === layout && old.scale === scale ? old : { layout, scale }));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    small.addEventListener("change", measure);
    return () => { seen.disconnect(); small.removeEventListener("change", measure); };
  }, []);
  const g = GEO[fit.layout];
  return (
    <div ref={box} className="rs-stage" data-layout={fit.layout} data-on={fit.scale > 0 || undefined}>
      <div className="rs-canvas" style={{ width: g.W, height: g.H, transform: `scale(${fit.scale || 1})` }}>
        <Scene key={fit.layout} p={p} layout={fit.layout} site={site} page={page} {...h} />
      </div>
    </div>
  );
}

const SVG = { className: "rs-svg", width: 1, height: 1, "aria-hidden": true } as const;

function Scene({ p, layout, site, page, rig, cue, onReady }: { p: number; layout: Layout; site: Site; page: Page } & Handles) {
  const id = useId();
  const g = GEO[layout];
  const { iso } = g;
  const P = useMemo(() => pose(p, g), [p, g]);
  const set = useMemo(() => props(g), [g]);
  const [now, setNow] = useState(() => cueOf(p));
  useImperativeHandle(cue, () => (q: number) => { const n = cueOf(q); setNow((old) => (old.head === n.head && old.rec === n.rec && old.look === n.look && old.lamps === n.lamps ? old : n)); }, []);
  useLayoutEffect(() => { onReady?.(); }, [layout, onReady]);

  const k = (key: string, extra?: CSSProperties) => ({ "data-k": key, style: { transform: P[key]?.tf, opacity: P[key]?.o, ...extra } });
  const lie = (x: number, y: number, z = 0): CSSProperties => ({ transform: css(iso.floor(x, y, z)) });
  const image = page.preview?.image ?? null;
  const twoLines = layout === "compact" || site.shown.length > 21;
  const slots = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((n) => Y.page + n * PITCH);

  return (
    <div className="rs-world" data-look={now.look} data-lamps={now.lamps || undefined} {...k("world")}>
      {/* The studio floor, its light and the track */}
      <svg {...SVG}>
        <defs>
          <radialGradient id={`rs-pool-${id}`}><stop offset="0" className="rs-pool__in" /><stop offset="1" className="rs-pool__out" /></radialGradient>
          <radialGradient id={`rs-glow-${id}`}><stop offset="0" className="rs-beam" stopOpacity="0.55" /><stop offset="0.35" className="rs-beam" stopOpacity="0.2" /><stop offset="0.7" className="rs-beam" stopOpacity="0.05" /><stop offset="1" className="rs-beam" stopOpacity="0" /></radialGradient>
        </defs>
        {set.sides.map((f) => <path key={f.id} d={f.d} style={{ fill: f.c, stroke: f.c }} />)}
        <path className="rs-floor" d={set.top} />
        <path className="rs-floor__edge" d={set.edge} />
        <path className="rs-grid" d={set.grid} />
        <path d={set.pool} fill={`url(#rs-pool-${id})`} />
        {set.lamps.map((l, i) => <path key={i} className="rs-glow rs-glow--floor" d={l.spill} fill={`url(#rs-glow-${id})`} />)}
        <path className="rs-ties" d={set.ties} />
        <path className="rs-rails" d={set.rails} />
      </svg>

      {/* The film, running through the set; the length on the set takes the set's light */}
      {FILM.map(([y0, y1], i) => (
        <div key={y0} className={i === 1 ? "rs-film rs-film--lit" : "rs-film"} style={{ ...lie(-240, y0), width: 480, height: y1 - y0 }}><span className="rs-holes" /><span className="rs-holes rs-holes--far" /></div>
      ))}
      {slots.map((y) => <span key={y} className="rs-slot" style={{ ...lie(-FW / 2, y), width: FW, height: FH }} />)}
      <div className="rs-slate" {...k("slate", { ...lie(-FW / 2 + 18, g.final + PITCH + 16), width: FW - 36 })}>
        <span className="rs-slate__size"><span {...k("roll")}><span>960 × 540 · 30 fps</span><span>1920 × 1080 · 60 fps</span></span></span>
        <span className="rs-slate__file" {...k("file")}>{fileFor(page.site)}</span>
      </div>

      {/* The page: the visitor's site, on the film. Its share picture when it has one, or its title. */}
      <div className="rs-pg" data-image={image ? "" : undefined} {...k("page", { width: FW, height: FH })}>
        <span className="rs-pg__sheet" />
        <Front page={page} />
        <span className="rs-pg__dim" />
        <span className="rs-band" {...k("band", { width: FW })} />
        {[0, 1, 2].map((i) => <span key={i} className={`rs-mark rs-mark--${i}`} {...k(`mark${i}`)}><b>{i + 1}</b></span>)}
      </div>

      <div className="rs-term" style={{ ...lie(-FW / 2, Y.term, 12), width: FW, height: FH }}>
        <div className="rs-term__bar"><i /><i /><i /></div>
        <p><span className="rs-term__path">~ </span><span className="rs-term__sigil">❯ </span>npx cineshot{!twoLines && <> {site.shown}<i className="rs-caret" /></>}</p>
        {twoLines && <p className="rs-term__more"><span>{site.shown}</span><i className="rs-caret" /></p>}
      </div>

      {/* The lights, the camera, the slate, and the monitor's body */}
      <svg {...SVG}>
        {set.lamps.map((l, i) => (
          <g key={i} className="rs-lamp">
            <circle className="rs-glow" cx={l.face[0]} cy={l.face[1]} r={135 * iso.scale} fill={`url(#rs-glow-${id})`} />
            <path className="rs-feet" d={l.feet} /><Faces faces={l.pole.faces} /><Faces faces={l.head.faces} />
            <circle className="rs-glow rs-glow--near" cx={l.face[0]} cy={l.face[1]} r={86 * iso.scale} fill={`url(#rs-glow-${id})`} />
          </g>
        ))}
        <Rig iso={iso} p={p} handle={rig} />
        <g className="rs-monitor"><path className="rs-monitor__foot" d={set.foot} /><Faces faces={set.pole.faces} /><Faces faces={set.panel.faces} /></g>
      </svg>
      <div className="rs-mon" style={{ transform: css(iso.wall(MON.x, g.mon, MON.z + MON.h)), width: MON.w, height: MON.h }}>
        <p className="rs-mon__head">{now.head}<i data-on={now.rec || undefined} /></p>
        {TAKES.map((t, i) => {
          const c = cell(i);
          return <span key={t.name} className="rs-cell" style={{ left: c.u, top: c.v, width: CELL.w }}><i style={{ height: CELL.h }} /><b {...k(`name${i}`)}>{t.label}</b></span>;
        })}
        <span className="rs-note" style={{ left: cell(5).u, top: cell(5).v, height: CELL.h }}><b>5 drafts</b><span>960 × 540</span><span>30 fps</span></span>
      </div>

      {TAKES.map((t, i) => i !== PICK && <Take key={t.name} name={t.name} image={image} rest={k(`take${i}`, { width: FW, height: FH })} />)}
      <Take name={TAKES[PICK].name} image={image} rest={k(`take${PICK}`, { width: FW, height: FH })} ring={k("ring")} slab={k("slab")} full={<div className="rs-pg rs-full" data-image={image ? "" : undefined} {...k("full")}><span className="rs-pg__sheet" /><Front page={page} /></div>} />
      <svg className="rs-cursor" {...k("cursor")} width="22" height="28" viewBox="0 0 22 28" aria-hidden><path d="M2 2v19.5l5-4.6 3.3 7.6 3.7-1.6-3.2-7.4h7z" /></svg>
    </div>
  );
}

/** What is on the page: the site's icon, name and share picture, or a plain page with its title. */
function Front({ page }: { page: Page }) {
  const image = page.preview?.image ?? null;
  const title = page.preview?.title || (page.site.host === "your-site.com" ? "Your site" : page.site.host);
  return (
    <div key={`${page.site.href}${image}`} className="rs-pg__in">
      {image ? (
        <>
          <div className="rs-pg__bar">{page.preview?.icon && <img src={page.preview.icon} alt="" referrerPolicy="no-referrer" />}<span>{page.site.host}</span></div>
          <span className="rs-pg__shot"><img src={image} alt="" referrerPolicy="no-referrer" /></span>
        </>
      ) : (
        <>
          <div className="rs-pg__nav"><Bar w={40} h={9} tone="c" /><i /><Bar w={28} h={8} tone="a" /><Bar w={28} h={8} tone="a" /></div>
          <div className="rs-pg__title" data-long={title.length > 11 || undefined}><span>{title}</span></div>
          <div className="rs-pg__lines"><Bar w={188} h={8} tone="b" /><Bar w={132} h={8} tone="b" /></div>
          <span className="rs-pg__btn">Start</span>
          <span className="rs-pg__art" />
        </>
      )}
    </div>
  );
}

// A take: the same page on another stage, seen by another camera.
type Placed = { "data-k": string; style: CSSProperties };
function Take({ name, image, rest, ring, slab, full }: { name: string; image: string | null; rest: Placed; ring?: Placed; slab?: Placed; full?: ReactNode }) {
  return (
    <div className="rs-take" data-style={name} data-image={image ? "" : undefined} {...rest}>
      <span className="rs-take__slab" data-k={slab?.["data-k"]} style={slab && { opacity: slab.style.opacity }}>{image ? <img src={image} alt="" referrerPolicy="no-referrer" /> : <><i /><i /><i /></>}</span>
      {full}
      {ring && <span className="rs-take__ring" {...ring} />}
    </div>
  );
}

const Bar = ({ w, h, tone }: { w: number; h: number; tone: "a" | "b" | "c" }) => <span className={`rs-bar rs-bar--${tone}`} style={{ width: w, height: h }} />;
