// The wireframe reveal, part two: draw what reveal-scan.js read. Runs in the compositor page, after lens.js.
//
//   window.__reveal.build(geometry)   once, when the reveal shot starts
//   window.__reveal.at(state)         every frame of the scene, after __cine.frame(state)
//
// Three beats, all a pure function of state.reveal.t:
//   0 … draw            the wireframe draws itself in reading order; the UI and its slab are not there
//   draw … draw + lift  the pieces rise out of the drawing as dense glass, hover and land one after another;
//                       over the last 40% the finished UI comes in under them and the drawing goes
//   … len               the real UI holds; nothing of the reveal is left on screen
//
// The drawing is not laid on the plane as an element: every point is put through the frame's camera matrix
// and stroked in the frame's own pixels, so a line is one pixel wide however far back the camera tips.
// The glass faces are elements with their own matrix (the camera's, moved to the piece's place and height),
// so a piece that has landed lies exactly on the UI's own picture of it.
// The UI itself is only ever faded with `opacity` on its canvases: a clip, mask, filter or wrapper there
// makes Chrome redraw them at the plane's coarse scale, and every close-up after it would go soft.
(() => {
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const smooth = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };
  const outCubic = (v) => 1 - Math.pow(1 - clamp(v), 3);
  const inOut = (v) => { const x = clamp(v); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const span = (t, from, len) => clamp((t - from) / len);

  const RISE = 50;        // UI px a piece hovers above the plane
  const RISE_LEN = 0.3;   // s to rise
  const LAND_LEN = 0.46;  // s to come down
  const PAGE_SHARE = 0.4; // the UI comes in over this last share of the lift
  const LAND_LEAD = 0.22; // s before the end of the lift that the last piece is down: it must not hover over its own copy in the page
  const MELT = 0.16;      // s the landed glass takes to go, once the UI is in

  let G = null; // everything build() made

  const roundRect = (x, y, w, h, r, per = 6) => {
    const pts = [];
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (r < 0.5) return [x, y, x + w, y, x + w, y + h, x, y + h];
    const corner = (cx, cy, a0) => { for (let i = 0; i <= per; i++) { const a = a0 + (Math.PI / 2) * (i / per); pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
    corner(x + r, y + r, Math.PI);
    corner(x + w - r, y + r, -Math.PI / 2);
    corner(x + w - r, y + h - r, 0);
    corner(x + r, y + h - r, Math.PI / 2);
    return pts;
  };
  const circle = (cx, cy, r, n = 28) => { const pts = []; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.PI * 2 * i) / n; pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } return pts; };
  const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const mix = (c, to, k) => [c[0] + (to - c[0]) * k, c[1] + (to - c[1]) * k, c[2] + (to - c[2]) * k];
  const css = (c, a = 1) => `rgb(${c[0].toFixed(0)} ${c[1].toFixed(0)} ${c[2].toFixed(0)} / ${a.toFixed(3)})`;
  const KIND = { button: "BUTTON", a: "LINK", input: "FIELD", textarea: "FIELD", select: "SELECT", svg: "FIGURE", img: "IMAGE", canvas: "CANVAS", video: "VIDEO", switch: "SWITCH", tab: "TAB", checkbox: "CHECK", slider: "SLIDER" };

  // Put back everything this file touches on the plane.
  function restore() {
    for (const c of G.pictures) c.style.opacity = "";
    if (G.light) G.light.style.opacity = "";
    G.plane.style.boxShadow = G.inlineShadow;
  }

  function clear() {
    if (!G) return;
    G.cv.remove();
    for (const p of G.pieces) p.face.remove();
    restore();
    G = null;
  }

  function build(geo) {
    clear();
    const plane = window.__plane;
    if (!geo || !geo.root || !plane) return;
    const dark = !!geo.dark;
    const root = { ...geo.root };
    if (root.page) root.r = parseFloat(getComputedStyle(plane).borderTopLeftRadius) || 0;

    // The drawing's own layer: above the plane, under the lens's blur layers, so depth of field falls on it too.
    const cv = document.createElement("canvas");
    cv.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;display:none";
    plane.after(cv);

    // Reading order: down the UI first, a little across.
    const key = (x, y) => clamp(((y - root.y) / root.h) * 0.82 + ((x - root.x) / root.w) * 0.18);
    const items = (geo.items || []).map((it) => {
      if (it.k === "box") return { k: "line", pts: roundRect(it.x, it.y, it.w, it.h, it.r), closed: true, key: key(it.x, it.y), big: it.w * it.h > root.w * root.h * 0.08 };
      if (it.k === "ring") return { k: "line", pts: circle(it.cx, it.cy, it.r), closed: true, key: key(it.cx - it.r, it.cy - it.r) };
      if (it.k === "path") return { k: "line", pts: it.pts, closed: !!it.closed, key: key(it.pts[0], it.pts[1]) };
      if (it.k === "bar") return { k: "fill", x: it.x, y: it.y, w: it.w, h: it.h, key: key(it.x, it.y), bar: true };
      return { k: "fill", x: it.x, y: it.y - it.h / 2, w: it.w, h: it.h, key: key(it.x, it.y) };
    }).sort((a, b) => a.key - b.key);

    // Faces later in reading order are nearer the camera: they paint over the ones behind.
    let last = cv;
    const pieces = (geo.pieces || []).slice(0, 7).map((p) => {
      const face = document.createElement("canvas");
      face.style.cssText = `position:absolute;left:0;top:0;width:${p.w}px;height:${p.h}px;transform-origin:0 0;pointer-events:none;display:none`;
      last.after(face);
      last = face;
      const own = p.bg && p.bg[3] >= 0.5 ? p.bg : null;
      const base = (own || p.under || (dark ? [22, 22, 24, 1] : [255, 255, 255, 1])).slice(0, 3);
      const l = lum(base);
      // The wall is the piece's own colour: a shade deeper, or a little lighter when the piece is near black.
      const wall = l < 0.12 ? mix(base, 255, 0.13) : mix(base, 0, l > 0.7 ? 0.13 : 0.26);
      // A picture with no body of its own rises as a tile: give the tile corners.
      const r = !own && !p.border && p.r < 4 ? Math.min(18, Math.min(p.w, p.h) * 0.12) : p.r;
      return {
        ...p, r, face, ctx: face.getContext("2d"), base, wall, light: l > 0.55,
        outline: roundRect(p.x, p.y, p.w, p.h, r, 8),
        thick: p.h <= 48 ? 14 : 18,
      };
    });

    const [ctxPic, detPic] = plane.querySelectorAll("canvas");
    G = {
      geo, dark, root, cv, pen: cv.getContext("2d"), items, pieces, plane,
      pictures: [ctxPic, detPic].filter(Boolean),
      light: [...plane.children].find((n) => n.tagName === "DIV") || null,
      inlineShadow: plane.style.boxShadow,
      shadow: getComputedStyle(plane).boxShadow,
      rootPts: roundRect(root.x, root.y, root.w, root.h, root.r, 10),
      ink: dark ? [255, 255, 255] : [26, 30, 42],
      name: (geo.name || "UI").toUpperCase(),
    };
  }

  function at(state) {
    if (!G) return;
    const rv = state && state.reveal;
    const m = window.__m && window.__m.full;
    if (!rv || state.card || !m) {
      G.cv.style.display = "none";
      for (const p of G.pieces) p.face.style.display = "none";
      restore();
      return;
    }
    const { cv, pen, root, dark, ink } = G;
    const W = window.innerWidth, H = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const k = W / 1920;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    cv.style.display = "block";
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, W, H);

    const t = rv.t;
    const D = Math.max(0.2, rv.draw ?? rv.len * 0.5);
    const L = Math.max(0.4, rv.lift ?? rv.len * 0.36);
    const u = clamp(t / D);
    const mag = state.cam.mag;

    // --- the UI and its slab: absent while the drawing is made, in over the end of the lift ---
    const page = smooth(span(t, D + L * (1 - PAGE_SHARE), L * PAGE_SHARE));
    const wire = 1 - smooth(span(t, D + L * (1 - PAGE_SHARE), L * PAGE_SHARE * 0.9));
    for (const c of G.pictures) c.style.opacity = page >= 1 ? "" : page.toFixed(4);
    if (G.light) G.light.style.opacity = page >= 1 ? "" : page.toFixed(4);
    if (page >= 1 || !G.shadow || G.shadow === "none") G.plane.style.boxShadow = G.inlineShadow;
    else G.plane.style.boxShadow = page <= 0 ? "none" : G.shadow.replace(/rgba?\(([^)]+)\)/g, (all, body) => {
      const c = body.split(/[\s,\/]+/).filter(Boolean).map(Number);
      return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${((c[3] ?? 1) * page).toFixed(4)})`;
    });

    // --- the camera, as plain numbers ---
    const P = (x, y, z = 0) => {
      const w = m.m14 * x + m.m24 * y + m.m34 * z + m.m44;
      return [(m.m11 * x + m.m21 * y + m.m31 * z + m.m41) / w, (m.m12 * x + m.m22 * y + m.m32 * z + m.m42) / w, w];
    };
    const cx = root.x + root.w / 2, cy = root.y + root.h / 2;
    const c0 = P(cx, cy), c1 = P(cx + 1, cy);
    const s = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) || 1; // screen px per UI px, across, at the middle
    const col = (a) => css(ink, a);

    // A polyline in UI px, stroked up to a share of its length on screen.
    const stroke = (pts, closed, share, width, alpha, z = 0) => {
      if (share <= 0 || alpha <= 0.003) return;
      const xs = [], ys = [];
      const n = pts.length / 2;
      for (let i = 0; i < n; i++) { const p = P(pts[i * 2], pts[i * 2 + 1], z); if (p[2] < 0.05) return; xs.push(p[0]); ys.push(p[1]); }
      if (closed) { xs.push(xs[0]); ys.push(ys[0]); }
      pen.beginPath();
      pen.moveTo(xs[0], ys[0]);
      if (share >= 1) { for (let i = 1; i < xs.length; i++) pen.lineTo(xs[i], ys[i]); if (closed) pen.closePath(); }
      else {
        let total = 0;
        for (let i = 1; i < xs.length; i++) total += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
        let left = total * share;
        for (let i = 1; i < xs.length && left > 0; i++) {
          const d = Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
          if (d <= left) pen.lineTo(xs[i], ys[i]);
          else { const f = left / (d || 1); pen.lineTo(xs[i - 1] + (xs[i] - xs[i - 1]) * f, ys[i - 1] + (ys[i] - ys[i - 1]) * f); }
          left -= d;
        }
      }
      pen.lineWidth = width * k;
      pen.strokeStyle = col(alpha);
      pen.stroke();
    };
    const quad = (x, y, w, h, alpha) => {
      if (w <= 0 || alpha <= 0.003) return;
      const a = P(x, y), b = P(x + w, y), c = P(x + w, y + h), d = P(x, y + h);
      pen.beginPath();
      pen.moveTo(a[0], a[1]); pen.lineTo(b[0], b[1]); pen.lineTo(c[0], c[1]); pen.lineTo(d[0], d[1]);
      pen.closePath();
      pen.fillStyle = col(alpha);
      pen.fill();
    };
    // Words that lie on the floor: the camera's own slant at that point, as an affine frame.
    const label = (text, x, y, px, alpha, align = "left", shown = 1) => {
      if (alpha <= 0.003 || shown <= 0) return;
      const o = P(x, y), ax = P(x + 1, y), ay = P(x, y + 1);
      if (o[2] < 0.05) return;
      const size = (px * k) / s;
      pen.save();
      pen.transform(ax[0] - o[0], ax[1] - o[1], ay[0] - o[0], ay[1] - o[1], o[0], o[1]);
      pen.font = `500 ${size.toFixed(3)}px "Geist Mono", ui-monospace, monospace`;
      pen.letterSpacing = `${(size * 0.09).toFixed(3)}px`;
      pen.textAlign = align;
      pen.textBaseline = "middle";
      pen.fillStyle = col(alpha);
      pen.fillText(shown >= 1 ? text : text.slice(0, Math.ceil(text.length * shown)), 0, 0);
      pen.restore();
    };

    if (wire > 0.003) {
      const g = (26 * k) / s; // the marks stand this far off the UI, in UI px
      const hair = dark ? 1 : 1.05;

      // The floor: dotted lines along the UI's edges, running out of frame.
      pen.setLineDash([1.5 * k, 6.5 * k]);
      const floorA = (dark ? 0.42 : 0.36) * wire;
      const out = outCubic(span(u, 0, 0.42));
      const reach = 9000 * out;
      for (const y of [root.y, root.y + root.h]) {
        stroke([cx, y, cx - reach, y], false, 1, 1, floorA);
        stroke([cx, y, cx + reach, y], false, 1, 1, floorA);
      }
      for (const x of [root.x, root.x + root.w]) {
        // Toward the camera a line runs behind the lens: stop it short of that.
        const near = m.m24 < 0 ? (0.3 - m.m44 - m.m14 * x) / m.m24 : cy + 9000;
        stroke([x, cy, x, cy - reach], false, 1, 1, floorA * 0.8);
        stroke([x, cy, x, Math.min(cy + reach, near)], false, 1, 1, floorA * 0.8);
      }
      pen.setLineDash([]);

      // The UI's own outline, and the faintest body inside it.
      const rootShare = inOut(span(u, 0.02, 0.5));
      if (rootShare > 0) {
        pen.beginPath();
        for (let i = 0; i < G.rootPts.length; i += 2) { const p = P(G.rootPts[i], G.rootPts[i + 1]); if (i) pen.lineTo(p[0], p[1]); else pen.moveTo(p[0], p[1]); }
        pen.closePath();
        pen.fillStyle = col((dark ? 0.045 : 0.03) * wire * smooth(span(u, 0.3, 0.5)));
        pen.fill();
      }
      stroke(G.rootPts, true, rootShare, 3.2, 0.07 * wire);
      stroke(G.rootPts, true, rootShare, 1.15 * hair, 0.92 * wire);

      // Its parts, in reading order: outlines draw on, words sweep in from the left.
      for (const it of G.items) {
        const from = 0.1 + 0.6 * it.key;
        if (u <= from) continue;
        if (it.k === "line") stroke(it.pts, it.closed, inOut(span(u, from, it.big ? 0.3 : 0.24)), 0.66 * hair, (dark ? 0.78 : 0.7) * wire);
        else quad(it.x, it.y, it.w * outCubic(span(u, from, 0.18)), it.h, (it.bar ? 0.5 : dark ? 0.62 : 0.5) * wire);
      }

      // The marks round it.
      const markA = (dark ? 0.62 : 0.6) * wire;
      const tick = g * 0.2;
      const corners = smooth(span(u, 0.04, 0.16));
      for (const [x, y] of [[root.x - g, root.y - g], [root.x + root.w + g, root.y - g], [root.x + root.w + g, root.y + root.h + g], [root.x - g, root.y + root.h + g]]) {
        stroke([x - tick, y, x + tick, y], false, corners, 1, markA * 0.8);
        stroke([x, y - tick, x, y + tick], false, corners, 1, markA * 0.8);
      }
      // Width, along the top.
      const wy = root.y - g;
      const wShare = inOut(span(u, 0.3, 0.3));
      stroke([root.x, wy, root.x + root.w, wy], false, wShare, 1, markA);
      stroke([root.x, wy - tick, root.x, wy + tick], false, smooth(span(u, 0.3, 0.06)), 1, markA);
      stroke([root.x + root.w, wy - tick, root.x + root.w, wy + tick], false, smooth(span(u, 0.56, 0.06)), 1, markA);
      label(`${G.name} ${Math.round(root.w)}`, root.x, wy - g * 0.42, 10.5, markA, "left", span(u, 0.42, 0.3));
      // Height, down the left.
      const hx = root.x - g;
      stroke([hx, root.y, hx, root.y + root.h], false, inOut(span(u, 0.36, 0.3)), 1, markA);
      stroke([hx - tick, root.y, hx + tick, root.y], false, smooth(span(u, 0.36, 0.06)), 1, markA);
      stroke([hx - tick, root.y + root.h, hx + tick, root.y + root.h], false, smooth(span(u, 0.62, 0.06)), 1, markA);
      label(`HEIGHT ${Math.round(root.h)}`, hx - g * 0.4, root.y + root.h * 0.5, 10.5, markA, "right", span(u, 0.5, 0.3));
      // The count, off the top right corner.
      const nx = root.x + root.w + g * 1.5;
      const row = (15 * k) / s;
      const counts = G.geo.counts || {};
      label(`PARTS × ${counts.parts ?? G.items.length}`, nx, root.y + row * 0.5, 10.5, markA, "left", span(u, 0.5, 0.25));
      label(`WORDS ${counts.words ?? 0}  GLASS ${G.pieces.length}`, nx, root.y + row * 1.5, 9, markA * 0.62, "left", span(u, 0.58, 0.25));
      if (root.r >= 1) label(`RADIUS ${Math.round(root.r)}`, nx, root.y + row * 2.5, 9, markA * 0.62, "left", span(u, 0.66, 0.25));
      // The pieces, called out down the right side.
      let lastY = root.y + row * 4;
      for (const p of G.pieces) {
        const py = p.y + p.h / 2;
        if (py < lastY) continue;
        lastY = py + row * 1.6;
        const from = p.x + p.w + (7 * k) / s;
        const to = root.x + root.w + g * 1.3;
        const share = inOut(span(u, 0.62, 0.26));
        stroke([from, py, Math.max(from, to), py], false, share, 0.8, markA * 0.7);
        stroke(circle(from, py, (2.4 * k) / s, 10), true, smooth(span(u, 0.62, 0.08)), 0.8, markA);
        label(`${KIND[p.tag] ?? "PART"} ${Math.round(p.w)} × ${Math.round(p.h)}`, Math.max(from, to) + g * 0.3, py, 10.5, markA, "left", span(u, 0.74, 0.22));
      }
    }

    // --- the glass ---
    const n = G.pieces.length;
    const gap = n > 1 ? clamp(0.27 / (n - 1), 0.05, 0.12) : 0;
    // A lift too short for a full rise, hover and landing is played faster, not cut.
    const pace = Math.min(1, L / (RISE_LEN + LAND_LEN + 0.3 + gap * (n - 1) + LAND_LEAD));
    const fade = (dark ? 0.18 : 0.3) * pace;
    const tl = t - D;
    const melt = 1 - smooth(span(t, Math.min(D + L, rv.len - MELT - 0.02), MELT));
    const seen = [];
    G.pieces.forEach((p, i) => {
      const start = i * gap * pace;
      const landEnd = L - LAND_LEAD * pace - (n - 1 - i) * gap * pace;
      const landStart = landEnd - LAND_LEN * pace;
      const alpha = smooth(span(tl, start, fade)) * melt;
      if (alpha <= 0.003) { p.face.style.display = "none"; return; }
      const up = tl < landStart ? outCubic(span(tl, start, RISE_LEN * pace)) : 1 - inOut(span(tl, landStart, LAND_LEN * pace));
      seen.push({ p, alpha, up, z: RISE * up * mag });
    });

    // Faces: the piece's own colour, dense, with the UI's own picture of it on top.
    const res = Math.min(8, Math.max(1, Math.ceil(mag * dpr * 1.3 * 2) / 2));
    for (const { p, alpha, up, z } of seen) {
      const { face, ctx } = p;
      const cw = Math.max(2, Math.round(p.w * res)), ch = Math.max(2, Math.round(p.h * res));
      if (face.width !== cw || face.height !== ch) { face.width = cw; face.height = ch; }
      const kx = cw / p.w, ky = ch / p.h;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, cw, ch, p.r * kx);
      ctx.clip();
      ctx.fillStyle = css(p.base, 1);
      ctx.fillRect(0, 0, cw, ch);
      for (const pic of G.pictures) {
        if (pic.style.display === "none" || !pic.width) continue;
        const px = parseFloat(pic.style.left) || 0, py = parseFloat(pic.style.top) || 0, pw = parseFloat(pic.style.width) || 0;
        if (!pw) continue;
        const f = pic.width / pw;
        // The part of this picture that lies under the piece.
        const x0 = Math.max(p.x, px), y0 = Math.max(p.y, py), x1 = Math.min(p.x + p.w, px + pw), y1 = Math.min(p.y + p.h, py + pic.height / f);
        if (x1 <= x0 || y1 <= y0) continue;
        ctx.drawImage(pic, (x0 - px) * f, (y0 - py) * f, (x1 - x0) * f, (y1 - y0) * f, (x0 - p.x) * kx, (y0 - p.y) * ky, (x1 - x0) * kx, (y1 - y0) * ky);
      }
      if (up > 0.01) {
        // Light across the face while it is in the air; gone by the time it lies on the page.
        const sheen = ctx.createLinearGradient(0, 0, 0, ch);
        sheen.addColorStop(0, `rgb(255 255 255 / ${(0.1 * up).toFixed(3)})`);
        sheen.addColorStop(0.55, "rgb(255 255 255 / 0)");
        sheen.addColorStop(1, `rgb(0 0 0 / ${(0.05 * up).toFixed(3)})`);
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.restore();
      if (up > 0.01) {
        const edge = Math.max(1, kx * 0.8);
        ctx.beginPath();
        ctx.roundRect(edge / 2, edge / 2, cw - edge, ch - edge, Math.max(0, p.r * kx - edge / 2));
        ctx.lineWidth = edge;
        ctx.strokeStyle = p.light ? `rgb(0 0 0 / ${(0.1 * up).toFixed(3)})` : `rgb(255 255 255 / ${(0.16 * up).toFixed(3)})`;
        ctx.stroke();
      }
      // The wall takes its tone from what the face shows along its near edge, so a button whose colour
      // is painted by a child still gets a wall of its own colour.
      p.tone = p.wall;
      const strip = ctx.getImageData(Math.round(cw * 0.2), Math.round(ch * 0.8), Math.max(1, Math.round(cw * 0.6)), Math.max(1, Math.round(ch * 0.12))).data;
      let sr = 0, sg = 0, sb = 0, sn = 0;
      for (let q = 0; q < strip.length; q += 4 * 7) if (strip[q + 3] > 200) { sr += strip[q]; sg += strip[q + 1]; sb += strip[q + 2]; sn++; }
      if (sn > 8) {
        const mean = [sr / sn, sg / sn, sb / sn];
        const l = lum(mean);
        p.tone = l < 0.12 ? mix(mean, 255, 0.13) : mix(mean, 0, l > 0.7 ? 0.13 : 0.26);
        p.lit = l > 0.55;
      } else p.lit = p.light;
      face.style.display = "block";
      face.style.opacity = (alpha * (0.93 + 0.07 * (1 - up))).toFixed(4);
      face.style.transform = m.translate(p.x, p.y, z).toString();
    }
    // Shadows first, soft and close, on the plane under each piece.
    for (const { p, alpha, up } of seen) {
      if (up <= 0.01) continue;
      const blur = (3 + 9 * up) * k;
      pen.save();
      pen.filter = `blur(${blur.toFixed(2)}px)`;
      pen.beginPath();
      const drop = 8 * up;
      for (let i = 0; i < p.outline.length; i += 2) { const q = P(p.outline[i], p.outline[i + 1] + drop); if (i) pen.lineTo(q[0], q[1]); else pen.moveTo(q[0], q[1]); }
      pen.closePath();
      pen.fillStyle = `rgb(0 0 0 / ${(alpha * (dark ? 0.5 : 0.2) * (0.35 + 0.65 * up)).toFixed(3)})`;
      pen.fill();
      pen.restore();
    }
    // Walls: the slab's sides, hanging from the face down to the plane or to the slab's own thickness.
    for (const { p, alpha, z } of seen) {
      const depth = Math.min(p.thick * mag, z);
      if (depth < 0.4) continue;
      const pts = p.outline;
      const count = pts.length / 2;
      const top = [], foot = [];
      for (let i = 0; i < count; i++) { top.push(P(pts[i * 2], pts[i * 2 + 1], z)); foot.push(P(pts[i * 2], pts[i * 2 + 1], z - depth)); }
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        // Which way this bit of wall faces, on the plane: toward the camera is +y.
        const ex = pts[j * 2] - pts[i * 2], ey = pts[j * 2 + 1] - pts[i * 2 + 1];
        const el = Math.hypot(ex, ey) || 1;
        const ny = -ex / el;
        if (ny < -0.25) continue;
        const tone = mix(p.tone, p.lit ? 0 : 255, (1 - Math.max(0, ny)) * 0.07);
        pen.beginPath();
        pen.moveTo(top[i][0], top[i][1]); pen.lineTo(top[j][0], top[j][1]); pen.lineTo(foot[j][0], foot[j][1]); pen.lineTo(foot[i][0], foot[i][1]);
        pen.closePath();
        pen.fillStyle = css(tone, alpha * 0.96);
        pen.strokeStyle = pen.fillStyle;
        pen.lineWidth = 0.6;
        pen.fill();
        pen.stroke();
      }
      // A line of light along the foot of the wall nearest the camera.
      pen.beginPath();
      let started = false;
      for (let i = 0; i <= count; i++) {
        const a = i % count, b = (i + 1) % count;
        const ex = pts[b * 2] - pts[a * 2], ey = pts[b * 2 + 1] - pts[a * 2 + 1];
        const front = -ex / (Math.hypot(ex, ey) || 1) > 0.3;
        if (front) { if (!started) { pen.moveTo(foot[a][0], foot[a][1]); started = true; } pen.lineTo(foot[b][0], foot[b][1]); }
      }
      pen.lineWidth = 1 * k;
      pen.strokeStyle = `rgb(255 255 255 / ${(alpha * (p.lit ? 0.5 : 0.2) * clamp(depth / (6 * mag))).toFixed(3)})`;
      pen.stroke();
    }
  }

  window.__reveal = { build, at };
})();
