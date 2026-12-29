// The projection both halves of this scene share. A floor plane, a wall and an SVG solid are all
// built from one pair of axes, so the film strip (HTML on the floor) and the set (SVG) line up.
//
// The world: x runs across the strip, y along it, z straight up; (0, 0) is the middle of the set.
// Everything comes back in stage pixels around that point. Wide is true isometric (the floor turned
// 45 degrees); the phone turns it 12, so the strip runs down the screen instead of across it.
export type Pt = readonly [number, number];
type V3 = readonly [number, number, number];
export type Mat = readonly [number, number, number, number, number, number];
export type Face = { id: string; d: string; l: number; kind?: string; n?: V3 }; // n: the way it faces
export type Part = { depth: number; faces: Face[] };

const SZ = 0.8165, TILT = 0.57735; // the 54.7 degree tilt: one unit of height, and of depth, on screen
const LIGHT: V3 = [-0.4985, 0.1196, 0.8586]; // from above, a little from the left
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lit = (n: V3) => Math.min(1, 0.16 + 0.84 * Math.max(0, dot(n, LIGHT)));
const r1 = (n: number) => Math.round(n * 10) / 10;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

export const poly = (pts: Pt[]) => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}Z`;
export const line = (pts: Pt[]) => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}`;
export const css = (m: Mat) => `matrix(${m.map(r4).join(", ")})`;
export const between = (a: Mat, b: Mat, t: number) => a.map((n, i) => n + (b[i] - n) * t) as unknown as Mat;

function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((m, n) => m[0] - n[0] || m[1] - n[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => { const out: Pt[] = []; for (const q of list) { while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
  return [...half(p), ...half(p.reverse())];
}

export type Iso = ReturnType<typeof makeIso>;
export function makeIso(turn: number, s: number) {
  const t = (turn * Math.PI) / 180;
  const ax: Pt = [s * Math.cos(t), -s * Math.sin(t) * TILT];
  const ay: Pt = [s * Math.sin(t), s * Math.cos(t) * TILT];
  const h = s * SZ;
  const view: V3 = [-Math.sin(t) * SZ, Math.cos(t) * SZ, TILT]; // towards the viewer
  const at = (x: number, y: number, z = 0): Pt => [ax[0] * x + ay[0] * y, ax[1] * x + ay[1] * y - h * z];

  /** Lays an HTML box on the floor, its width along x and its height along y, drawn `k` times its size. */
  const floor = (x: number, y: number, z = 0, k = 1): Mat => [ax[0] * k, ax[1] * k, ay[0] * k, ay[1] * k, ...at(x, y, z)];
  /** Stands an HTML box up across the strip: its width along x, its top at z. */
  const wall = (x: number, y: number, z: number, k = 1): Mat => [ax[0] * k, ax[1] * k, 0, h * k, ...at(x, y, z)];

  /** A rounded rectangle pushed along an axis: `e` is that axis, `p` and `q` the rectangle's, `size` in
      the same order and `r` the radius of its corners. The corners are strips, each lit by the way it faces. */
  function solid(c: V3, e: V3, p: V3, q: V3, size: V3, r: number, front?: string): Part {
    const [le, lp, lq] = size, K = 4;
    const rr = Math.min(r, lp / 2, lq / 2), near = dot(e, view) > 0 ? 1 : -1;
    const turn = (g: number): Pt => [Math.cos(g), Math.sin(g)];
    const ring: Pt[] = [], ways: Pt[] = []; // the outline, and the way each stretch of it faces
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sp, sq], n) => {
      for (let i = 0; i <= K; i++) {
        const g = ((n + i / K) * Math.PI) / 2, w = turn(g);
        ring.push([sp * (lp / 2 - rr) + rr * w[0], sq * (lq / 2 - rr) + rr * w[1]]);
        ways.push(turn(i < K ? g + Math.PI / 4 / K : g));
      }
    });
    const put = ([u, v]: Pt, side: number) => { const m = (n: number) => c[n] + (side * le * e[n]) / 2 + u * p[n] + v * q[n]; return at(m(0), m(1), m(2)); };
    const cap = ring.map((o) => put(o, near)), far = ring.map((o) => put(o, -near));
    const faces: Face[] = [];
    ring.forEach((_, i) => {
      const j = (i + 1) % ring.length, w = ways[i], n = [0, 1, 2].map((k) => w[0] * p[k] + w[1] * q[k]) as unknown as V3;
      if (dot(n, view) > 1e-3) faces.push({ id: `s${i}`, d: poly([far[i], far[j], cap[j], cap[i]]), l: lit(n), n });
    });
    const n: V3 = [near * e[0], near * e[1], near * e[2]];
    faces.push({ id: "cap", d: poly(cap), l: lit(n), kind: near > 0 ? front : undefined, n });
    faces.push({ id: "edge", d: poly(hull([...cap, ...far])) + poly(cap), l: 0, kind: "edge" });
    return { depth: dot(c, view), faces };
  }
  /** A box standing on z0: `a` long on its own forward axis, `b` wide, `c` tall, turned `rot` about z.
      `along` is the axis its corners are not rounded on: forward, sideways or up. */
  function box(cx: number, cy: number, z0: number, a: number, b: number, c: number, rot = 0, r = 0, along: "f" | "d" | "z" = "z", front?: string): Part {
    const f: V3 = [Math.cos(rot), Math.sin(rot), 0], d: V3 = [-f[1], f[0], 0], z: V3 = [0, 0, 1], o: V3 = [cx, cy, z0 + c / 2];
    if (along === "f") return solid(o, f, d, z, [a, b, c], r, front);
    if (along === "d") return solid(o, d, f, z, [b, a, c], r, front);
    return solid(o, z, f, d, [c, a, b], r, front);
  }
  /** A tube lying level: radius r, `len` long on the axis turned `rot` about z. */
  function tube(cx: number, cy: number, cz: number, r: number, len: number, rot: number): Part {
    const a: V3 = [Math.cos(rot), Math.sin(rot), 0];
    const ring = (sign: number) => Array.from({ length: 20 }, (_, i) => {
      const q = (i / 20) * Math.PI * 2;
      return at(cx + (sign * len * a[0]) / 2 - r * Math.cos(q) * a[1], cy + (sign * len * a[1]) / 2 + r * Math.cos(q) * a[0], cz + r * Math.sin(q));
    });
    const near = dot(a, view) > 0 ? 1 : -1;
    const cap = ring(near);
    return { depth: dot([cx, cy, cz], view), faces: [{ id: "side", d: poly(hull([...cap, ...ring(-near)])), l: 0.42 }, { id: "cap", d: poly(cap), l: lit([near * a[0], near * a[1], 0]) }] };
  }
  const round = (cx: number, cy: number, r: number, a0: number, a1: number) => Array.from({ length: 41 }, (_, i) => { const q = a0 + ((a1 - a0) * i) / 40; return at(cx + r * Math.cos(q), cy + r * Math.sin(q)); });
  const disc = (cx: number, cy: number, r: number) => poly(round(cx, cy, r, 0, Math.PI * 2));
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => line(round(cx, cy, r, a0, a1));
  return { at, floor, wall, box, tube, disc, arc, scale: s };
}
