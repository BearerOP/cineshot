// The set's sounds: a lamp striking, the slate, a take landing. Each is a few milliseconds of noise and
// a falling tone, made here, so there is nothing to download. A browser allows no sound before the
// visitor has pressed or typed something, so until then the scene is silent. The choice is remembered.
import { useSyncExternalStore } from "react";

export type SoundName = "key" | "slide" | "lamps" | "off" | "mark" | "clap" | "land" | "press" | "final";
const KEY = "cineshot-sound";
const LEVEL = 0.22;

type Out = { ctx: BaseAudioContext; to: AudioNode; noise: AudioBuffer };
type Burst = { at?: number; f: number; f2?: number; ms: number; gain: number; rise?: number };

function shape({ ctx, to }: Out, source: AudioScheduledSourceNode, last: AudioNode, t: number, { ms, gain, rise = 1.5 }: Burst) {
  const g = ctx.createGain(), end = t + (rise + ms) / 1000;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + rise / 1000);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  last.connect(g).connect(to);
  source.start(t);
  source.stop(end + 0.01);
}
/** Noise through a band: wood, cloth, a switch. */
function hiss(o: Out, t0: number, b: Burst & { q?: number; type?: BiquadFilterType }) {
  const t = t0 + (b.at ?? 0) / 1000, s = o.ctx.createBufferSource(), f = o.ctx.createBiquadFilter();
  s.buffer = o.noise; s.loop = true; s.loopStart = 0;
  f.type = b.type ?? "bandpass"; f.Q.value = b.q ?? 1;
  f.frequency.setValueAtTime(b.f, t);
  if (b.f2) f.frequency.exponentialRampToValueAtTime(b.f2, t + ((b.rise ?? 1.5) + b.ms) / 1000);
  s.connect(f);
  shape(o, s, f, t, b);
}
/** A tone that falls: the body of a knock. */
function knock(o: Out, t0: number, b: Burst & { type?: OscillatorType }) {
  const t = t0 + (b.at ?? 0) / 1000, s = o.ctx.createOscillator();
  s.type = b.type ?? "sine";
  s.frequency.setValueAtTime(b.f, t);
  if (b.f2) s.frequency.exponentialRampToValueAtTime(b.f2, t + b.ms / 1000);
  shape(o, s, s, t, b);
}

/** Draws one sound into `o` at time t. `n` counts repeats, so a row of them climbs instead of stuttering. */
export function sound(o: Out, t: number, name: SoundName, n = 0) {
  const vary = 1 + (Math.random() - 0.5) * 0.12;
  switch (name) {
    case "key": hiss(o, t, { f: 2600 * vary, q: 1.4, ms: 16, gain: 0.5 }); knock(o, t, { f: 420 * vary, f2: 260, ms: 18, gain: 0.12 }); break;
    case "slide": hiss(o, t, { type: "lowpass", f: 420, f2: 1100, rise: 180, ms: 320, gain: 0.7 }); break;
    case "lamps": for (const at of [0, 140]) { hiss(o, t, { at, f: 1500, q: 2, ms: 22, gain: 0.8 }); knock(o, t, { at, f: 150, f2: 70, ms: 90, gain: 0.55 }); knock(o, t, { at: at + 6, f: 2350, ms: 130, gain: 0.025 }); } break;
    case "off": for (const at of [0, 90]) { hiss(o, t, { at, f: 1100, q: 2, ms: 16, gain: 0.35 }); knock(o, t, { at, f: 120, f2: 65, ms: 60, gain: 0.25 }); } break;
    case "mark": knock(o, t, { f: 980 * (1 + n * 0.125), ms: 55, gain: 0.16 }); hiss(o, t, { f: 3800, q: 1, ms: 8, gain: 0.14 }); break;
    case "clap": hiss(o, t, { f: 1500 * vary, q: 0.8, ms: 42, gain: 1 }); hiss(o, t, { at: 11, f: 2300, q: 1, ms: 26, gain: 0.35 }); knock(o, t, { type: "triangle", f: 560 * vary, f2: 330, ms: 48, gain: 0.35 }); break;
    case "land": knock(o, t, { f: 390 * (1 + n * 0.06), f2: 290 * (1 + n * 0.06), ms: 70, gain: 0.3 }); hiss(o, t, { f: 2500, ms: 10, gain: 0.16 }); break;
    case "press": hiss(o, t, { f: 2900, q: 1.5, ms: 11, gain: 0.55 }); hiss(o, t, { at: 75, f: 3500, q: 1.5, ms: 8, gain: 0.28 }); break;
    case "final": knock(o, t, { f: 125, f2: 58, ms: 170, gain: 0.7 }); hiss(o, t, { type: "lowpass", f: 800, f2: 260, ms: 110, gain: 0.4 }); break;
  }
}
export function noiseFor(ctx: BaseAudioContext) {
  const b = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// ---- The one player ----
let out: Out | null = null, ctx: AudioContext | null = null;
let armed = false, on = true, last = 0;
const heard = new Set<() => void>();

const wake = () => {
  if (!on || typeof AudioContext === "undefined") return;
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    const level = ctx.createGain();
    level.gain.value = LEVEL;
    level.connect(ctx.destination);
    out = { ctx, to: level, noise: noiseFor(ctx) };
  }
  if (ctx.state !== "running") void ctx.resume();
};

/** Lets the scene be heard while it is on the page, from the first press or key. Returns the undo. */
export function arm() {
  try { on = localStorage.getItem(KEY) !== "off"; } catch { /* private window: on, and not remembered */ }
  heard.forEach((f) => f());
  armed = true;
  window.addEventListener("pointerdown", wake, true);
  window.addEventListener("keydown", wake, true);
  return () => { armed = false; window.removeEventListener("pointerdown", wake, true); window.removeEventListener("keydown", wake, true); };
}

export function play(name: SoundName, n = 0) {
  if (!armed || !on || !out || ctx?.state !== "running" || document.hidden) return;
  const now = performance.now();
  if (now - last < 40) return; // a fast scroll passes many beats at once: it should not rattle
  last = now;
  sound(out, out.ctx.currentTime + 0.004, name, n);
}

export function useSound() {
  const state = useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => on, () => true);
  const toggle = () => {
    on = !on;
    try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* not remembered */ }
    heard.forEach((f) => f());
    if (on) { wake(); setTimeout(() => play("press"), 60); }
  };
  return [state, toggle] as const;
}
