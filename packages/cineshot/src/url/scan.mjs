// Looking at a page we did not write: what is on it, what reacts, and how to find it again.
// The auto-planner (autoplan.mjs) decides what to film from what this file sees.
//
//   const seen = await scan(page, { select })            what is in the viewport (or the --select subtree)
//   const eyes = await eye(context)                      compares pictures of the page
//   await hoverTest(page, cdp, eyes, target)             does it visibly change under the pointer?
//   await clickTest(page, cdp, eyes, target, others)     does a press change something, and leave the rest in place?
//   await typeTest(page, target, text)                   does the field take the words?
//   await recheck(page, selectors)                       do the selectors still name one thing on a fresh load?
//
// Everything the scan returns is in CSS px of the viewport. A target is
//   { i, kind, sel, how, box: {x,y,w,h}, see: {x,y,w,h}, text, … }
// box is the element's own rectangle (what the engine measures from sel); see is the part worth framing:
// the words of a heading without the empty rest of its line, or the part of a tall section the viewport shows.

// --- in the page ---------------------------------------------------------------------------------
// One self-contained function: Playwright sends its source to the page.
export const SCAN = (opts) => {
  opts = opts || {};
  const VW = window.innerWidth, VH = window.innerHeight, AREA = VW * VH;
  const round = (n) => Math.round(n * 10) / 10;
  // Elements are kept by number, so the tests that follow the scan can find them without a selector.
  const store = (window.__cineshot = { els: [] });
  const ref = (el) => { let i = store.els.indexOf(el); if (i < 0) i = store.els.push(el) - 1; return i; };

  // Any CSS colour → [r, g, b, a], by letting a canvas read it (computed colours may be oklch or color()).
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const pen = probe.getContext("2d", { willReadFrequently: true });
  const colours = new Map();
  const colour = (text) => {
    if (!text || text === "transparent" || text === "rgba(0, 0, 0, 0)") return null;
    if (colours.has(text)) return colours.get(text);
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = "rgba(0,0,0,0)";
    pen.fillStyle = text;
    pen.fillRect(0, 0, 1, 1);
    const d = pen.getImageData(0, 0, 1, 1).data;
    const out = d[3] > 10 ? [d[0], d[1], d[2], d[3] / 255] : null;
    colours.set(text, out);
    return out;
  };
  const paints = (cs) => !!colour(cs.backgroundColor) || (cs.backgroundImage && cs.backgroundImage !== "none") || (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none" && !!colour(cs.borderTopColor)) || (cs.boxShadow && cs.boxShadow !== "none");
  const visible = (el) => {
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const boxOf = (r) => ({ x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height) });
  const within = (a, b, slack = 2) => a.x >= b.x - slack && a.y >= b.y - slack && a.x + a.w <= b.x + b.w + slack && a.y + a.h <= b.y + b.h + slack;
  const textOf = (el) => (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("title") || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim().slice(0, 80);

  // --- the scope: the whole viewport, or the part of the --select subtree it shows ---
  let root = document.body;
  if (opts.select) { try { root = document.querySelector(opts.select) || document.body; } catch (e) { root = document.body; } }
  const scoped = root !== document.body;
  const view = { x: 0, y: 0, w: VW, h: VH };
  const cut = (b, c = view) => {
    const x0 = Math.max(b.x, c.x), y0 = Math.max(b.y, c.y), x1 = Math.min(b.x + b.w, c.x + c.w), y1 = Math.min(b.y + b.h, c.y + c.h);
    return x1 - x0 > 1 && y1 - y0 > 1 ? { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) } : null;
  };
  const scope = scoped ? cut(boxOf(root.getBoundingClientRect())) || view : view;
  // The topmost thing at a point is the element, or something of its own: nothing lies over it.
  const onTop = (el, b) => {
    const hit = document.elementFromPoint(Math.min(VW - 1, Math.max(0, b.x + b.w / 2)), Math.min(VH - 1, Math.max(0, b.y + b.h / 2)));
    return !!hit && (el.contains(hit) || hit.contains(el));
  };

  // --- a selector that names one element, and will again on the next load ---
  const one = (sel, el) => { try { const list = document.querySelectorAll(sel); return list.length === 1 && list[0] === el; } catch (e) { return false; } };
  const quote = (v) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  // Ids and classes a framework made up for this render (React's :r1:, radix-…, a hash) do not come back.
  const stableId = (id) => !!id && id.length < 60 && !/^:|:r\w*:|_r_\w*_|[«»]|^(radix|headlessui|react-aria|base-ui|mui|rc|el|ember|__next|\w+-\d{3,})[-_:]?|\d{4,}|[0-9a-f]{8,}/i.test(id);
  const stableClass = (c) => c.length > 1 && c.length < 36 && /^[a-z][a-z0-9_-]*$/i.test(c) && !/^(css|sc|jsx|svelte|astro|emotion|chakra|styled)-[a-z0-9]{4,}$/i.test(c) && !/\d{4,}|[0-9a-f]{7,}|__[a-z0-9]{4,}$|_[a-z0-9]{5,}_/i.test(c) && !/^(active|hover|focus|open|closed|selected|current|visible|hidden|show|in|is-|has-|js-|dark|light)/i.test(c);
  const TEST_ATTRS = ["data-testid", "data-test-id", "data-test", "data-cy", "data-qa"];
  const OWN_ATTRS = ["name", "aria-label", "placeholder", "href", "for", "title", "alt", "data-slot", "data-value", "aria-controls"];
  const GENERIC = { div: 1, span: 1, p: 1, li: 1, a: 1, ul: 1, ol: 1, section: 1, button: 1, svg: 1, img: 1, input: 1, td: 1, tr: 1, label: 1 };
  // Ways to say "this element" on its own, best first: [selector, how].
  const locals = (el) => {
    const tag = el.tagName.toLowerCase();
    const out = [];
    if (stableId(el.id)) out.push([`#${CSS.escape(el.id)}`, "id"]);
    for (const a of TEST_ATTRS) { const v = el.getAttribute(a); if (v && v.length < 60) out.push([`[${a}=${quote(v)}]`, "testid"]); }
    for (const a of OWN_ATTRS) { const v = el.getAttribute(a); if (v && v.length < 90 && !/[\n\r]/.test(v) && !(a === "aria-controls" && !stableId(v))) out.push([`${tag}[${a}=${quote(v)}]`, "attr"]); }
    const role = el.getAttribute("role");
    if (role) out.push([`${tag}[role=${quote(role)}]`, "attr"]);
    if (tag === "input" && el.getAttribute("type")) out.push([`input[type=${quote(el.getAttribute("type"))}]`, "attr"]);
    const cls = [...el.classList].filter(stableClass).slice(0, 4);
    for (const c of cls) out.push([`${tag}.${CSS.escape(c)}`, "class"]);
    if (cls.length > 1) out.push([`${tag}.${cls.slice(0, 3).map((c) => CSS.escape(c)).join(".")}`, "class"]);
    if (!GENERIC[tag]) out.push([tag, "tag"]);
    return out;
  };
  const step = (el) => {
    const tag = el.tagName.toLowerCase();
    const same = [...el.parentElement.children].filter((k) => k.tagName === el.tagName);
    return same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(el) + 1})` : tag;
  };
  const pathFrom = (el, top) => { const parts = []; for (let n = el; n && n !== top; n = n.parentElement) parts.unshift(step(n)); return parts.join(" > "); };
  const selectorFor = (el) => {
    if (el === document.body) return { sel: "body", how: "tag" };
    if (!el.isConnected || el.getRootNode() !== document) return { sel: null, how: null }; // inside a shadow root: no selector reaches it
    const mine = locals(el);
    for (const [s, how] of mine) if (one(s, el)) return { sel: s, how };
    // Under the nearest ancestor that can be named: by what it is, else by where it sits.
    let hops = 0;
    for (let p = el.parentElement; p && p !== document.documentElement && hops < 10; p = p.parentElement, hops++) {
      const anchor = p === document.body ? ["body", "tag"] : locals(p).find(([s]) => one(s, p));
      if (!anchor) continue;
      for (const [s, how] of mine) if (one(`${anchor[0]} ${s}`, el)) return { sel: `${anchor[0]} ${s}`, how };
      const path = `${anchor[0]} > ${pathFrom(el, p)}`;
      if (one(path, el)) return { sel: path, how: "path" };
    }
    const full = `body > ${pathFrom(el, document.body)}`;
    return one(full, el) ? { sel: full, how: "path" } : { sel: null, how: null };
  };
  const target = (el, kind, more) => {
    const box = boxOf(el.getBoundingClientRect());
    return { i: ref(el), kind, ...selectorFor(el), box, see: cut(box, scope) || box, text: textOf(el), ...(more || {}) };
  };

  // A bar pinned to the top of the window is the site's, whatever it is made of.
  const bars = new WeakMap();
  const bar = (el) => {
    if (!el || el === document.body) return false;
    if (bars.has(el)) return bars.get(el);
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    // So is something small pinned to a bottom corner: a chat or help bubble, a "back to top".
    const corner = cs.position === "fixed" && r.width <= 420 && r.height <= 220 && r.bottom > VH - 140 && r.top > VH * 0.5 && (r.right > VW - 140 || r.left < 140);
    const is = ((cs.position === "fixed" || cs.position === "sticky") && r.top < 24 && r.height < 140 && r.width > VW * 0.6) || corner || bar(el.parentElement);
    bars.set(el, is);
    return is;
  };
  const furniture = (el) => {
    if (el.closest("nav,footer,aside,[role=navigation],[role=contentinfo],[role=menubar]")) return true;
    if (!scoped && bar(el)) return true;
    const head = el.closest("header,[role=banner]");
    if (!head || (scoped && root.contains(head))) return false;
    const r = head.getBoundingClientRect();
    return r.height < 160 && r.top < 40;
  };

  // --- things to press ---
  const PRESS = "button,a[href],input,textarea,select,summary,[role=button],[role=switch],[role=tab],[role=checkbox],[role=radio],[role=slider],[role=menuitem],[role=option],[role=link],[role=combobox],[role=searchbox],[contenteditable=true]";
  const RISKY = /\b(delete|remove|buy|pay|purchase|order|checkout|subscribe|unsubscribe|sign|log ?in|log ?out|logout|login|register|submit|send|accept|agree|allow|deny|reject|decline|cookies?|download|install|share|post|publish|save|confirm|clear|reset|upload|trial|start|contact|book|donate|apply|join|close|dismiss|print|call|chat|vote|like|follow|report)\b/i;
  const SECRET = /pass|card|cc-|cvv|cvc|ssn|otp|code|token|pin|secret|phone|tel|address|street|zip|postal|birth|dob|iban|account/i;
  const describe = (el) => {
    const tag = el.tagName.toLowerCase();
    const role = (el.getAttribute("role") || "").toLowerCase();
    const type = (el.getAttribute("type") || "").toLowerCase();
    if (el.disabled || el.getAttribute("aria-disabled") === "true" || type === "hidden") return null;
    if (!visible(el)) return null;
    const box = boxOf(el.getBoundingClientRect());
    if (!within(box, scope, 4) || box.w < 20 || box.h < 14 || box.w * box.h > AREA * 0.2) return null;
    if (!onTop(el, box)) return null;
    const cs = getComputedStyle(el);
    const text = textOf(el);
    const hints = [el.name, el.id, type, role, el.getAttribute("autocomplete"), el.getAttribute("placeholder"), el.getAttribute("aria-label")].filter(Boolean).join(" ");
    const field = (tag === "input" && ["", "text", "search", "email", "url"].includes(type)) || tag === "textarea";
    let kind = "pointer";
    if (field) kind = "input";
    else if (tag === "select") kind = "select";
    else if (role === "switch" || role === "checkbox" || role === "radio" || role === "slider" || (tag === "input" && ["checkbox", "radio", "range"].includes(type)) || el.hasAttribute("aria-pressed")) kind = "toggle";
    else if (role === "tab") kind = "tab";
    else if (tag === "button" || role === "button" || tag === "summary" || role === "menuitem" || role === "combobox" || (tag === "input" && ["button", "submit", "reset"].includes(type))) kind = "button";
    else if (tag === "a" || role === "link") kind = "link";
    const bg = colour(cs.backgroundColor);
    const painted = paints(cs);
    // A filled control whose fill is a colour, or the strongest tone on the page, is the one meant to be pressed.
    const chroma = bg ? Math.max(bg[0], bg[1], bg[2]) - Math.min(bg[0], bg[1], bg[2]) : 0;
    const luma = bg ? 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] : 128;
    const primary = !!bg && bg[3] > 0.6 && (chroma > 60 || luma < 50 || luma > 235) && box.h >= 28;
    // A press that can only change the page it is on: never a link, a form's submit, or a new window.
    const safeClick = (kind === "button" || kind === "toggle" || kind === "tab") && tag !== "a" && tag !== "input" && tag !== "select" && !el.closest("a[href]") && !el.hasAttribute("href") && !el.hasAttribute("formaction") && !el.hasAttribute("target") && !el.hasAttribute("aria-haspopup") && role !== "combobox"
      && (tag !== "button" || type === "button" || !el.form) && !(el.closest("form") && type !== "button" && tag === "button") && !RISKY.test(`${text} ${el.getAttribute("aria-label") || ""}`) && !/location|window\.open|submit\(/.test(el.getAttribute("onclick") || "");
    let typeKind = null;
    if (field && !el.readOnly && !SECRET.test(hints)) {
      typeKind = type === "search" || role === "searchbox" || role === "combobox" || /search|filter|find|query|\bq\b/i.test(hints) ? "search" : type === "email" || /e-?mail/i.test(hints) ? "email" : type === "url" ? "url" : /name|user/i.test(hints) ? "name" : "text";
    }
    const nav = furniture(el);
    // A switch or a checkbox is filmed with the words beside it: alone it is a few pixels.
    let see = null, said = text;
    if (kind === "toggle" && box.w < 90) {
      const label = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest("label") || (el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby").split(" ")[0])) || el.parentElement;
      const l = label && visible(label) ? boxOf(label.getBoundingClientRect()) : null;
      if (l && l.w <= 460 && l.h <= 90 && (label.innerText || "").trim()) {
        const x0 = Math.min(box.x, l.x), y0 = Math.min(box.y, l.y), x1 = Math.max(box.x + box.w, l.x + l.w), y1 = Math.max(box.y + box.h, l.y + l.h);
        see = cut({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, scope);
        said = said || textOf(label);
      }
    }
    let score = { toggle: 3.2, tab: 2.6, button: 2.6, input: 2.6, select: 2, link: 0.8, pointer: 1 }[kind];
    if (painted && kind !== "input") score += 1.4;
    if (primary) score += 1;
    if (kind === "link" && painted && box.h >= 28) score += 1.2; // a link dressed as a button
    if (said) score += 0.4;
    if (box.w < 36 && !see) score -= 1.2; // a lone icon makes a poor close-up
    if (box.w >= 72 && box.h >= 30) score += 0.5;
    if (nav) score -= 1.8;
    return { ...target(el, kind), ...(see ? { see } : {}), text: said, tag, role, type, painted, primary, safeClick, typeKind, nav, score, value: field ? el.value || "" : undefined, font: parseFloat(cs.fontSize) || 14 };
  };
  let controls = [];
  const pressed = new Set();
  for (const el of root.querySelectorAll(PRESS)) { if (controls.length >= 160) break; const d = describe(el); if (d) { controls.push(d); pressed.add(el); } }
  // Things with a hand cursor that are not marked up as controls: outermost only, and nothing that wraps a real one.
  let walked = 0;
  for (const el of root.querySelectorAll("*")) {
    if (++walked > 5000 || controls.length >= 200) break;
    if (pressed.has(el) || el.closest(PRESS) || getComputedStyle(el).cursor !== "pointer") continue;
    if (el.parentElement && getComputedStyle(el.parentElement).cursor === "pointer") continue;
    if (el.querySelector(PRESS)) continue;
    const d = describe(el);
    if (d) controls.push(d);
  }
  // A control inside another (a button in a link card) is the one to film; drop the wrapper.
  controls = controls.filter((c) => !controls.some((d) => d !== c && store.els[c.i].contains(store.els[d.i]) && store.els[c.i] !== store.els[d.i]));

  // --- headings: the element for the selector, the words themselves for the frame ---
  const words = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return r.width > 1 && r.height > 1 ? cut(boxOf(r), scope) : null;
  };
  let headings = [];
  for (const el of root.querySelectorAll("h1,h2,h3,[role=heading]")) {
    if (headings.length >= 24) break;
    if (!visible(el) || furniture(el)) continue;
    const text = textOf(el);
    const box = boxOf(el.getBoundingClientRect());
    const see = words(el);
    if (text.length < 2 || !see || !within(see, view, 6) || !onTop(el, see)) continue;
    const size = parseFloat(getComputedStyle(el).fontSize) || 16;
    const level = Number((/^H(\d)$/.exec(el.tagName) || [])[1] || el.getAttribute("aria-level") || 2);
    headings.push({ ...target(el, "heading"), box, see, size, level, score: size / 12 + (level === 1 ? 2 : 0) - see.y / VH });
  }
  // No heading in sight: the largest words on the page stand in for one.
  if (!headings.length) {
    let best = null, n = 0;
    for (const el of root.querySelectorAll("p,span,div,strong,b,a,li,label,legend,caption,dt,th")) {
      if (++n > 3000) break;
      if (![...el.childNodes].some((k) => k.nodeType === 3 && k.data.trim().length > 2)) continue;
      const size = parseFloat(getComputedStyle(el).fontSize) || 0;
      if (size < 20 || (best && size <= best.size) || !visible(el) || furniture(el)) continue;
      const see = words(el);
      if (see && within(see, view, 6) && onTop(el, see)) best = { el, size, see };
    }
    if (best) headings.push({ ...target(best.el, "heading"), see: best.see, size: best.size, level: 2, score: best.size / 12 });
  }
  headings.sort((a, b) => b.score - a.score);
  const headline = headings[0] || null;

  // --- the subject: given, or the most component-like region near the top ---
  let subject = null;
  if (scoped) subject = { ...target(root, "subject"), why: "select" };
  else {
    const SEMANTIC = { MAIN: 1, SECTION: 1, ARTICLE: 1, FORM: 1, DIALOG: 1 };
    let best = null, n = 0;
    for (const el of document.body.querySelectorAll("*")) {
      if (++n > 6000) break;
      const tag = el.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "SVG" || el.closest("svg")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 240 || r.height < 140 || r.top > VH * 0.6 || r.bottom < 80) continue;
      const box = boxOf(r);
      const see = cut(box);
      if (!see) continue;
      const share = (see.w * see.h) / AREA;
      if (share < 0.06 || share > 0.82 || !visible(el) || furniture(el)) continue;
      const cs = getComputedStyle(el);
      const inside = controls.filter((c) => !c.nav && within(c.box, see)).length;
      const fields = controls.filter((c) => (c.kind === "input" || c.kind === "select") && within(c.box, see)).length;
      const card = paints(cs) && (parseFloat(cs.borderTopLeftRadius) > 0 || (cs.boxShadow && cs.boxShadow !== "none") || parseFloat(cs.borderTopWidth) > 0);
      let score = 0;
      if (headline && within(headline.see, see)) score += headline.level === 1 ? 2 : 1.2;
      score += Math.min(1.8, inside * 0.6);
      if (card) score += 2.5;
      // A component is all there: a column that runs off the bottom of the viewport is the page, not a part of it.
      if (see.h < box.h * 0.7) score -= 2;
      if (tag === "FORM" || fields >= 2) score += 1.5;
      if (SEMANTIC[tag] || /hero|card|preview|demo|panel|widget/i.test(typeof el.className === "string" ? el.className : "")) score += 1;
      score += 1 - Math.min(1, Math.abs(see.x + see.w / 2 - VW / 2) / (VW / 2));
      score += share >= 0.2 && share <= 0.62 ? 1.5 : share < 0.2 ? 1.5 * (share / 0.2) : 1.5 * ((0.82 - share) / 0.2);
      // Something must be in it to film.
      if (!inside && !(headline && within(headline.see, see)) && !el.querySelector("img,video,canvas,svg")) score -= 2;
      // Of a wrapper and the one thing that fills it, the inner is the component.
      if (!best || score > best.score + 0.01 || (Math.abs(score - best.score) <= 0.01 && best.el.contains(el))) best = { el, score, see, card };
    }
    if (best && best.score >= 4.2) subject = { ...target(best.el, "subject"), see: best.see, why: best.card ? "card" : "region", score: round(best.score) };
  }
  const frame = subject ? subject.see : view;
  for (const c of controls) { c.inSubject = within(c.box, frame); if (c.inSubject && subject) c.score += 2; c.score -= (c.box.y / VH) * 0.6; c.score = round(c.score); }
  controls.sort((a, b) => b.score - a.score);
  controls = controls.slice(0, 16);

  // --- groups: repeated sibling cards, a form, the words round the headline ---
  const groups = [];
  const rich = (el) => (el.innerText || "").trim().length >= 8 || !!el.querySelector("img,svg,video,canvas");
  let seenParents = 0;
  for (const el of root.querySelectorAll("*")) {
    if (++seenParents > 6000) break;
    if (el.children.length < 2 || el.children.length > 60 || el.closest("svg") || furniture(el)) continue;
    const kids = [];
    for (const kid of el.children) {
      const r = kid.getBoundingClientRect();
      if (r.width < 100 || r.height < 64 || r.width * r.height > AREA * 0.3) continue;
      const see = cut(boxOf(r), scope);
      // Mostly out of the picture is not a card to film.
      if (!see || see.w * see.h < r.width * r.height * 0.6 || !visible(kid)) continue;
      kids.push({ el: kid, see, w: r.width, h: r.height, painted: paints(getComputedStyle(kid)) });
    }
    if (kids.length < 2) continue;
    const alike = kids.filter((k) => k.el.tagName === kids[0].el.tagName && Math.abs(k.w - kids[0].w) <= kids[0].w * 0.12 && Math.abs(k.h - kids[0].h) <= kids[0].h * 0.25 && rich(k.el));
    if (alike.length < 2 || (alike.length < 3 && !alike.every((k) => k.painted))) continue;
    const x0 = Math.min(...alike.map((k) => k.see.x)), y0 = Math.min(...alike.map((k) => k.see.y));
    const x1 = Math.max(...alike.map((k) => k.see.x + k.see.w)), y1 = Math.max(...alike.map((k) => k.see.y + k.see.h));
    const see = { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) };
    const share = (see.w * see.h) / AREA;
    if (share < 0.05) continue;
    groups.push({ ...target(el, "cards"), see, score: round(alike.length + share * 4 + (alike.every((k) => k.painted) ? 1.5 : 0) + (within(see, frame) ? 1 : 0)), items: alike.slice(0, 4).map((k) => target(k.el, "card")) });
  }
  groups.sort((a, b) => b.score - a.score);
  // A grid inside a grid: keep the better of any two that overlap.
  for (let i = 0; i < groups.length; i++) for (let j = groups.length - 1; j > i; j--) if (cut(groups[i].see, groups[j].see)) groups.splice(j, 1);
  groups.splice(3);
  for (const form of root.querySelectorAll("form")) {
    if (groups.some((g) => g.kind === "form")) break;
    if (!visible(form) || furniture(form)) continue;
    const g = target(form, "form");
    const fields = controls.filter((c) => within(c.box, g.see)).length;
    if (fields >= 2 && g.see.w >= 200 && g.see.h >= 100 && g.see.w * g.see.h < AREA * 0.7) groups.push({ ...g, score: 3 + fields * 0.3 });
  }
  if (headline) {
    // Climb from the headline while the block stays a block: it gathers the line under it and the buttons.
    let el = store.els[headline.i], block = null;
    for (let p = el.parentElement, hops = 0; p && p !== document.body && hops < 6; p = p.parentElement, hops++) {
      const see = cut(boxOf(p.getBoundingClientRect()), scope);
      if (!see || see.w * see.h > AREA * 0.45 || (scoped && !root.contains(p))) break;
      if (see.h > headline.see.h * 1.5 && (p.innerText || "").trim().length > headline.text.length + 12) block = p;
    }
    if (block) groups.push({ ...target(block, "intro"), score: 2.5 });
  }

  // --- pictures ---
  const media = [];
  for (const el of root.querySelectorAll("img,video,canvas,svg,picture,iframe")) {
    if (media.length >= 6) break;
    if (el.parentElement.closest("svg,picture") || !visible(el) || furniture(el)) continue;
    if (el.tagName === "IMG" && !(el.complete && el.naturalWidth > 0)) continue;
    const box = boxOf(el.getBoundingClientRect());
    const see = cut(box, scope);
    if (!see || see.w < 140 || see.h < 100 || see.w * see.h < box.w * box.h * 0.55 || see.w * see.h > AREA * 0.8 || !onTop(el, see)) continue;
    media.push({ ...target(el, "media"), see, score: round(2 + ((see.w * see.h) / AREA) * 6) });
  }
  media.sort((a, b) => b.score - a.score);

  // --- the first paragraph worth reading: its opening lines ---
  let lede = null;
  // Old pages set their prose in table cells and font tags: after the paragraphs, anything that holds a run of words itself.
  const own = (el) => { let n = 0; for (const k of el.childNodes) if (k.nodeType === 3) n += k.data.trim().length; return n; };
  const prose = [...root.querySelectorAll("p"), ...[...root.querySelectorAll("div,td,font,span,article,section,li,dd,blockquote")].slice(0, 3000).filter((el) => own(el) >= 200)];
  for (const el of prose) {
    if ((el.innerText || "").trim().length < 90 || !visible(el) || furniture(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = [];
    for (const r of range.getClientRects()) { if (r.width < 4) continue; const last = lines[lines.length - 1]; if (last && Math.abs(last.top - r.top) < 4) { last.left = Math.min(last.left, r.left); last.right = Math.max(last.right, r.right); last.bottom = Math.max(last.bottom, r.bottom); } else lines.push({ top: r.top, left: r.left, right: r.right, bottom: r.bottom }); if (lines.length > 2) break; }
    if (!lines.length) continue;
    const two = lines.slice(0, 2);
    const see = cut({ x: Math.min(...two.map((l) => l.left)), y: two[0].top, w: Math.max(...two.map((l) => l.right)) - Math.min(...two.map((l) => l.left)), h: two[two.length - 1].bottom - two[0].top }, scope);
    if (!see || !within(see, view, 4) || see.w < 160 || !onTop(el, see)) continue;
    lede = { ...target(el, "text"), see, score: 2.2 };
    break;
  }

  const meta = (name) => (document.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.getAttribute("content") || "").trim();
  return {
    ui: { w: VW, h: VH }, scroll: round(window.scrollY), title: document.title || "", site: meta("og:site_name") || meta("application-name") || meta("apple-mobile-web-app-title"),
    scope, subject, headline, headings: headings.slice(0, 6), controls, groups, media, lede,
    counts: { controls: controls.length, headings: headings.length, groups: groups.length, media: media.length },
  };
};

export async function scan(page, { select = null } = {}) {
  return page.evaluate(SCAN, { select });
}

// --- comparing pictures --------------------------------------------------------------------------
// A blank page of our own with a canvas: no image library needed to tell two screenshots apart.
export async function eye(context) {
  const page = await context.newPage();
  await page.evaluate(() => {
    const load = async (b64) => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode(); const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height); };
    // The share of pixels that differ by more than the eye would notice.
    window.__diff = async (a, b) => {
      const [A, B] = [await load(a), await load(b)];
      if (A.width !== B.width || A.height !== B.height) return 1;
      let n = 0;
      for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 36) n++;
      return n / (A.data.length / 4);
    };
    // For each rect of one picture: its mean brightness, and the share of it that is not its commonest colour.
    window.__look = async (png, rects, scale) => {
      const I = await load(png);
      return rects.map((r) => {
        const x0 = Math.max(0, Math.floor(r.x * scale)), y0 = Math.max(0, Math.floor(r.y * scale)), x1 = Math.min(I.width, Math.ceil((r.x + r.w) * scale)), y1 = Math.min(I.height, Math.ceil((r.y + r.h) * scale));
        const tally = new Map();
        let luma = 0, n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = (y * I.width + x) * 4;
          luma += 0.2126 * I.data[i] + 0.7152 * I.data[i + 1] + 0.0722 * I.data[i + 2];
          const key = ((I.data[i] >> 4) << 8) | ((I.data[i + 1] >> 4) << 4) | (I.data[i + 2] >> 4);
          tally.set(key, (tally.get(key) || 0) + 1);
          n++;
        }
        if (!n) return { luma: 0, ink: 0 };
        return { luma: luma / n, ink: 1 - Math.max(...tally.values()) / n };
      });
    };
  });
  return {
    diff: (a, b) => page.evaluate(([x, y]) => window.__diff(x, y), [a, b]),
    look: (png, rects, scale = 1) => page.evaluate(([p, r, s]) => window.__look(p, r, s), [png, rects, scale]),
    close: () => page.close().catch(() => {}),
  };
}

// A picture of part of the viewport, as base64 PNG, at 1 CSS px to a pixel.
export async function snap(cdp, rect, ui, pad = 0) {
  const x = Math.max(0, Math.floor(rect.x - pad)), y = Math.max(0, Math.floor(rect.y - pad));
  const width = Math.max(1, Math.min(ui.w - x, Math.ceil(rect.w + pad * 2))), height = Math.max(1, Math.min(ui.h - y, Math.ceil(rect.h + pad * 2)));
  // The clip is in the document's coordinates, the rect in the viewport's: a page scrolled to its --select part differs.
  const at = (await cdp.send("Page.getLayoutMetrics").catch(() => null))?.cssVisualViewport ?? { pageX: 0, pageY: 0 };
  return (await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, clip: { x: x + at.pageX, y: y + at.pageY, width, height, scale: 1 } })).data;
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
// Somewhere the pointer rests over nothing that reacts: the page's own corner.
const park = (page) => page.mouse.move(1, 1);

// Really hover it, and compare a picture of it before and after. Two pictures before tell us how much the
// page moves on its own (a carousel, a video), so that is not mistaken for a reaction.
// Returns { change, noise, reacts }.
export async function hoverTest(page, cdp, eyes, t, ui) {
  await park(page);
  await pause(160);
  const before = await snap(cdp, t.box, ui, 14);
  await pause(260);
  const still = await snap(cdp, t.box, ui, 14);
  const [x, y] = mid(t.box);
  await page.mouse.move(x, y, { steps: 3 });
  await pause(380);
  const after = await snap(cdp, t.box, ui, 14);
  await park(page);
  const noise = await eyes.diff(before, still);
  const change = await eyes.diff(still, after);
  return { change, noise, reacts: change > 0.006 && change > noise * 3 + 0.003 };
}

// Type into a field the way the film will, check the words arrived, and put the field back.
export async function typeTest(page, t, text) {
  const url = page.url();
  const ok = await page.evaluate((i) => { const el = window.__cineshot?.els[i]; if (!el) return false; el.focus(); return document.activeElement === el; }, t.i);
  if (!ok) return { takes: false };
  await page.keyboard.type(text.slice(0, 3), { delay: 20 });
  await pause(200);
  const got = await page.evaluate((i) => window.__cineshot.els[i].value ?? "", t.i);
  // Put it back as it was, and tell the page so.
  for (let k = 0; k < 3; k++) await page.keyboard.press("Backspace");
  await page.evaluate((i) => window.__cineshot.els[i].blur(), t.i);
  await pause(120);
  return { takes: got.endsWith(text.slice(0, 3)) && page.url() === url };
}

// Press it for real. A press counts only if the page stayed where it was, no window opened, and something
// visibly changed. `moved` lists which of the other targets (by number) are no longer where they were, or lie
// under something: the caller decides whether that is too many. This leaves the page changed: run it last.
// Returns { changes, change, moved, why }.
export async function clickTest(page, cdp, eyes, t, others, ui) {
  const address = () => { const u = new URL(page.url()); return u.origin + u.pathname + u.search; };
  const was = address();
  let opened = false;
  const onPage = (popup) => { opened = true; popup.close().catch(() => {}); };
  page.context().on("page", onPage);
  try {
    const whole = { x: 0, y: 0, w: ui.w, h: ui.h };
    const [x, y] = mid(t.box);
    await page.mouse.move(x, y, { steps: 3 });
    await pause(300);
    const before = await snap(cdp, whole, ui);
    await pause(250);
    const still = await snap(cdp, whole, ui);
    const nearBefore = await snap(cdp, t.see ?? t.box, ui, 14);
    await pause(120);
    const near = await snap(cdp, t.see ?? t.box, ui, 14);
    await page.mouse.down();
    await pause(90);
    await page.mouse.up();
    await pause(650);
    if (opened) return { changes: false, why: "it opened a window" };
    if (address() !== was) return { changes: false, why: "it left the page", left: true };
    const after = await snap(cdp, whole, ui);
    const noise = await eyes.diff(before, still);
    const change = await eyes.diff(still, after);
    // A small switch changes a few hundred pixels of a million: look at it close as well.
    const local = await eyes.diff(near, await snap(cdp, t.see ?? t.box, ui, 14));
    const localNoise = await eyes.diff(nearBefore, near);
    if (!((change > 0.0015 && change > noise * 3 + 0.001) || (local > 0.02 && local > localNoise * 3 + 0.01))) return { changes: false, change, why: "nothing visibly changed" };
    // What moved away or went under a dialog can no longer be filmed after the press.
    const moved = await page.evaluate((list) => list.filter(({ i, box }) => {
      const el = window.__cineshot?.els[i];
      if (!el || !el.isConnected) return true;
      const r = el.getBoundingClientRect();
      if (Math.abs(r.left - box.x) > 8 || Math.abs(r.top - box.y) > 8 || Math.abs(r.width - box.w) > 16 || Math.abs(r.height - box.h) > 16) return true;
      const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
      return !hit || !(el.contains(hit) || hit.contains(el));
    }).map((o) => o.i), [t, ...others].filter((o) => o && o.i != null).map((o) => ({ i: o.i, box: o.box })));
    if (moved.includes(t.i)) return { changes: false, change, stirred: true, why: "the button itself moved or was covered" };
    return { changes: true, change, moved };
  } finally { page.context().off("page", onPage); }
}

// On a fresh load: does each selector still name exactly one element, and where?
// Returns { [selector]: { count, box } }.
export async function recheck(page, selectors) {
  return page.evaluate((list) => {
    const out = {};
    for (const sel of list) {
      try { const found = document.querySelectorAll(sel); const r = found[0]?.getBoundingClientRect(); out[sel] = { count: found.length, box: r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null }; }
      catch (e) { out[sel] = { count: 0, box: null }; }
    }
    return out;
  }, selectors);
}
