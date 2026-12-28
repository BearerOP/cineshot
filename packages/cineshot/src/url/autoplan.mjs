// Writes the plan nobody has to write by hand: looks at a live page and decides what to film.
//
//   const plan = await autoplan({ url, select, hide, ui, browser })
//
// The plan is plain JSON: edit it, then film it with `cineshot plan.json`.
//
// How it decides (scan.mjs does the looking):
//   1. the subject: --select, or the most component-like region near the top of the viewport
//   2. what reacts: the likeliest controls are really hovered, and kept if a picture of them changes
//   3. three to five beats, 10 to 14 s: open close on the control that reacts (else the headline), a medium
//      on a group, a second detail, and out wide on the subject
//   4. at most one press, only on a button that cannot leave the page, and typing only into a plain field
//   5. a second, fresh load in the dark colour scheme: every selector must name one element again (one that
//      does not is replaced by the rectangle measured here), and the page shows whether it has a dark theme
// A page it can make nothing of still gets a film: three plain beats on what the viewport shows.
import { createHash } from "node:crypto";
import { launch } from "../shoot.mjs";
import { defaultTakes } from "../takes.mjs";
import { CONTEXT, loadPage } from "./load.mjs";
import { clickTest, eye, hoverTest, recheck, scan, snap, typeTest } from "./scan.mjs";

const round = (n, to = 10) => Math.round(n * to) / to;
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const apart = (a, b) => Math.hypot(mid(a)[0] - mid(b)[0], mid(a)[1] - mid(b)[1]);
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const rect = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
const cap = (promise, ms, what) => Promise.race([promise, new Promise((_, fail) => setTimeout(() => fail(new Error(`${what} took more than ${ms / 1000}s`)), ms).unref())]);

// The takes worth shooting for the themes a page has: a page with no dark theme is a light page on a black
// stage in the dark styles, so it gets none of those.
// (takes.mjs decides, so the CLI and this agree: only a light-only page loses takes.)
export function takesFor(themes = ["light", "dark"]) {
  return defaultTakes(undefined, themes);
}

// The fields of a beat that frame target t at this scale. The engine measures the element's own box from the
// selector; when the part worth framing (t.see) is smaller or off its centre, the offset and the fill say so.
// `at` is that rectangle as measured here: what to film if the selector ever stops matching.
function aim(t, scale) {
  const see = t.see ?? t.box;
  // A part of something many screens tall (an article's one table cell) is filmed where it is: an offset of
  // thousands of px from the element's centre would move with every image that loads late.
  if (!t.sel || t.box.h > 2400 || t.box.w > 3800) return { on: rect(see), at: rect(see) };
  const beat = { on: t.sel, at: rect(see) };
  const [bx, by] = mid(t.box), [sx, sy] = mid(see);
  if (Math.abs(sx - bx) > 6 || Math.abs(sy - by) > 6) beat.offset = [Math.round(sx - bx), Math.round(sy - by)];
  // The part to frame, not a fill worked out for one scale: every style then frames it its own way (the long-lens
  // styles stand further back, a second seed stands back or comes closer).
  if (Math.abs(see.w - t.box.w) > t.box.w * 0.15 || Math.abs(see.h - t.box.h) > t.box.h * 0.15) beat.frame = [Math.round(see.w), Math.round(see.h)];
  return beat;
}
// A target as a place for the camera to drift or the focus to go: its selector if its box is the thing, else a point.
const point = (t) => (t.sel && apart(t.box, t.see ?? t.box) < 8 ? t.sel : mid(t.see ?? t.box).map(Math.round));
const closeScale = (t, other) => {
  const see = t.see ?? t.box;
  const tight = see.w <= 420 && see.h <= 150;
  if (t.kind === "media" || t.kind === "card" || t.kind === "text") return see.w > 760 ? "medium" : "macro";
  if (!tight) return "macro";
  return other === "xmacro" ? "macro" : "xmacro";
};

function typed(t, seen) {
  if (t.typeKind === "email") return "hello@example.com";
  if (t.typeKind === "url") return "example.com";
  if (t.typeKind === "name") return "Alex Morgan";
  if (t.typeKind === "search") return ((seen.headline?.text ?? seen.title ?? "").match(/[A-Za-z]{4,12}/g) ?? ["design"])[0].toLowerCase();
  return "Hello there";
}

// Who is in the film: an opener, a group, a second detail, perhaps a third, and the subject for the wide.
// Pure: the scan and what the tests found in, the cast out.
export function cast(seen) {
  const view = { x: 0, y: 0, w: seen.ui.w, h: seen.ui.h };
  const frame = seen.subject?.see ?? view;
  // Nothing empty, and nothing on the viewport's bottom edge: a close-up there is half slab, half floor.
  const live = (t) => t && !t.empty && mid(t.see ?? t.box)[1] <= seen.ui.h - 36;
  const controls = seen.controls.filter(live).map((c) => ({ ...c, rank: c.score + (c.reacts ? 2.5 + Math.min(1.5, (c.change ?? 0) * 8) : 0) + (c.types ? 4.5 : 0) + (c.clicks ? 5 : 0) }));
  const headline = live(seen.headline) && (!seen.subject || overlap(seen.headline.see, frame) > 0) ? { ...seen.headline, rank: 6.5 } : null;
  const media = seen.media.filter(live).map((m) => ({ ...m, rank: Math.min(5, m.score) }));
  const cards = seen.groups.find((g) => g.kind === "cards" && live(g));
  const details = [...controls, ...(headline ? [headline] : []), ...media, ...(cards?.items?.[0] ? [{ ...cards.items[0], rank: 3.6, next: cards.items[1] }] : []), ...(live(seen.lede) ? [{ ...seen.lede, rank: 2.6 }] : [])];

  // Open on the control that answers (a press before typing before a hover), else the headline, else the best there is.
  const tier = (c) => (c.clicks ? 3 : c.types ? 2 : 1);
  const answering = controls.filter((c) => (c.reacts || c.types || c.clicks) && c.rank >= 4 && !c.nav).sort((a, b) => tier(b) - tier(a) || b.rank - a.rank)[0];
  const opener = answering ?? headline ?? details.filter((d) => d.rank >= 2.5).sort((a, b) => b.rank - a.rank)[0] ?? null;
  if (!opener) return null;

  // The next details: somewhere else on the page, and preferably another kind of thing.
  const far = (d, list) => list.every((o) => d.i !== o.i && apart(d.see, o.see) >= 120 && overlap(d.see, o.see) < Math.min(d.see.w * d.see.h, o.see.w * o.see.h) * 0.4);
  const pickNext = (taken) => details.filter((d) => d.rank >= 2.5 && !d.nav && far(d, taken)).map((d) => ({ ...d, want: d.rank + (taken.some((o) => o.kind === d.kind) ? -1.2 : 0.6) })).sort((a, b) => b.want - a.want)[0] ?? null;
  // The headline is in every film that has one: if it did not open the film, it is the second detail.
  const second = (headline && opener.i !== headline.i && far(headline, [opener]) ? headline : null) ?? pickNext([opener]);
  const third = second ? pickNext([opener, second]) : null;

  // The medium: repeated cards, else the words round the headline, else a form, else the two details together.
  const whole = frame.w * frame.h;
  const fits = (g) => live(g) && g.see.w >= 200 && g.see.h >= 140 && mid(g.see)[1] <= seen.ui.h * 0.85 && g.see.w * g.see.h < whole * 0.8;
  let group = seen.groups.find((g) => g.kind === "cards" && fits(g)) ?? seen.groups.find((g) => g.kind === "intro" && fits(g)) ?? seen.groups.find((g) => g.kind === "form" && fits(g)) ?? null;
  if (!group && second && apart(opener.see, second.see) < 620) {
    const x0 = Math.min(opener.see.x, second.see.x), y0 = Math.min(opener.see.y, second.see.y), x1 = Math.max(opener.see.x + opener.see.w, second.see.x + second.see.w), y1 = Math.max(opener.see.y + opener.see.h, second.see.y + second.see.h);
    group = { kind: "pair", sel: opener.sel, box: opener.box, see: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
  }
  group ??= seen.subject ? { ...seen.subject, kind: "subject" } : { kind: "view", sel: null, box: view, see: view };
  const subject = seen.subject ?? { kind: "view", sel: null, box: view, see: view };
  return { opener, group, second, third: third && third.rank >= 4 ? third : null, subject };
}

// The cast and what each of them does → beats and actions.
export function compose({ opener, group, second, third, subject }) {
  const shots = [];
  const close = (t, other) => {
    const scale = closeScale(t, other);
    const act = t.types ? "type" : t.clicks ? "click" : t.reacts ? "hover" : null;
    const len = act === "type" ? round(1.3 + t.types.length / 12.5 + 1.5) : act === "click" ? 3.8 : act === "hover" ? 3.2 : 2.8;
    return { t, scale, len, act };
  };
  const first = close(opener);
  shots.push(first);
  shots.push({ t: group, scale: "medium", len: 3, toward: second });
  if (second) shots.push(close(second, first.scale));
  if (third) { const prev = shots[shots.length - 1]; const s = close(third, prev.scale); if (s.scale === prev.scale) s.scale = prev.scale === "macro" ? "medium" : "macro"; s.len = Math.min(s.len, 2.6); shots.push(s); }
  shots.push({ t: subject, scale: "wide", len: 3.4 });
  // Ten to fourteen seconds: drop the third detail before squeezing, stretch a short film evenly.
  const total = () => shots.reduce((s, b) => s + b.len, 0);
  if (total() > 15.6 && third) { shots.splice(shots.length - 2, 1); third = null; }
  const k = total() < 10.2 ? 10.2 / total() : total() > 14 ? 14 / total() : 1;
  if (k !== 1) for (const s of shots) if (s.act !== "type" || k > 1) s.len = round(s.len * k);

  const beats = [], actions = [];
  let at = 0;
  for (const s of shots) {
    const beat = { len: s.len, ...aim(s.t, s.scale), scale: s.scale };
    if (s.toward && s.t.kind !== "pair") beat.toward = point(s.toward);
    // A card with a neighbour: the focus slides from one to the next.
    if (s.t.next && !s.act) beat.rack = { to: point(s.t.next), at: round(s.len * 0.5), dur: 0.7 };
    if (s.act) {
      const to = s.t.sel ?? mid(s.t.box).map(Math.round);
      // The pointer arrives early in the shot; the press or the first key lands with the camera already on it.
      actions.push({ at: round(at + 0.4, 100), do: "move", to, dur: 0.6 });
      if (s.act === "click") actions.push({ at: round(at + Math.max(1.5, s.len * 0.45), 100), do: "click", to });
      if (s.act === "type") actions.push({ at: round(at + 1.1, 100), do: "click", to }, { at: round(at + 1.3, 100), do: "type", text: s.t.types, ...(s.t.sel ? { into: s.t.sel } : {}) });
      beat.still = s.act === "type" ? 0.9 : 0.8;
    }
    beats.push(beat);
    at += s.len;
  }
  // The pointer is off the page for the wide, so no hover is left standing in it.
  if (actions.length) actions.push({ at: round(at - shots[shots.length - 1].len, 100), do: "leave" });
  return { beats, actions, roles: { opener, group, second, third, subject } };
}

// The product or page name for the closing card: the site's own name if it gives one, else the part of the
// title that carries the hostname, else the title's first part.
function lineFor(title, site, host) {
  const parts = title.split(/\s+[|–—·•:]\s+|\s+-\s+/).map((s) => s.trim()).filter(Boolean);
  const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const label = flat(host.split(".").slice(-2, -1)[0] ?? host);
  const named = parts.find((p) => label.length > 2 && flat(p).includes(label) && p.length <= 32);
  const line = (site && site.length <= 32 ? site : null) ?? named ?? parts.find((p) => p.length <= 40) ?? parts[0] ?? host;
  return line.slice(0, 48);
}

export async function autoplan({ url, select = null, hide = [], ui = { w: 1280, h: 800 }, browser = null, warn = () => {} } = {}) {
  const own = browser ?? (await launch());
  const context = await own.newContext({ ...CONTEXT, viewport: { width: ui.w, height: ui.h }, deviceScaleFactor: 1, colorScheme: "light" });
  let dark = null;
  try {
    const page = await context.newPage();
    const loaded = await loadPage(page, { url, hide, select, warn });
    // Said, because it is a press nobody asked for by name: the shoot will do the same on its own load.
    if (loaded.consent?.length) warn(`pressed ${loaded.consent.map((w) => `"${w}"`).join(", ")} on the page's consent banner`);
    // A page on disk has no host: it goes by its file's name (its folder's, for an index.html).
    const address = new URL(url);
    const onDisk = address.protocol === "file:" ? decodeURIComponent(address.pathname).split("/").filter(Boolean) : null;
    const host = address.hostname.replace(/^www\./, "") || (onDisk?.length ? (/^index\.x?html?$/i.test(onDisk.at(-1)) && onDisk.length > 1 ? onDisk.at(-2) : onDisk.at(-1).replace(/\.x?html?$/i, "")) : "page");
    const title = (await page.title().catch(() => "")) || host;
    const key = createHash("sha1").update(`${url}\n${select ?? ""}`).digest("hex").slice(0, 10);
    const name = `${host.replace(/[^a-z0-9]+/gi, "-")}-${key.slice(0, 6)}`.toLowerCase();
    // What the viewport shows, as a rectangle: "body" would be the whole height of a long page.
    const on = select ?? { x: 0, y: 0, w: ui.w, h: ui.h };
    const plan = {
      name, key, title, line: lineFor(title, "", host), sub: onDisk ? "" : host,
      live: true, select, hide, ui, themes: ["light", "dark"],
      scene: { url, beats: [{ len: 3.4, on, scale: "medium" }, { len: 3.2, on, scale: "macro" }, { len: 3.6, on, scale: "wide" }], actions: [] },
    };
    const whole = { x: 0, y: 0, w: ui.w, h: ui.h };
    const targets = new Map(); // selector → the target it was built for
    let lightLuma = null;

    // --- look, test, decide. Anything that goes wrong here leaves the plain plan standing. ---
    try {
      await cap((async () => {
        const seen = await scan(page, { select });
        plan.line = lineFor(title, seen.site, host);
        const cdp = await context.newCDPSession(page);
        const eyes = await eye(context);
        // One picture of the page: which candidates have anything in them, and how bright the page is.
        const first = await snap(cdp, whole, ui);
        const all = [seen.subject, seen.headline, seen.lede, ...seen.controls, ...seen.groups, ...seen.groups.flatMap((g) => g.items ?? []), ...seen.media].filter(Boolean);
        const looks = await eyes.look(first, [whole, ...all.map((t) => t.see)]);
        lightLuma = looks[0].luma;
        // One flat colour from edge to edge: said, because the film will be of that and nothing else.
        if (looks[0].ink < 0.0005) warn("the first screen of the page is blank: one flat colour, nothing drawn on it (still loading, or behind a sign-in?)");
        all.forEach((t, i) => { t.ink = round(looks[i + 1].ink, 1000); t.empty = looks[i + 1].ink < (t.kind === "subject" ? 0.004 : 0.012); });

        // Hover the likeliest few for real.
        const tested = [];
        for (const c of seen.controls.filter((c) => !c.empty && c.score >= 2).slice(0, 6)) {
          const got = await hoverTest(page, cdp, eyes, c, ui).catch(() => null);
          if (!got) continue;
          Object.assign(c, { reacts: got.reacts, change: round(got.change, 1000) });
          tested.push(c);
        }
        // Typing: only a plain field that takes the words.
        for (const t of seen.controls.filter((c) => c.typeKind && !c.empty && c.score >= 3).slice(0, 2)) {
          const text = typed(t, seen);
          const got = await typeTest(page, t, text).catch(() => ({ takes: false }));
          if (got.takes) t.types = text;
        }
        // One press at most, tried last because it changes the page: switches and tabs first, then buttons.
        const pressed = [];
        const order = { toggle: 0, tab: 1, button: 2 };
        for (const t of seen.controls.filter((c) => c.safeClick && !c.nav && !c.empty && !c.types && c.score >= 3).sort((a, b) => order[a.kind] - order[b.kind] || b.score - a.score).slice(0, 2)) {
          const got = await clickTest(page, cdp, eyes, t, all.filter((o) => o !== t), ui).catch((error) => ({ changes: false, why: error.message.split("\n")[0] }));
          pressed.push(t);
          // A press that pushes the subject or much of the page about (a dialog, a drawer) leaves little to film.
          const moved = new Set(got.moved ?? []);
          if (got.changes && ((seen.subject && moved.has(seen.subject.i)) || moved.size > all.length * 0.3)) { got.changes = false; got.stirred = true; got.why = "it moved or covered too much of the page"; }
          t.clicks = got.changes;
          if (got.changes) { for (const o of all) if (moved.has(o.i)) o.empty = true; break; }
          t.clickWhy = got.why;
          if (got.left || got.stirred) break; // the page is no longer the one that was scanned
        }
        await eyes.close();
        const who = cast(seen);
        if (!who) { warn("found nothing to single out on the page: planned plainly"); return; }
        const others = [who.opener, who.group, who.second, who.third, who.subject].filter(Boolean);

        const made = compose(who);
        plan.scene.beats = made.beats;
        plan.scene.actions = made.actions;
        for (const t of [...others, ...others.map((o) => o.next).filter(Boolean)]) if (t.sel) targets.set(t.sel, t);
        // What was found and tried, for whoever edits the plan. Nothing reads it.
        plan.auto = {
          subject: seen.subject ? { on: seen.subject.sel, why: seen.subject.why } : null,
          cast: Object.fromEntries(Object.entries(made.roles).filter(([, t]) => t).map(([role, t]) => [role, `${t.kind}${t.text ? `: ${t.text.slice(0, 40)}` : ""}`])),
          hovered: tested.map((c) => ({ on: c.sel, text: c.text.slice(0, 32), reacts: !!c.reacts })),
          pressed: pressed.map((t) => ({ on: t.sel, text: t.text.slice(0, 32), kept: !!t.clicks, ...(t.clickWhy ? { why: t.clickWhy } : {}) })),
          luma: { light: Math.round(lightLuma) },
          page: { consent: loaded.consent, videos: loaded.videos, hidden: loaded.hidden + loaded.bubbles },
        };
      })(), 75000, "looking at the page");
    } catch (error) { warn(`planned plainly: ${error.message.split("\n")[0]}`); }

    // --- a fresh load, as the dark styles will make it: are the targets still there, and is there a dark theme? ---
    try {
      await cap((async () => {
        dark = await own.newContext({ ...CONTEXT, viewport: { width: ui.w, height: ui.h }, deviceScaleFactor: 1, colorScheme: "dark" });
        const again = await dark.newPage();
        await loadPage(again, { url, hide, select, warn: () => {} });
        const used = [...new Set([...plan.scene.beats.flatMap((b) => [b.on, b.toward, b.focus, b.rack?.to]), ...plan.scene.actions.flatMap((a) => [a.to, a.into])].filter((s) => typeof s === "string" && s !== select))];
        const found = await recheck(again, used);
        const lost = new Set(used.filter((s) => { const f = found[s]; return !f || f.count !== 1 || !f.box || f.box.w < 2 || f.box.h < 2 || f.box.x > ui.w || f.box.y > ui.h || f.box.x + f.box.w < 0 || f.box.y + f.box.h < 0; }));
        if (lost.size) {
          warn(`${lost.size} selector${lost.size > 1 ? "s" : ""} did not survive a fresh load, filmed by position instead: ${[...lost].join(", ")}`);
          const spot = (s) => { const t = targets.get(s); return t ? mid(t.see ?? t.box).map(Math.round) : null; };
          for (const b of plan.scene.beats) {
            if (typeof b.on === "string" && lost.has(b.on)) { b.on = b.at; delete b.offset; delete b.frame; }
            if (typeof b.toward === "string" && lost.has(b.toward)) { const p = spot(b.toward); if (p) b.toward = p; else delete b.toward; }
            if (typeof b.rack?.to === "string" && lost.has(b.rack.to)) { const p = spot(b.rack.to); if (p) b.rack.to = p; else delete b.rack; }
          }
          plan.scene.actions = plan.scene.actions.flatMap((a) => {
            if (typeof a.into === "string" && lost.has(a.into)) { const { into, ...rest } = a; a = rest; }
            if (typeof a.to === "string" && lost.has(a.to)) { const p = spot(a.to); return p ? [{ ...a, to: p }] : []; }
            return [a];
          });
        }
        const cdp = await dark.newCDPSession(again);
        const darkShot = await snap(cdp, whole, ui);
        const eyes = await eye(dark);
        const [look] = await eyes.look(darkShot, [whole]);
        if (lightLuma == null) { const e = await eye(context); [{ luma: lightLuma }] = await e.look(await snap(await context.newCDPSession(page), whole, ui), [whole]); }
        // A page that is dark already has only its dark look; one that darkens when asked has both.
        plan.themes = lightLuma < 100 ? ["dark"] : look.luma < lightLuma - 50 ? ["light", "dark"] : ["light"];
        if (plan.auto) plan.auto.luma.dark = Math.round(look.luma);
      })(), 60000, "the second look");
    } catch (error) { warn(`could not check the plan on a fresh load: ${error.message.split("\n")[0]}`); }
    return plan;
  } finally {
    await dark?.close().catch(() => {});
    await context.close().catch(() => {});
    if (!browser) await own.close().catch(() => {});
  }
}
