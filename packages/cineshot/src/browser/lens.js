// The lens. Runs in the compositor page (comp.html), never in the page being filmed.
// The UI arrives as flat pictures taken at close-up resolution; here they lie on one plane in front of
// a perspective camera, with depth of field, light on the plane, and the stage round it.
// Every call to __cine.frame(state) draws one moment; nothing here keeps time.
(() => {
  const html = document.documentElement;
  const W = () => window.innerWidth;
  const H = () => window.innerHeight;
  // Blur builds up through these levels (px at 1080p). Each layer adds what is missing to reach its level.
  const LEVELS = [1, 2.2, 4, 6.5, 10, 15, 21, 28];
  const STOPS_E = [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1];
  const STOPS_A = [0, 0.04, 0.14, 0.3, 0.48, 0.66, 0.82, 0.94, 1];
  let cfg = null;
  let plane = null;
  let layers = [];
  let light = null;
  let flag = null;
  let veil = null;
  let card = null;
  const tex = {};

  const el = (tag, css, parent) => {
    const node = document.createElement(tag);
    node.style.cssText = css;
    parent.appendChild(node);
    return node;
  };

  function install(config) {
    cfg = config;
    const dark = cfg.stage === "dark";
    html.style.background = cfg.ground ?? (dark ? "#000" : "radial-gradient(120% 95% at 50% 38%, #F0EEEA 0%, #E9E6E1 55%, #DFDCD6 100%)");
    const slab = cfg.slab === false ? "" : dark
      ? `border-radius:${cfg.radius ?? 14}px;`
      : `border-radius:${cfg.radius ?? 14}px;box-shadow:0 26px 40px rgb(0 0 0 / .18), 0 1px 6px rgb(0 0 0 / .10);`;
    plane = el("div", `position:absolute;left:0;top:0;width:${cfg.ui.w}px;height:${cfg.ui.h}px;transform-origin:0 0;${slab}`, document.body);
    plane.id = "plane";
    // No clipping wrapper: one would make Chrome redraw the pictures at the plane's own coarse scale.
    const clip = plane;
    // Two pictures of the same moment: the whole UI, and the part in close-up at the shot's magnification.
    for (const name of ["ctx", "det"]) {
      const canvas = el("canvas", "position:absolute;left:0;top:0;width:0;height:0;display:none", clip);
      tex[name] = { canvas, ctx: canvas.getContext("2d") };
    }
    // The light lies on the plane, so the camera projects it with the UI.
    light = el("div", "position:absolute;inset:0;pointer-events:none;border-radius:inherit", clip);
    window.__plane = plane;

    const fx = "position:fixed;pointer-events:none;inset:0;";
    layers = LEVELS.map((level, i) => {
      const prev = i ? LEVELS[i - 1] : 0;
      return { node: el("div", `${fx}display:none`, document.body), level, prev, add: Math.sqrt(level * level - prev * prev) };
    });
    flag = el("div", `${fx}display:none`, document.body);
    el("div", `${fx}background:${dark
      ? "radial-gradient(120% 95% at 50% 50%, transparent 50%, rgb(0 0 0 / .7) 100%)"
      : "radial-gradient(120% 95% at 50% 50%, transparent 55%, rgb(120 115 108 / .14) 100%)"}`, document.body);
    veil = el("div", `${fx}opacity:0;background:${dark ? "#000" : (cfg.groundFlat ?? "#E6E3DE")}`, document.body);
    card = el("div", `${fx}display:none;place-items:center;align-content:center;gap:28px;text-align:center;color:${dark ? "rgb(255 255 255 / .95)" : (cfg.ink ?? "#1B1B18")};font-family:${cfg.font ?? "Geist, Inter, system-ui, sans-serif"}`, document.body);
  }

  // Put a picture on the plane. rect is where it lies, in UI px; no data hides it.
  // Corners and soft edges are cut into the picture itself: a CSS radius or mask on the canvas
  // would make Chrome redraw it at the plane's own coarse scale, and the close-up would go soft.
  async function put(name, base64, mime, rect, feather) {
    const t = tex[name];
    if (!base64) { t.canvas.style.display = "none"; return; }
    const blob = await (await fetch(`data:${mime};base64,${base64}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const { canvas, ctx } = t;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const k = canvas.width / rect.width;
    const r = cfg.slab === false ? 0 : (cfg.radius ?? 14) * k;
    const left = rect.x <= 0.5, top = rect.y <= 0.5, right = rect.x + rect.width >= cfg.ui.w - 0.5, bottom = rect.y + rect.height >= cfg.ui.h - 0.5;
    if (r && (left || right) && (top || bottom)) {
      ctx.globalCompositeOperation = "destination-in";
      ctx.beginPath();
      ctx.roundRect(0, 0, canvas.width, canvas.height, [left && top ? r : 0, right && top ? r : 0, right && bottom ? r : 0, left && bottom ? r : 0]);
      ctx.fill();
    }
    if (feather) {
      const f = feather * k;
      ctx.globalCompositeOperation = "destination-out";
      const edge = (x0, y0, x1, y1, x, y, w, h) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "#000"); g.addColorStop(1, "transparent"); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); };
      if (!left) edge(0, 0, f, 0, 0, 0, f, canvas.height);
      if (!right) edge(canvas.width, 0, canvas.width - f, 0, canvas.width - f, 0, f, canvas.height);
      if (!top) edge(0, 0, 0, f, 0, 0, canvas.width, f);
      if (!bottom) edge(0, canvas.height, 0, canvas.height - f, 0, canvas.height - f, canvas.width, f);
    }
    const s = canvas.style;
    s.display = "block";
    s.left = `${rect.x}px`; s.top = `${rect.y}px`; s.width = `${rect.width}px`; s.height = `${rect.height}px`;
  }

  function matrices(cam) {
    const flat = new DOMMatrix()
      .rotateAxisAngleSelf(1, 0, 0, cam.pitch)
      .rotateAxisAngleSelf(0, 1, 0, cam.yaw)
      .rotateAxisAngleSelf(0, 0, 1, cam.roll)
      .scaleSelf(cam.mag, cam.mag, 1)
      .translateSelf(-cam.look[0], -cam.look[1]);
    const persp = new DOMMatrix();
    persp.m34 = -1 / cam.P;
    const full = new DOMMatrix()
      .translateSelf(cam.anchor[0] * W(), cam.anchor[1] * H())
      .rotateAxisAngleSelf(0, 0, 1, cam.camroll ?? 0)
      .multiplySelf(persp)
      .multiplySelf(flat);
    return { flat, full };
  }

  const project = (m, x, y, z = 0) => {
    const p = m.transformPoint(new DOMPoint(x, y, z, 1));
    return { x: p.x / p.w, y: p.y / p.w, w: p.w };
  };

  // The point of the plane seen at a point of the frame (null past the horizon).
  function unproject(m, sx, sy) {
    const a = m.m11 - sx * m.m14, b = m.m21 - sx * m.m24, e = sx * m.m44 - m.m41;
    const c = m.m12 - sy * m.m14, d = m.m22 - sy * m.m24, f = sy * m.m44 - m.m42;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-9) return null;
    const x = (e * d - b * f) / det;
    const y = (a * f - e * c) / det;
    const w = m.m14 * x + m.m24 * y + m.m44;
    return w > 0.02 ? { x, y } : null;
  }

  // The part of the UI the frame can see, as a box in UI px.
  function visible(cam, margin = 0.06) {
    const m = matrices(cam).full;
    const pts = [];
    const mx = W() * margin, my = H() * margin;
    const steps = 6;
    let lost = false;
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) {
      if (i && j && i < steps && j < steps) continue;
      const p = unproject(m, -mx + ((W() + 2 * mx) * i) / steps, -my + ((H() + 2 * my) * j) / steps);
      if (p) pts.push(p); else lost = true;
    }
    if (!pts.length || lost) return { x: 0, y: 0, width: cfg.ui.w, height: cfg.ui.h, horizon: true };
    const x0 = Math.max(0, Math.min(...pts.map((p) => p.x)));
    const y0 = Math.max(0, Math.min(...pts.map((p) => p.y)));
    const x1 = Math.min(cfg.ui.w, Math.max(...pts.map((p) => p.x)));
    const y1 = Math.min(cfg.ui.h, Math.max(...pts.map((p) => p.y)));
    return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
  }

  function drawFocus(cam, m, state) {
    const dof = state.dof;
    const gx = m.flat.m13;
    const gy = m.flat.m23;
    const tilt = Math.hypot(gx, gy);
    if (!dof || tilt < 1e-4 || !dof.max) {
      for (const layer of layers) layer.node.style.display = "none";
      return;
    }
    // Lines of equal depth stay parallel on screen, and blur grows linearly away from the focal line.
    const k = W() / 1920;
    const u = -gy / tilt;
    const v = gx / tilt;
    const roll = ((cam.camroll ?? 0) * Math.PI) / 180;
    const turn = (x, y) => [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
    const [dx, dy] = turn(m.flat.m11 * u + m.flat.m21 * v, m.flat.m12 * u + m.flat.m22 * v);
    const [nx0, ny0] = turn(m.flat.m11 * gx + m.flat.m21 * gy, m.flat.m12 * gx + m.flat.m22 * gy);
    const dl = Math.hypot(dx, dy) || 1;
    let nx = -dy / dl;
    let ny = dx / dl;
    if (nx * nx0 + ny * ny0 < 0) { nx = -nx; ny = -ny; } // n points at the near side
    const focus = project(m.full, state.focus[0], state.focus[1]);
    // A CSS gradient runs along n through the middle of the frame; the focal line sits at `c` on it.
    const angle = (Math.atan2(nx, -ny) * 180) / Math.PI;
    const length = Math.abs(W() * nx) + Math.abs(H() * ny);
    const c = (focus.x - W() / 2) * nx + (focus.y - H() / 2) * ny + length / 2;
    const half = (dof.band * H()) / 2;
    const reach = Math.max(40 * k, H() / 2 - half);
    // A side with no blur asked for gets a rate so small its stops fall outside the frame.
    const kNear = Math.max(1e-6, (dof.near * k) / reach);
    const kFar = Math.max(1e-6, (dof.far * k) / reach);
    for (const layer of layers) {
      const s = layer.node.style;
      if (layer.prev >= dof.max) { s.display = "none"; continue; }
      const far0 = c - half - (layer.prev * k) / kFar;
      const far1 = c - half - (layer.level * k) / kFar;
      const near0 = c + half + (layer.prev * k) / kNear;
      const near1 = c + half + (layer.level * k) / kNear;
      const mask = `linear-gradient(${angle.toFixed(3)}deg, #000 ${far1.toFixed(1)}px, transparent ${far0.toFixed(1)}px, transparent ${near0.toFixed(1)}px, #000 ${near1.toFixed(1)}px)`;
      s.display = "block";
      s.backdropFilter = `blur(${(layer.add * k).toFixed(2)}px)`;
      s.webkitMaskImage = mask;
      s.maskImage = mask;
    }
  }

  function drawLight(state) {
    const l = state.light;
    // With no slab on the light stage there is nothing for a key to fall on: it would show as a grey box on the ground.
    if (!l || (cfg.slab === false && cfg.stage !== "dark")) { light.style.background = "none"; flag.style.display = "none"; return; }
    const [x, y] = l.at;
    if (cfg.stage === "dark") {
      const kx = x + (l.key?.[0] ?? 0);
      const ky = y + (l.key?.[1] ?? 0);
      const core = l.core ?? 0.42;
      const coreLayer = l.core === 0 ? "" : `radial-gradient(ellipse ${(l.sw * core).toFixed(1)}px ${(l.sh * core).toFixed(1)}px at ${kx.toFixed(1)}px ${ky.toFixed(1)}px, transparent 0%, transparent 45%, rgb(0 0 0 / .1) 70%, rgb(0 0 0 / .22) 100%),`;
      light.style.background = `${coreLayer}radial-gradient(ellipse ${l.sw.toFixed(1)}px ${l.sh.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, transparent 0%, transparent 15%, rgb(0 0 0 / .06) 30%, rgb(0 0 0 / .22) 50%, rgb(0 0 0 / .5) 68%, rgb(0 0 0 / .82) 85%, #000 100%)`;
    } else {
      const max = l.strength ?? 0.12;
      const stops = STOPS_E.map((e, i) => `rgb(0 0 0 / ${(max * STOPS_A[i]).toFixed(4)}) ${(e * 100).toFixed(0)}%`).join(", ");
      light.style.background = `radial-gradient(ellipse ${l.sw.toFixed(1)}px ${l.sh.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, ${stops})`;
    }
    if (l.flag && cfg.stage === "dark") {
      flag.style.display = "block";
      flag.style.background = `linear-gradient(${l.flag.angle}deg, transparent 0%, transparent ${l.flag.at}%, rgb(0 0 0 / .75) ${l.flag.at + 20}%)`;
    } else flag.style.display = "none";
  }

  // The closing card: one line that un-blurs on the stage, then a quieter second line.
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  function drawCard(c) {
    if (!c) { card.style.display = "none"; return; }
    const k = W() / 1920;
    if (!card.firstChild) {
      card.innerHTML = `<div data-line style="font-size:${90 * k}px;font-weight:500;letter-spacing:-.02em;line-height:1.1"></div><div data-sub style="font-size:${30 * k}px;font-weight:400;letter-spacing:-.005em;opacity:0"></div>`;
      card.querySelector("[data-line]").textContent = c.line ?? "";
      card.querySelector("[data-sub]").textContent = c.sub ?? "";
    }
    card.style.display = "grid";
    const line = card.querySelector("[data-line]");
    const sub = card.querySelector("[data-sub]");
    const a = ease(c.t / 0.8);
    line.style.opacity = a;
    line.style.filter = a < 1 ? `blur(${(16 * k * (1 - a)).toFixed(2)}px)` : "none";
    const b = ease((c.t - 1.3) / 0.7);
    sub.style.opacity = 0.55 * b;
    sub.style.transform = `translateY(${(8 * k * (1 - b)).toFixed(2)}px)`;
  }

  // state: { cam, focus:[x,y], dof:{band,near,far,max}, light:{at,sw,sh,...}, veil:0..1, veilBlur:px, card:{t,line,sub} }
  function frame(state) {
    if (state.card) {
      plane.style.display = "none";
      for (const layer of layers) layer.node.style.display = "none";
      drawCard(state.card);
      return true;
    }
    const m = matrices(state.cam);
    plane.style.display = "block";
    plane.style.transform = m.full.toString();
    drawFocus(state.cam, m, state);
    drawLight(state);
    veil.style.opacity = state.veil ?? 0;
    plane.style.filter = state.veilBlur ? `blur(${((state.veilBlur * W()) / 1920).toFixed(2)}px)` : "";
    window.__state = state;
    window.__m = m;
    return true;
  }

  window.__cine = { install, put, frame, visible, matrices, project: (cam, x, y, z) => project(matrices(cam).full, x, y, z) };
})();
