// The wireframe reveal, part one: read the UI's shapes. Runs once inside the stage page (the flat page with
// the real component) when the reveal shot starts; reveal.js draws what this returns.
// This file must stay ONE arrow function: shoot.mjs strips full-line comments and evaluates the rest.
//
// Returns, in UI px:
//   { ui: {w,h}, dark, bare, name,
//     root:   { x, y, w, h, r, page },          page: true when the root is the whole page (the slab)
//     items:  [ { k: "box",  x, y, w, h, r }    an element with a border, a fill of its own, or a shadow
//               { k: "dash", x, y, w, h }       a word (or a line of a long paragraph); h is the stroke's thickness
//               { k: "bar",  x, y, w, h }       a long thin filled element, drawn solid
//               { k: "ring", cx, cy, r }        a small square icon or picture
//               { k: "path", pts: [x,y,…], closed }   one stroke of a large SVG drawing
//             ],
//     pieces: [ { x, y, w, h, r, bg, under, border, color, tag, text } ],   colours are [r,g,b,a] or null
//     counts: { parts, words, pieces } }
(opts) => {
  opts = opts || {};
  const VW = window.innerWidth;
  const VH = window.innerHeight;
  const html = document.documentElement;
  const CAP = opts.cap || 400;
  const round = (n) => Math.round(n * 100) / 100;

  // Any CSS colour → [r, g, b, a], by letting a canvas read it.
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const pen = probe.getContext("2d", { willReadFrequently: true });
  const seen = new Map();
  const colour = (text) => {
    if (!text || text === "transparent" || text === "rgba(0, 0, 0, 0)") return null;
    if (seen.has(text)) return seen.get(text);
    let out = null;
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s\/]+([\d.]+))?\s*\)$/.exec(text);
    if (m) out = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] == null ? 1 : Number(m[4])];
    else {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = "rgba(0,0,0,0)";
      pen.fillStyle = text;
      pen.fillRect(0, 0, 1, 1);
      const d = pen.getImageData(0, 0, 1, 1).data;
      out = d[3] ? [d[0], d[1], d[2], Math.round((d[3] / 255) * 1000) / 1000] : null;
    }
    if (out && out[3] < 0.04) out = null;
    seen.set(text, out);
    return out;
  };
  const far = (a, b) => !a || !b || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 9;
  const over = (top, under) => {
    if (!top) return under;
    if (!under || top[3] >= 0.99) return [top[0], top[1], top[2], under ? 1 : top[3]];
    const a = top[3];
    return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1].map((v, i) => (i < 3 ? Math.round(v) : v));
  };
  // The middle colour of a gradient, for a piece whose fill is one.
  const gradient = (image) => {
    if (!image || image === "none" || !image.includes("gradient")) return null;
    const found = image.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}\b|color\([^)]+\)|oklch\([^)]+\)|hsla?\([^)]+\)/gi) || [];
    const list = found.map(colour).filter(Boolean);
    if (!list.length) return null;
    const sum = list.reduce((s, c) => [s[0] + c[0], s[1] + c[1], s[2] + c[2], s[3] + c[3]], [0, 0, 0, 0]);
    const out = sum.map((v, i) => (i < 3 ? Math.round(v / list.length) : Math.round((v / list.length) * 100) / 100));
    return out[3] < 0.04 ? null : out;
  };
  const radius = (cs, w, h) => {
    const text = cs.borderTopLeftRadius || "0";
    const first = parseFloat(text) || 0;
    const px = text.includes("%") ? (first / 100) * Math.min(w, h) : first;
    return Math.max(0, Math.min(px, w / 2, h / 2));
  };
  const cut = (r, c) => {
    const x0 = Math.max(r.left, c.x0), y0 = Math.max(r.top, c.y0), x1 = Math.min(r.right, c.x1), y1 = Math.min(r.bottom, c.y1);
    return x1 - x0 > 0.5 && y1 - y0 > 0.5 ? { x0, y0, x1, y1 } : null;
  };

  // --- the root: what the outline is drawn round ---
  const bare = html.hasAttribute("data-bare");
  const paints = (el) => {
    const cs = getComputedStyle(el);
    return !!colour(cs.backgroundColor) || (cs.backgroundImage && cs.backgroundImage !== "none") || (parseFloat(cs.borderTopWidth) > 0 && !!colour(cs.borderTopColor)) || (cs.boxShadow && cs.boxShadow !== "none");
  };
  const shown = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 1 && r.height > 1;
  };
  let rootEl = null;
  if (opts.root) { try { rootEl = document.querySelector(opts.root); } catch (e) { rootEl = null; } }
  if (rootEl === document.body || rootEl === html) rootEl = null;
  if (!rootEl && bare) {
    // With no page under it, the component is the thing: step down through wrappers that draw nothing.
    let el = document.querySelector(".set") || document.body;
    for (let i = 0; i < 12; i++) {
      const kids = [...el.children].filter(shown);
      if (kids.length !== 1 || (el !== document.body && !el.classList.contains("set") && paints(el))) break;
      el = kids[0];
    }
    if (el !== document.body && !el.classList.contains("set")) rootEl = el;
  }
  let root = { x: 0, y: 0, w: VW, h: VH, r: 0, page: true };
  if (rootEl) {
    const r = rootEl.getBoundingClientRect();
    if (r.width > 8 && r.height > 8) {
      let rad = radius(getComputedStyle(rootEl), r.width, r.height);
      // A wrapper has no corners of its own: borrow them from the one thing that fills it.
      if (!rad) for (const kid of rootEl.querySelectorAll("*")) {
        const k = kid.getBoundingClientRect();
        if (Math.abs(k.width - r.width) < 2 && Math.abs(k.height - r.height) < 2) { rad = radius(getComputedStyle(kid), k.width, k.height); if (rad) break; }
      }
      root = { x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), r: round(rad), page: false };
    }
  }
  const rootArea = root.w * root.h;

  // --- walk everything that shows ---
  const items = [];
  const boxes = new Map();
  let words = 0;
  const PICTURE = { IMG: 1, CANVAS: 1, VIDEO: 1, PICTURE: 1, IFRAME: 1 };
  const SHAPES = "path,rect,circle,ellipse,line,polyline,polygon";

  const drawing = (svg, clip) => {
    // A large SVG is a drawing: trace its own strokes, so an illustration reads as itself.
    const out = [];
    const shapes = [...svg.querySelectorAll(SHAPES)].filter((s) => !s.closest("defs,clipPath,mask,pattern,symbol,marker")).slice(0, 90);
    for (const shape of shapes) {
      const cs = getComputedStyle(shape);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.08) continue;
      const fill = cs.fill !== "none" && Number(cs.fillOpacity) > 0.05 && !!colour(cs.fill.startsWith("url") ? "#888" : cs.fill);
      const stroke = cs.stroke !== "none" && Number(cs.strokeOpacity) > 0.05 && parseFloat(cs.strokeWidth) > 0;
      if (!fill && !stroke) continue;
      let total = 0, ctm = null;
      try { total = shape.getTotalLength(); ctm = shape.getScreenCTM(); } catch (e) { total = 0; }
      if (!total || !ctm) continue;
      const scale = Math.sqrt(Math.abs(ctm.a * ctm.d - ctm.b * ctm.c)) || 1;
      const n = Math.max(2, Math.min(72, Math.ceil((total * scale) / 5)));
      const step = (total * scale) / n;
      let run = [];
      let last = null;
      const flush = () => { if (run.length >= 4) out.push({ k: "path", pts: run.map(round), closed: false }); run = []; };
      for (let i = 0; i <= n; i++) {
        const p = shape.getPointAtLength((total * i) / n).matrixTransform(ctm);
        // A jump is a new stroke of the same path.
        if (last && Math.hypot(p.x - last.x, p.y - last.y) > step * 3 + 2) flush();
        if (p.x >= clip.x0 - 1 && p.x <= clip.x1 + 1 && p.y >= clip.y0 - 1 && p.y <= clip.y1 + 1) run.push(p.x, p.y); else flush();
        last = p;
      }
      flush();
    }
    return out;
  };

  const walk = (el, clip, alpha, under) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return;
    const a = alpha * (Number(cs.opacity) || 0);
    if (a < 0.08) return;
    const rect = el.getBoundingClientRect();
    const tag = el.tagName.toUpperCase();
    const sized = rect.width >= 1.5 || rect.height >= 1.5;
    const vis = sized && rect.width > 0 && rect.height > 0 ? cut(rect, clip) : null;
    let below = under;

    if (tag === "SVG" || PICTURE[tag]) {
      if (!vis) return;
      const w = rect.width, h = rect.height;
      const square = w / h > 0.8 && w / h < 1.25;
      // An overlay laid over everything (a confetti canvas) is not a part of the UI.
      if (tag !== "SVG" && ((!root.page && w * h > rootArea * 1.15) || (w >= VW - 2 && h >= VH - 2))) return;
      if (tag === "SVG" && Math.max(w, h) > 44) {
        const strokes = drawing(el, clip);
        if (strokes.length) { items.push(...strokes); return; }
      }
      if (square && Math.max(w, h) <= 72) items.push({ k: "ring", cx: round(rect.left + w / 2), cy: round(rect.top + h / 2), r: round(Math.min(w, h) / 2) });
      else items.push({ k: "box", x: round(rect.left), y: round(rect.top), w: round(w), h: round(h), r: round(radius(cs, w, h)), a: w * h });
      return;
    }

    if (vis) {
      const w = rect.width, h = rect.height;
      const bg = colour(cs.backgroundColor);
      const image = cs.backgroundImage && cs.backgroundImage !== "none";
      const filled = (bg && far(bg, under)) || image;
      const edges = [["borderTopWidth", "borderTopColor"], ["borderRightWidth", "borderRightColor"], ["borderBottomWidth", "borderBottomColor"], ["borderLeftWidth", "borderLeftColor"]];
      const sides = edges.filter(([wd, col]) => parseFloat(cs[wd]) > 0 && cs[wd.replace("Width", "Style")] !== "none" && colour(cs[col])).length;
      const shadow = cs.boxShadow && cs.boxShadow !== "none";
      const outline = parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== "none" && !!colour(cs.outlineColor);
      if (bg || image) below = over(bg || gradient(cs.backgroundImage), under);
      const whole = Math.abs(w - root.w) < 3 && Math.abs(h - root.h) < 3 && Math.abs(rect.left - root.x) < 3 && Math.abs(rect.top - root.y) < 3;
      const page = w >= VW - 2 && h >= VH - 2;
      const glow = /blur\((\d+)/.exec(cs.filter || "");
      const huge = !root.page && w * h > rootArea * 1.15;
      if (!whole && !page && !huge && !(glow && Number(glow[1]) >= 6) && (filled || sides || shadow || outline)) {
        const thinH = h <= 12 && w >= h * 4, thinV = w <= 12 && h >= w * 4;
        if ((thinH || thinV) && (filled || !sides)) items.push({ k: "bar", x: round(vis.x0), y: round(vis.y0), w: round(vis.x1 - vis.x0), h: round(vis.y1 - vis.y0) });
        else if (sides === 1 && !filled && !shadow) {
          // One side only is a rule, not a box.
          const [wd] = edges.find(([wd2, col]) => parseFloat(cs[wd2]) > 0 && colour(cs[col]));
          const t = Math.max(1, parseFloat(cs[wd]));
          if (wd === "borderTopWidth") items.push({ k: "bar", x: round(vis.x0), y: round(rect.top), w: round(vis.x1 - vis.x0), h: t });
          else if (wd === "borderBottomWidth") items.push({ k: "bar", x: round(vis.x0), y: round(rect.bottom - t), w: round(vis.x1 - vis.x0), h: t });
          else if (wd === "borderLeftWidth") items.push({ k: "bar", x: round(rect.left), y: round(vis.y0), w: t, h: round(vis.y1 - vis.y0) });
          else items.push({ k: "bar", x: round(rect.right - t), y: round(vis.y0), w: t, h: round(vis.y1 - vis.y0) });
        } else if (w >= 3 && h >= 3) {
          const key = `${Math.round(rect.left / 3)},${Math.round(rect.top / 3)},${Math.round(w / 3)},${Math.round(h / 3)}`;
          if (!boxes.has(key)) {
            const box = { k: "box", x: round(rect.left), y: round(rect.top), w: round(w), h: round(h), r: round(radius(cs, w, h)), a: w * h };
            boxes.set(key, box);
            items.push(box);
          }
        }
      }
    }

    // A field's words are not text nodes.
    if ((tag === "INPUT" || tag === "TEXTAREA") && vis) {
      const text = el.value || el.getAttribute("placeholder") || "";
      const size = parseFloat(cs.fontSize) || 14;
      if (text.trim() && el.type !== "checkbox" && el.type !== "radio" && el.type !== "range") {
        const pad = parseFloat(cs.paddingLeft) || 0;
        const w = Math.min(rect.width - pad * 2, text.length * size * 0.52);
        if (w > 3) { items.push({ k: "dash", x: round(rect.left + pad), y: round(rect.top + rect.height / 2), w: round(w), h: round(Math.max(1, size * 0.18)) }); words++; }
      }
      return;
    }

    let inner = clip;
    if (vis && (cs.overflowX !== "visible" || cs.overflowY !== "visible")) inner = vis;
    for (const node of el.childNodes) {
      if (node.nodeType === 1) walk(node, inner, a, below);
      else if (node.nodeType === 3 && node.data.trim()) {
        const size = parseFloat(cs.fontSize) || 14;
        const ink = colour(cs.color);
        if (!ink) continue;
        const thick = Math.max(1, size * 0.18);
        const text = node.data;
        const count = (text.match(/\S+/g) || []).length;
        const range = document.createRange();
        const dash = (r) => {
          const c = cut(r, inner);
          if (!c || c.x1 - c.x0 < 2) return;
          items.push({ k: "dash", x: round(c.x0), y: round((r.top + r.bottom) / 2), w: round(c.x1 - c.x0), h: round(thick) });
        };
        if (count <= 14) {
          const re = /\S+/g;
          let m;
          while ((m = re.exec(text))) {
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            for (const r of range.getClientRects()) dash(r);
            words++;
          }
        } else {
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) dash(r);
          words += count;
        }
      }
    }
    if (el.shadowRoot) for (const node of el.shadowRoot.children) walk(node, inner, a, below);
  };
  const pageClip = { x0: 0, y0: 0, x1: VW, y1: VH };
  walk(document.body, pageClip, 1, colour(getComputedStyle(html).backgroundColor));

  // Too many marks make mud: keep the largest.
  const weight = (it) => (it.k === "box" ? 40 + it.w + it.h : it.k === "ring" ? 30 + it.r * 2 : it.k === "path" ? 20 + it.pts.length * 2 : it.k === "bar" ? 10 + Math.max(it.w, it.h) : it.w);
  let kept = items;
  if (items.length > CAP) {
    const floor = items.map(weight).sort((a, b) => b - a)[CAP - 1];
    let room = CAP;
    kept = items.filter((it) => weight(it) >= floor && room-- > 0);
  }
  for (const it of kept) delete it.a;

  // --- the pieces: what a person would press or read first ---
  const PRESS = "button,a[href],input,textarea,select,summary,[role=button],[role=switch],[role=tab],[role=checkbox],[role=radio],[role=slider],[role=menuitem],[role=option],[role=link],[contenteditable=true],[class*=avatar i],[class*=chip i],[class*=badge i],[class*=toggle i],[class*=switch i],[class*=pill i]";
  const under = (el) => {
    let bg = null;
    const chain = [];
    for (let p = el.parentElement; p; p = p.parentElement) chain.push(p);
    for (const p of chain.reverse()) {
      const cs = getComputedStyle(p);
      const c = colour(cs.backgroundColor) || gradient(cs.backgroundImage);
      if (c) bg = over(c, bg);
    }
    return bg;
  };
  const describe = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.08) return null;
    if (r.width < 24 || r.height < 24) return null;
    if (r.right < 1 || r.bottom < 1 || r.left > VW - 1 || r.top > VH - 1) return null;
    if (r.width * r.height > rootArea / 6) return null;
    for (let p = el.parentElement; p; p = p.parentElement) { const pc = getComputedStyle(p); if (pc.display === "none" || pc.visibility === "hidden" || Number(pc.opacity) < 0.08) return null; }
    const bw = parseFloat(cs.borderTopWidth) || 0;
    const text = (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").replace(/\s+/g, " ").trim().slice(0, 48);
    return {
      el, x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height), r: round(radius(cs, r.width, r.height)),
      bg: colour(cs.backgroundColor) || gradient(cs.backgroundImage), under: under(el),
      border: bw > 0 ? colour(cs.borderTopColor) : null, borderWidth: bw, color: colour(cs.color),
      tag: (el.getAttribute("role") || el.tagName).toLowerCase(), text,
    };
  };
  let found = [];
  const selectors = Array.isArray(opts.pieces) ? opts.pieces : typeof opts.pieces === "string" ? [opts.pieces] : null;
  const collect = (list) => { for (const el of list) { const d = describe(el); if (d && !found.some((f) => f.el === el)) found.push(d); } };
  if (selectors) for (const sel of selectors) { try { collect(document.querySelectorAll(sel)); } catch (e) { /* a bad selector names nothing */ } }
  else {
    collect(document.querySelectorAll(PRESS));
    // Little to press: add the pictures, and the rounded things that stand out from what they lie on.
    if (found.length < 3) collect([...document.body.querySelectorAll("svg,img,canvas,video")].filter((el) => !el.parentElement.closest("svg")));
    if (found.length < 3) collect([...document.body.querySelectorAll("*")].filter((el) => { const cs = getComputedStyle(el); return parseFloat(cs.borderTopLeftRadius) > 0 && paints(el) && !el.closest("svg"); }));
  }
  // Outermost only: a field rises with the button inside it.
  found = found.filter((f) => !found.some((g) => g !== f && g.el.contains(f.el)));
  // …and of things stacked on one spot (rings round a medal), the largest.
  const inside = (a, b) => a.x >= b.x - 2 && a.y >= b.y - 2 && a.x + a.w <= b.x + b.w + 2 && a.y + a.h <= b.y + b.h + 2;
  found = found.filter((f, i) => !found.some((g, j) => g !== f && inside(f, g) && (g.w * g.h > f.w * f.h || (g.w * g.h === f.w * f.h && j < i))));
  if (found.length > 7) found = found.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 7);
  // Reading order: rows first, then left to right.
  found.sort((a, b) => (Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) > Math.min(a.h, b.h) / 2 ? a.y + a.h / 2 - (b.y + b.h / 2) : a.x - b.x));
  const pieces = found.map(({ el, ...rest }) => rest);

  return {
    ui: { w: VW, h: VH }, dark: html.classList.contains("dark"), bare,
    name: (document.title || "").replace(/[-_]+/g, " ").trim().slice(0, 24),
    root, items: kept, pieces,
    counts: { parts: kept.filter((it) => it.k !== "dash").length + 1, words, pieces: pieces.length },
  };
}
