// Shoots one film: a film object made by direct(), or written by hand.
//
//   import { shoot } from "cineshot"
//   await shoot(film, { quality: "draft", out: "film.mp4" })
//
//   quality  "draft"  960x540, 30 fps, quick: the take to choose from
//            "final"  1920x1080, 60 fps (the default)
//            "fine"   drawn at 3840x2160 and scaled down, with motion blur: slow, for the chosen take
//   stills   one picture from the middle of every shot and a contact sheet, no film
//
// Every frame is drawn for its own moment against a clock this script owns, so a render is the same
// on every run and no frame is ever dropped.
//
// A scene is filmed in one of four ways, reported as its tier:
//   "stage"  a page of our own (the film's folders): it performs, a missing target fails the scene
//   "live"   a stranger's page (scene.live): it performs on our clock; it cannot navigate away, and a
//            missing target is a warning
//   "still"  a live page that will not hold still or throws when stepped (or scene.still: true): one
//            sharp picture a shot, only the camera moves, actions are skipped. scene.still: false
//            skips the check and films it live whatever it does.
//   "card"   the line of copy at the end
import { spawn, spawnSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTEXT, loadPage } from "./url/load.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE = dirname(HERE);
const BROWSER = join(HERE, "browser");
const ASSETS = join(PACKAGE, "assets");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
export const FFMPEG = spawnSync("ffmpeg", ["-version"]).status === 0 ? "ffmpeg" : require("ffmpeg-static");

// Chrome if it is installed, else Playwright's own Chromium (npx playwright-core install chromium).
// opts: args (more flags; CINESHOT_CHROME_ARGS in the environment adds its own, split on spaces),
//       handleSIGINT / handleSIGTERM / handleSIGHUP: false when the caller stops the browser itself,
//       gl: false to take the browser as it comes (see below), warn
//
// A machine with no GPU (a CI runner, Playwright's headless shell anywhere) composites in plain software, and
// that draws the tilted plane wrongly: the slab goes missing, rows come back mirrored, and the file looks fine.
// So the browser is asked how it composites, and one that says "software" is started again drawing through GL
// on the CPU (SwiftShader): right, and several times slower.
const GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
export async function launch(opts = {}) {
  const warn = opts.warn ?? (() => {});
  const extra = [...(process.env.CINESHOT_CHROME_ARGS ?? "").split(/\s+/).filter(Boolean), ...(opts.args ?? [])];
  const signals = Object.fromEntries(["handleSIGINT", "handleSIGTERM", "handleSIGHUP"].filter((k) => opts[k] != null).map((k) => [k, opts[k]]));
  const start = async (more) => {
    const options = { headless: true, ...signals, args: ["--hide-scrollbars", "--autoplay-policy=no-user-gesture-required", ...more] };
    try { return await chromium.launch({ ...options, channel: "chrome" }); }
    catch {
      try { return await chromium.launch(options); }
      catch (error) { throw new Error(`No browser to film with. Install Chrome, or run: npx playwright-core install chromium\n${error.message.split("\n")[0]}`); }
    }
  };
  const browser = await start(extra);
  if (opts.gl === false || extra.some((a) => a.startsWith("--use-angle") || a.startsWith("--use-gl"))) return browser;
  if ((await compositing(browser)) !== "disabled_software") return browser;
  await browser.close().catch(() => {});
  const again = await start([...extra, ...GL]);
  if ((await compositing(again)) === "disabled_software") warn("this browser composites in plain software and would not be moved off it: close shots may come out wrong (a missing slab, mirrored rows). Check them.");
  else warn("this machine's browser has no GPU to composite with: drawing through GL on the CPU instead (slower, and the picture is right)");
  return again;
}
// How a browser composites: "enabled" (a GPU, or GL on the CPU), "disabled_software", or null if it will not say.
export async function compositing(browser) {
  try {
    const session = await browser.newBrowserCDPSession();
    const info = await Promise.race([session.send("SystemInfo.getInfo"), new Promise((done) => setTimeout(done, 5000, null))]);
    await session.detach().catch(() => {});
    return info?.gpu?.featureStatus?.gpu_compositing ?? null;
  } catch { return null; }
}

// Freezes a stage: from here its animations move only when stepped. Runs in the page; on a live page it is
// also run at the start of any document that replaces it (again), and makes the page unable to leave.
function FREEZE({ live, again }) {
  if (again && (window !== window.top || window.__step)) return;
  const seen = new WeakSet();
  window.__step = (dt, fresh = true) => {
    for (const animation of document.getAnimations()) {
      // An animation driven by scrolling has no time to set (setting one throws): it follows the page by itself.
      if (animation.timeline && !(animation.timeline instanceof DocumentTimeline)) continue;
      try {
        if (!seen.has(animation)) {
          seen.add(animation);
          animation.pause();
          if (fresh) animation.currentTime = 0;
        }
        const time = Number(animation.currentTime ?? 0) + dt;
        const end = animation.effect?.getComputedTiming().endTime;
        if (Number.isFinite(Number(end)) && time >= Number(end)) animation.finish();
        else animation.currentTime = time;
      } catch (error) {
        // On a page we did not write, one animation that will not be stepped must not stop the film.
        if (!live) throw error;
      }
    }
  };
  window.__step(0, false);
  window.__frozen = true;
  const proto = Animation.prototype;
  const startTime = Object.getOwnPropertyDescriptor(proto, "startTime");
  Object.defineProperty(proto, "startTime", { ...startTime, set() {} });
  proto.play = function () {};
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const animation = animate.apply(this, args);
    animation.pause();
    return animation;
  };
  // A rect in UI px: a selector, "text=some words" for a run of text, [x, y], or a rect { x, y, w, h } as it is.
  // Null for anything that is not there, a selector that is not one included.
  window.__rect = (target) => {
    if (Array.isArray(target)) return { x: Number(target[0]) || 0, y: Number(target[1]) || 0, w: 0, h: 0 };
    if (target && typeof target === "object") return { x: Number(target.x) || 0, y: Number(target.y) || 0, w: Number(target.w ?? target.width) || 0, h: Number(target.h ?? target.height) || 0 };
    if (typeof target !== "string" || !target) return null;
    let rect = null;
    if (target.startsWith("text=")) {
      const want = target.slice(5);
      const walker = document.body && want ? document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT) : null;
      for (let node = walker?.nextNode(); node && !rect; node = walker.nextNode()) {
        const at = node.data.indexOf(want);
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + want.length);
        const r = range.getBoundingClientRect();
        if (r.width && r.height) rect = r;
      }
    } else {
      try {
        rect = document.querySelector(target)?.getBoundingClientRect() ?? null;
        // On a page we did not write the first match is often a hidden twin (a mobile menu): take the first with a size.
        if (live && rect && !rect.width && !rect.height) for (const node of document.querySelectorAll(target)) { const r = node.getBoundingClientRect(); if (r.width || r.height) { rect = r; break; } }
      } catch { rect = null; }
    }
    return rect && { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
  };
  if (live) {
    // A press may do anything the page does in place; it may not take the page somewhere else. A link that leads
    // away is stopped before the page's own router hears of it; one that points into this page is left alone.
    const leaves = (event) => {
      const link = event.composedPath().find((n) => n?.nodeType === 1 && (n.localName === "a" || n.localName === "area") && n.hasAttribute("href"));
      if (!link) return false;
      const href = typeof link.href === "string" ? link.href : link.href?.baseVal ?? link.getAttribute("href");
      let to; try { to = new URL(href, document.baseURI); } catch { return false; }
      if (to.protocol === "javascript:") return false;
      return to.href.split("#")[0] !== location.href.split("#")[0] || !to.hash || link.target === "_blank";
    };
    for (const type of ["click", "auxclick"]) window.addEventListener(type, (event) => { if (leaves(event)) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
    window.addEventListener("submit", (event) => event.preventDefault(), true);
    HTMLFormElement.prototype.submit = function () {};
    window.open = () => null;
  }
  window.__t0 = performance.now();
}

export const QUALITY = {
  draft: { dsf: 0.5, fps: 30, sub: 1, crf: 23, shot: "jpeg" },
  final: { dsf: 1, fps: 60, sub: 1, crf: 16, shot: "png" },
  fine: { dsf: 2, fps: 60, sub: 2, crf: 15, shot: "png" },
};

// opts: quality, stills, out, scenes ([1, 3]), mblur, jobs, base (folder film.serve is relative to),
//       roots (more folders to serve), log, warn, browser (one to reuse; it is then left open),
//       trace (called with every set of pictures taken of the page: their rects and pixel sizes; and, once a scene
//       of a film, with { frame: [w, h] of the frames handed to ffmpeg, perSecond, out: [w, h, fps] })
// Returns { out, sheet, stills, seconds, width, height, fps, took, tiers, tier }. Throws if any scene fails.
// tiers: one per scene shot, in order. tier: "still" if any live scene fell back to stills, else "live", else "stage".
export async function shoot(film, opts = {}) {
  const log = opts.log ?? console.log;
  const warn = opts.warn ?? console.error;
  const stills = !!opts.stills;
  const quality = opts.quality ?? "final";
  const Q = { ...QUALITY[quality] };
  if (!QUALITY[quality]) throw new Error(`No such quality: ${quality}`);
  if (opts.mblur) Q.sub = Number(opts.mblur);
  const FW = film.frame?.w ?? 1920;
  const FH = film.frame?.h ?? 1080;
  const even = (n) => Math.round(n / 2) * 2;
  const outW = even(quality === "draft" ? FW / 2 : FW);
  const outH = even(quality === "draft" ? FH / 2 : FH);
  const fps = Q.fps;
  const out = resolve(opts.out ?? film.out ?? `${film.name ?? "film"}.mp4`);
  const work = out.replace(/\.mp4$/, "") + ".work";
  mkdirSync(work, { recursive: true });
  const only = opts.scenes ?? null;
  const base = resolve(opts.base ?? ".");

  // --- a small server: the film's own folders, in order, then the compositor and its fonts ---
  const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".json": "application/json", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ico": "image/x-icon" };
  const roots = [...(film.serve ?? []).map((p) => resolve(base, p)), ...(opts.roots ?? []).map((p) => resolve(p)), BROWSER, ASSETS];
  const server = http.createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    for (const root of roots) {
      const file = join(root, path);
      if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) continue;
      const size = statSync(file).size;
      const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
      if (range) {
        const from = Number(range[1]);
        const to = range[2] ? Number(range[2]) : size - 1;
        res.writeHead(206, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "content-range": `bytes ${from}-${to}/${size}`, "accept-ranges": "bytes", "content-length": to - from + 1 });
        return createReadStream(file, { start: from, end: to }).pipe(res);
      }
      res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "content-length": size, "accept-ranges": "bytes" });
      return createReadStream(file).pipe(res);
    }
    res.writeHead(404).end();
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const ORIGIN = `http://127.0.0.1:${server.address().port}`;

  // --- maths ----------------------------------------------------------------------------------
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  // An arrival over the first third that hands off to a constant drift: never a full stop.
  const arrive = (u) => 0.65 * u + 0.35 * (1 - Math.pow(1 - u, 3));
  const pair = (v, add = 0) => (Array.isArray(v) ? v : [v, v + add]);
  const SCALES = {
    xmacro: { fill: 0.92, band: 0.07, near: 13, far: 20, max: 24, P: 1200, min: 3.2, max_: 7 },
    macro: { fill: 0.66, band: 0.12, near: 9, far: 16, max: 20, P: 1300, min: 2, max_: 4.6 },
    medium: { fill: 0.46, band: 0.22, near: 6, far: 11, max: 14, P: 1400, min: 1.2, max_: 2.8 },
    wide: { fill: 0.9, band: 0.6, near: 2, far: 5, max: 6, P: 2000, min: 0.5, max_: 1.4 },
  };

  const REVEAL_SCAN = existsSync(join(BROWSER, "reveal-scan.js")) ? readFileSync(join(BROWSER, "reveal-scan.js"), "utf8").replace(/^\s*\/\/.*$/gm, "").trim().replace(/;$/, "") : "() => null";

  const browser = opts.browser ?? (await launch({ warn }));

  // --- one scene: the page performs flat, the compositor films it ------------------------------
  async function shootScene(scene, index) {
    const open = { contexts: [], ffmpeg: null };
    try { return await shootSceneIn(scene, index, open); }
    catch (error) { open.stopped = true; open.ffmpeg?.stdin.destroy(); open.ffmpeg?.kill(); throw error; }
    finally { for (const c of open.contexts) await c.close().catch(() => {}); }
  }
  async function shootSceneIn(scene, index, open) {
    const length = scene.shots.reduce((sum, shot) => sum + shot.len, 0);
    const dark = (scene.stage ?? film.stage) === "dark";
    const ui = scene.ui ?? film.ui ?? { w: 1280, h: 800 };
    const slab = scene.slab ?? film.slab ?? true;
    const tag = `scene ${index + 1}`;
    // The stage's own pixel ratio: 2 makes a live page pick its sharper images and canvases.
    // (It plays no part in the size of a capture: a clip's scale is in picture px to a CSS px whatever the ratio.
    // Measured: a 100x50 clip at scale 3 comes back 300x150 at ratio 1 and at ratio 2.)
    const sdsf = scene.dsf ?? (scene.live ? 2 : 1);
    const said = new Set();
    const once = (message) => { if (said.has(message) || said.size >= 6) return; said.add(message); warn(`  ${tag}: ${message}`); };
    let thrown = 0;
    let tier = scene.card ? "card" : scene.live ? "live" : "stage";

    // The compositor: the frame, the camera, the stage.
    const compContext = await browser.newContext({ viewport: { width: FW, height: FH }, deviceScaleFactor: Q.dsf });
    open.contexts.push(compContext);
    const comp = await compContext.newPage();
    comp.on("pageerror", (error) => warn(`  ${tag}: compositor error: ${error.message}`));
    await comp.goto(`${ORIGIN}/comp.html`, { waitUntil: "networkidle" });
    await comp.evaluate(() => document.fonts.load("500 90px Geist").then(() => document.fonts.ready));
    await comp.evaluate((config) => window.__cine.install(config), { stage: dark ? "dark" : "light", ui, slab, radius: scene.radius ?? film.radius, ground: scene.ground ?? film.ground, ink: film.ink, font: film.font, groundFlat: scene.groundFlat ?? film.groundFlat });
    const compCdp = await compContext.newCDPSession(comp);

    // The stage: the real component, flat, at its own size, on a clock this script owns.
    let context = null, page = null, cdp = null;
    if (!scene.card) {
      context = await browser.newContext({ ...(scene.live ? CONTEXT : {}), viewport: { width: ui.w, height: ui.h }, deviceScaleFactor: sdsf, colorScheme: scene.theme ?? (dark ? "dark" : "light"), reducedMotion: "no-preference" });
      open.contexts.push(context);
      page = await context.newPage();
      cdp = await context.newCDPSession(page);
      // A stranger's page may throw all day (analytics, blocked workers): each complaint once, and six at most.
      page.on("pageerror", (error) => { thrown++; if (scene.live) once(`page error: ${error.message.split("\n")[0].slice(0, 160)}`); else warn(`  ${tag}: page error: ${error.message}`); });
      await page.clock.install();
      // Animation frames: one per stepped frame, whatever its length. (The fake clock alone fires them on a fixed
      // 16 ms grid, so springs and canvas loops would move by an uneven amount each frame.) Random numbers are seeded.
      await context.addInitScript(() => {
        const real = window.requestAnimationFrame.bind(window);
        const queue = new Map();
        let id = 0;
        window.__flush = () => {
          const run = [...queue.values()];
          queue.clear();
          const now = performance.now();
          for (const cb of run) { try { cb(now); } catch (error) { window.__threw = (window.__threw ?? 0) + 1; console.error(error); } }
        };
        // One real frame for all that is waiting, however many asked. (One each, and a page with two loops of its own
        // runs both once for every request: twice as many every frame, until the page stops answering.)
        let due = false;
        window.requestAnimationFrame = (cb) => { queue.set(++id, cb); if (!window.__frozen && !due) { due = true; real(() => { due = false; if (!window.__frozen) window.__flush(); }); } return id; };
        window.cancelAnimationFrame = (handle) => { queue.delete(handle); };
        let seed = 0x9e3779b9;
        Math.random = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      });
      // The page's own sounds go into an offline context on the film's clock, and are rendered at the end.
      await context.addInitScript((seconds) => {
        window.__audio = [];
        window.AudioContext = window.webkitAudioContext = function () {
          const off = new OfflineAudioContext(2, Math.ceil(48000 * seconds), 48000);
          Object.defineProperty(off, "currentTime", { get: () => Math.max(0, (performance.now() - (window.__t0 ?? performance.now())) / 1000) });
          Object.defineProperty(off, "state", { get: () => "running" });
          off.suspend = off.resume = () => Promise.resolve();
          window.__audio.push(off);
          return off;
        };
      }, length + (scene.lead ?? 0) + 4);
      const url = /^(https?|file):/.test(scene.url) ? scene.url : ORIGIN + scene.url;
      // A stranger's page is loaded with care (url/load.mjs); a stage of our own is simply waited for.
      if (scene.live) await loadPage(page, { url, hide: scene.hide, select: scene.select, warn: (m) => warn(`  ${tag}: ${m}`) });
      else { await page.goto(url, { waitUntil: "networkidle" }); await page.evaluate(() => document.fonts.ready); }
      for (const step of scene.setup ?? []) {
        try {
          if (step.do === "click") await page.evaluate((sel) => document.querySelector(sel)?.click(), step.to);
          else if (step.do === "wait") await page.waitForTimeout(step.ms);
          else if (step.do === "eval") await page.evaluate(step.js);
          else if (step.do === "type") await page.locator(step.to).first().fill(step.text, scene.live ? { timeout: 3000 } : {});
          else throw new Error(`Unknown setup step: ${step.do}`);
        } catch (error) {
          // On a page we did not write a setup step that cannot be done is passed over; on our own it is a mistake.
          if (!scene.live || /^Unknown setup/.test(error.message)) throw error;
          once(`setup step ${step.do}${step.to ? ` ${step.to}` : ""} could not be done: ${error.message.split("\n")[0]}`);
        }
      }
      await page.waitForTimeout(scene.settle ?? 300);
      if (slab === false) await cdp.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });

      // Freeze. From here the page only moves when a frame is stepped.
      // (On a busy machine the page's clock can pass a near target before the pause lands: aim further, and try again.)
      for (let margin = 400, tries = 0; ; margin *= 3, tries++) {
        try { await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + margin)); break; }
        catch (error) { if (tries >= 3) throw error; }
      }
      await page.evaluate(FREEZE, { live: !!scene.live, again: false });
      if (scene.live) {
        // A stranger's page must stay the page we loaded. Its links and forms are made inert inside it (FREEZE);
        // anything that still tries to leave is answered with "no content", which keeps the document; popups are shut.
        // Should a new document arrive all the same, it is frozen as it starts, so a step never finds its tools gone.
        await context.addInitScript(FREEZE, { live: true, again: true });
        context.on("page", (popup) => { if (popup !== page) popup.close().catch(() => {}); });
        await page.route("**/*", (route) => {
          const request = route.request();
          if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return route.continue().catch(() => {});
          once(`the page tried to leave for ${request.url().slice(0, 120)}: stopped`);
          return route.fulfill({ status: 204, body: "" }).catch(() => {});
        });
      }
    }

    const dt = 1000 / (fps * Q.sub);
    const step = (ms) => page.evaluate((d) => { window.__step(d); window.__flush?.(); }, ms);
    const advance = async (ms) => {
      await page.clock.runFor(ms);
      if (!scene.live) return step(ms);
      // A live page may be between documents for a moment (a reload it forced): wait for it once, then go on.
      try { await step(ms); }
      catch (error) {
        if (!/context was destroyed|navigation|__step is not a function/i.test(error.message)) throw error;
        await page.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => {});
        await step(ms).catch((again) => once(`the page could not be stepped: ${again.message.split("\n")[0]}`));
      }
    };
    // A target: a selector, "text=some words", [x, y], or a rect { x, y, w, h } in UI px.
    // On a live page a target that is not there is a warning and null; on a stage of our own it fails the scene.
    const measure = async (target, why) => {
      if (Array.isArray(target)) return { x: target[0], y: target[1], w: 0, h: 0 };
      if (target && typeof target === "object") return { x: Number(target.x) || 0, y: Number(target.y) || 0, w: Number(target.w ?? target.width) || 0, h: Number(target.h ?? target.height) || 0 };
      const rect = await page.evaluate((t) => window.__rect(t), target).catch((error) => { if (scene.live) return null; throw error; });
      if (rect && (rect.w || rect.h)) return rect;
      if (!scene.live) throw new Error(`${tag}: nothing to film at ${JSON.stringify(target)} (${why})`);
      once(`nothing on the page at ${JSON.stringify(target)} (${why})`);
      return null;
    };

    // A clip is in document px and a rect from the page in viewport px: they differ by how far the page is scrolled
    // (--select brings its part to the middle, a cut may scroll to its subject, a scroll action scrolls).
    const scrolled = async () => { const v = page && (await cdp.send("Page.getLayoutMetrics").catch(() => null))?.cssVisualViewport; return [v?.pageX ?? 0, v?.pageY ?? 0]; };
    // Where the page stood when the film began: a beat's `at` (a rectangle measured by the planner) is relative to it.
    const home = await scrolled();

    // --- which way to film a live page ---
    if (scene.live) {
      let why = scene.still === true ? "the plan asks for it" : null;
      if (scene.still == null) {
        // Two looks with the clock held, then a second of stepped frames and a third. Nothing has been asked of the page:
        // if its pixels change, or it throws, it will not give the same film twice.
        const look = async () => { const [sx, sy] = await scrolled(); return (await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, clip: { x: sx, y: sy, width: ui.w, height: ui.h, scale: 0.25 } })).data; };
        // The share of the picture that changed by more than a flicker. (A caret or a spinner is under the bar.)
        const changed = (a, b) => (a === b ? 0 : comp.evaluate(async ([a, b]) => {
          const read = async (data) => { const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()); const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d"); c.drawImage(bitmap, 0, 0); return c.getImageData(0, 0, bitmap.width, bitmap.height).data; };
          const [p, q] = [await read(a), await read(b)];
          if (p.length !== q.length) return 1;
          let n = 0;
          for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 48) n++;
          return n / (p.length / 4);
        }, [a, b]));
        const MOVED = 0.001;
        const threw = async () => thrown + (await page.evaluate(() => window.__threw ?? 0).catch(() => 0));
        const first = await look();
        await new Promise((done) => setTimeout(done, 300));
        const second = await look();
        if ((await changed(first, second)) > MOVED) why = "it moves on a clock that cannot be held: a video, a GIF or an embedded frame";
        else {
          const before = await threw();
          let broke = null;
          // A second of the page's own time: a slow drift (a WebGL scene turning) shows over that, not over a few frames.
          for (let i = 0; i < 12 && !broke; i++) await advance(1000 / 12).catch((error) => { broke = error; });
          const third = broke ? null : await look();
          if (broke || (await threw()) > before) why = "it throws when its clock is stepped";
          else if ((await changed(second, third)) > MOVED) why = "it moves by itself, with nothing asked of it";
        }
      }
      if (why) {
        tier = "still";
        const skipped = (scene.actions ?? []).length;
        log(`  ${tag}: filmed as stills (${why}): one sharp picture a shot, only the camera moves${skipped ? `; ${skipped} action${skipped > 1 ? "s" : ""} skipped` : ""}`);
      }
    }
    const still = tier === "still";
    const centre = (r, off = [0, 0]) => [r.x + r.w / 2 + off[0], r.y + r.h / 2 + off[1]];

    // --- cameras ---
    async function resolveShot(shot) {
      const scale = SCALES[shot.scale ?? "macro"];
      let cam = shot.cam ?? {};
      // A cut is a new camera position, so on a live page it may also be a new place on the page: a subject out of
      // view is brought to the middle between two frames, and what that sets off is left a moment to finish, unfilmed.
      if (scene.live && typeof shot.on === "string" && shot.scroll !== false) {
        const moved = await page.evaluate((target) => {
          const r = window.__rect(target);
          if (!r || (!r.w && !r.h)) return 0;
          const vh = window.innerHeight, top = r.y, bottom = r.y + r.h;
          const dy = r.h <= vh ? (top < 0 || bottom > vh ? top + r.h / 2 - vh / 2 : 0) : top > 0 ? top : bottom < vh ? bottom - vh : 0;
          const before = window.scrollY;
          if (Math.abs(dy) >= 1) window.scrollBy({ top: dy, behavior: "instant" });
          return window.scrollY - before;
        }, shot.on).catch(() => 0);
        if (moved) for (let i = 0; i < 6; i++) await advance(100).catch(() => {});
      }
      // A subject that is not there (live pages only: see measure): the rectangle the planner measured for this beat
      // (shot.at, moved by however far the page has been scrolled since), else the part asked for, else the page itself.
      let subject = await measure(shot.on ?? "body", "the shot's subject");
      let offset = shot.offset, part = shot.frame;
      if (!subject) {
        // The offset, the part to frame and the fill were all said of the element that is not there.
        offset = part = undefined;
        if (cam.fill != null || cam.fillH != null) { cam = { ...cam }; delete cam.fill; delete cam.fillH; }
        const at = shot.at && typeof shot.at === "object" ? await measure(shot.at, "the beat's own rectangle") : null;
        if (at && (at.w || at.h)) { const now = await scrolled(); subject = { ...at, x: at.x - (now[0] - home[0]), y: at.y - (now[1] - home[1]) }; }
        subject ??= (scene.select && scene.select !== shot.on ? await measure(scene.select, "the part asked for") : null) ?? { x: 0, y: 0, w: ui.w, h: ui.h };
      }
      const c = centre(subject, offset);
      // shot.frame: [w, h], the part of the subject worth framing (round its centre and the offset), when that is
      // not its whole box: a heading's words and not the full-width block they sit in. Every style frames that part.
      if (Array.isArray(part) && part[0] > 0 && part[1] > 0) subject = { x: c[0] - part[0] / 2, y: c[1] - part[1] / 2, w: part[0], h: part[1] };
      let mag = cam.mag;
      if (mag == null) {
        const fill = (cam.fill ?? scale.fill) * (cam.fillScale ?? 1);
        mag = Math.min(subject.w ? (fill * FW) / subject.w : 99, subject.h ? ((cam.fillH ?? (shot.scale === "wide" ? 0.78 : 0.62)) * FH) / subject.h : 99);
        // With no slab the wide is of the component alone, so it may come closer than a page would.
        mag = clamp(mag, cam.min ?? scale.min, cam.max ?? (shot.scale === "wide" && slab === false ? 2.6 : scale.max_));
      }
      const [mag0, mag1] = Array.isArray(mag) ? mag : [mag, mag * (1 + (cam.push ?? 0.03))];
      // Drift: a share of the frame width, along the plane's own axes, or toward another target.
      let drift = cam.drift ?? [0.05, 0];
      if (cam.toward) {
        const there = await measure(cam.toward, "the drift's target");
        if (there) {
          const v = centre(there);
          const d = [v[0] - c[0], v[1] - c[1]];
          const len = Math.hypot(d[0], d[1]) || 1;
          drift = [(d[0] / len) * (cam.travel ?? 0.06), (d[1] / len) * (cam.travel ?? 0.06)];
        }
      }
      const d = [(drift[0] * FW) / mag0, (drift[1] * FW) / mag0];
      return {
        shot, c, subject,
        dof: shot.dof === false ? null : { band: scale.band, near: scale.near, far: scale.far, max: scale.max, ...(shot.dof ?? {}) },
        lightSpec: shot.light === false ? null : { along: dark ? 0.42 : 0.68, across: dark ? 0.28 : 0.46, ...(shot.light ?? {}) },
        look0: [c[0] - d[0] * 0.4, c[1] - d[1] * 0.4],
        look1: [c[0] + d[0] * 0.6, c[1] + d[1] * 0.6],
        mag: [mag0, mag1],
        pitch: pair(cam.pitch ?? 38, cam.pitchTurn ?? 0),
        yaw: pair(cam.yaw ?? 0, cam.yawTurn ?? 0),
        roll: pair(cam.roll ?? 0, cam.turn ?? 0),
        camroll: cam.camroll ?? 0,
        P: cam.P ?? scale.P,
        anchor: cam.anchor ?? [0.5, 0.5],
        ease: cam.ease === "linear" ? (u) => u : arrive,
        focus: null, rackTo: null,
      };
    }
    const camAt = (r, u) => {
      const p = r.ease(u);
      return {
        look: [lerp(r.look0[0], r.look1[0], p), lerp(r.look0[1], r.look1[1], p)],
        mag: lerp(r.mag[0], r.mag[1], p),
        pitch: lerp(r.pitch[0], r.pitch[1], p), yaw: lerp(r.yaw[0], r.yaw[1], p), roll: lerp(r.roll[0], r.roll[1], p),
        camroll: r.camroll, P: r.P, anchor: r.anchor,
      };
    };
    const focusAt = (r, s) => {
      const rack = r.shot.rack;
      const from = r.focus ?? r.c;
      if (!rack || !r.rackTo) return from;
      const k = easeInOut(clamp((s - rack.at) / (rack.dur ?? 0.6), 0, 1));
      return [lerp(from[0], r.rackTo[0], k), lerp(from[1], r.rackTo[1], k)];
    };

    // --- the performance: things that happen at set times. No pointer is drawn; hover and tilt still follow it. ---
    const acts = (scene.actions ?? []).map((a) => ({ ...a })).sort((a, b) => a.at - b.at);
    const pointer = { x: -60, y: -60, pin: null, off: [0, 0], glide: null };
    const pointOf = async (to, off = [0, 0]) => {
      if (Array.isArray(to)) return { x: to[0] + off[0], y: to[1] + off[1] };
      const r = await page.evaluate((t) => window.__rect(t), to);
      return r && { x: r.x + r.w / 2 + off[0], y: r.y + r.h / 2 + off[1] };
    };
    async function startAct(a) {
      switch (a.do) {
        case "move": case "hover":
          pointer.glide = { act: a, to: a.to, from: { x: pointer.x, y: pointer.y }, at: a.at, dur: a.dur ?? (a.do === "hover" ? 0 : 0.5), off: a.offset ?? [0, 0] };
          pointer.pin = null;
          break;
        case "leave": pointer.pin = null; pointer.glide = null; pointer.x = -60; pointer.y = -60; await page.mouse.move(-60, -60); break;
        case "down": case "up": case "click": case "hold":
          if (a.to) {
            const p = await pointOf(a.to, a.offset);
            if (!p) throw new Error(`${tag}: nothing to press at ${JSON.stringify(a.to)} (${a.at}s)`);
            pointer.pin = a.to; pointer.off = a.offset ?? [0, 0]; pointer.glide = null; pointer.x = p.x; pointer.y = p.y;
            await page.mouse.move(p.x, p.y);
          }
          if (a.do === "up") await page.mouse.up();
          else { await page.mouse.down(); a.release = a.do === "click" ? a.at + 0.09 : a.do === "hold" ? a.at + (a.dur ?? 1) : Infinity; }
          break;
        case "type": if (a.into) await page.evaluate((sel) => document.querySelector(sel)?.focus(), a.into); a.typed = 0; break;
        case "key": await page.keyboard.press(a.key); break;
        case "eval": await page.evaluate(a.js); break;
        case "scroll": a.from = await page.evaluate((sel) => (sel ? document.querySelector(sel) : document.scrollingElement)?.scrollTop ?? 0, a.in ?? null); break;
        default: throw new Error(`Unknown action: ${a.do}`);
      }
      a.started = true;
    }
    async function tickActs(s) {
      for (const a of acts) {
        if (a.done || a.at > s + 1e-6) continue;
        // On a live page an action that cannot be done is said once and passed over; on our own stage it fails the scene.
        try { await tickAct(a, s); }
        catch (error) {
          if (!scene.live || /^Unknown action/.test(error.message)) throw error;
          once(`the ${a.do} at ${a.at}s was skipped: ${error.message.split("\n")[0].replace(`${tag}: `, "")}`);
          if (a.release != null) await page.mouse.up().catch(() => {});
          a.started = a.done = true;
        }
      }
      if (pointer.glide) {
        const g = pointer.glide;
        const p = await pointOf(g.to, g.off).catch(() => null);
        if (p) {
          const k = g.dur ? easeInOut(clamp((s - g.at) / g.dur, 0, 1)) : 1;
          pointer.x = lerp(g.from.x, p.x, k);
          pointer.y = lerp(g.from.y, p.y, k);
          await page.mouse.move(pointer.x, pointer.y);
          if (k >= 1) { pointer.pin = g.to; pointer.off = g.off; pointer.glide = null; g.act.done = true; }
        } else if (scene.live) { once(`nothing on the page at ${JSON.stringify(g.to)} (the ${g.act.do} at ${g.act.at}s)`); pointer.glide = null; g.act.done = true; }
      }
    }
    async function tickAct(a, s) {
      if (!a.started) await startAct(a);
      if (a.do === "click" || a.do === "hold") {
        if (s >= a.release - 1e-6) { await page.mouse.up(); a.done = true; }
      } else if (a.do === "type") {
        const due = Math.min(a.text.length, Math.floor((s - a.at) * (a.cps ?? 12.5)) + 1);
        while (a.typed < due) await page.keyboard.type(a.text[a.typed++]);
        if (a.typed >= a.text.length) a.done = true;
      } else if (a.do === "scroll") {
        const k = easeInOut(clamp((s - a.at) / (a.dur ?? 1), 0, 1));
        await page.evaluate(([sel, top]) => { const n = sel ? document.querySelector(sel) : document.scrollingElement; if (n) n.scrollTop = top; }, [a.in ?? null, a.from + a.by * k]);
        if (k >= 1) a.done = true;
      } else if (a.do === "move" || a.do === "hover") {
        if (pointer.glide?.act !== a) a.done = true;
      } else a.done = true;
    }

    // --- pictures of the UI, at the resolution the shot needs ---
    const format = slab === false ? "png" : "jpeg";
    const mime = `image/${format}`;
    const BUDGET = quality === "draft" ? 5e6 : quality === "fine" ? 30e6 : 14e6;
    const grab = async (rect, scale, [sx, sy]) => (await cdp.send("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality: 95 } : {}), captureBeyondViewport: false, clip: { ...rect, x: rect.x + sx, y: rect.y + sy, scale } })).data;
    const boxOf = async (cam) => {
      const see = await comp.evaluate((c) => window.__cine.visible(c), cam);
      const box = { x: Math.floor(see.x), y: Math.floor(see.y), width: Math.ceil(see.width + (see.x % 1)) || 1, height: Math.ceil(see.height + (see.y % 1)) || 1 };
      box.width = Math.max(1, Math.min(box.width, ui.w - box.x)); box.height = Math.max(1, Math.min(box.height, ui.h - box.y));
      return box;
    };
    const sharp = (mag) => Math.min(8, mag * Q.dsf * (quality === "fine" ? 1 : 1.1));
    // What the frame can see (box), at `want` picture px to a UI px, within a budget of pixels.
    async function take(box, want, look, budget = BUDGET) {
      const at = await scrolled();
      if (box.width * box.height * want * want <= budget) {
        // One picture covers everything the frame can see.
        return [["ctx", null], ["det", await grab(box, Math.max(want, 0.5), at), box, 0]];
      }
      // Too much to take at close-up resolution: the whole UI coarse, and the part round the look point fine.
      const coarse = Math.min(want, Math.max(0.75, Math.sqrt((budget * 0.4) / (ui.w * ui.h))));
      const share = Math.sqrt((budget * 0.6) / (box.width * box.height * want * want));
      const w = Math.max(64, Math.floor(box.width * share)), h = Math.max(64, Math.floor(box.height * share));
      const x = Math.round(clamp(look[0] - w / 2, box.x, box.x + box.width - w)), y = Math.round(clamp(look[1] - h / 2, box.y, box.y + box.height - h));
      const fine = { x, y, width: w, height: h };
      return [["ctx", await grab({ x: 0, y: 0, width: ui.w, height: ui.h }, coarse, at), { x: 0, y: 0, width: ui.w, height: ui.h }, 0], ["det", await grab(fine, want, at), fine, 20]];
    }
    const pictures = async (cam) => take(await boxOf(cam), sharp(cam.mag), cam.look);
    // The still tier's one picture for a whole shot: everything the camera sees from its first frame to its last,
    // at the closest it comes. Taken once, so it may be heavier than a picture taken every frame.
    async function plate(r) {
      const cams = [0, 0.5, 1].map((u) => camAt(r, u));
      const boxes = await Promise.all(cams.map(boxOf));
      const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
      const box = { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
      return take(box, sharp(Math.max(...cams.map((c) => c.mag))), cams[1].look, Math.min(30e6, BUDGET * 2));
    }

    // --- frames ---
    const cuts = [];
    // Cuts fall on whole output frames, so a motion-blurred frame never mixes two shots.
    { const snap = (t) => Math.round(t * fps) / fps; let at = 0; for (const shot of scene.shots) { cuts.push({ shot, from: snap(at), to: snap(at + shot.len) }); at += shot.len; } }
    const segment = join(work, `scene-${String(index + 1).padStart(2, "0")}.mp4`);
    let ffmpeg = null;
    let encoded = null;
    if (!stills) {
      const vf = [];
      const mix = Q.sub === 2 ? 2 : Q.sub / 2;
      if (Q.sub > 1) vf.push(`tmix=frames=${mix}`, `select='eq(mod(n\\,${Q.sub})\\,${mix - 1})'`, `setpts=N/(${fps}*TB)`);
      vf.push(`scale=${outW}:${outH}:flags=lanczos:out_color_matrix=bt709:out_range=tv`, "format=yuv420p");
      ffmpeg = spawn(FFMPEG, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", Q.shot === "jpeg" ? "mjpeg" : "png", "-framerate", String(fps * Q.sub), "-i", "-", "-vf", vf.join(","), "-r", String(fps), "-c:v", "libx264", "-preset", "medium", "-crf", "10", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", segment], { stdio: ["pipe", "ignore", "pipe"] });
      open.ffmpeg = ffmpeg;
      // What ffmpeg has to say is kept for the error, not printed over the progress line.
      let said = "";
      ffmpeg.stderr.on("data", (chunk) => { said = (said + chunk).slice(-1200); });
      // A write to an ffmpeg that has gone fails on its pipe: `encoded` is what says why.
      ffmpeg.stdin.on("error", () => {});
      encoded = new Promise((done, fail) => { ffmpeg.on("error", fail); ffmpeg.on("close", (code) => (code === 0 ? done() : fail(new Error(`ffmpeg exited with ${code}${open.stopped || !said.trim() ? "" : `: ${said.trim().split("\n").slice(-2).join(" · ")}`}`)))); });
      // Heard here as well as where it is awaited: a scene that fails for another reason ends its ffmpeg, and that
      // exit, with nobody waiting on it, would otherwise end the whole process and every other take with it.
      encoded.catch(() => {});
    }
    const develop = async (asPng) => Buffer.from((await compCdp.send("Page.captureScreenshot", { ...(asPng || Q.shot === "png" ? { format: "png" } : { format: "jpeg", quality: 93 }), clip: { x: 0, y: 0, width: FW, height: FH, scale: Q.dsf } })).data, "base64");

    // The part of the performance before the scene's first frame: played, not filmed, and silent.
    if (page && scene.lead) {
      for (let s = -scene.lead; s < -1e-6 && !still; s += dt / 1000) { await tickActs(s); await advance(dt); }
    }
    const total = Math.round(length * fps * Q.sub);
    let current = null;
    let resolved = null;
    const made = [];
    for (let i = 0; i < total; i++) {
      const s = (i * dt) / 1000;
      const cut = cuts.find((c) => s >= c.from - 1e-6 && s < c.to - 1e-6) ?? cuts[cuts.length - 1];
      const shot = cut.shot;
      const local = s - cut.from;
      // Stills: one picture a shot from its middle, or from each moment in shot.stills (shares of its length).
      cut.moments ??= [].concat(shot.stills ?? shot.still ?? 0.5).map((share) => cut.from + shot.len * share);
      const wanted = !stills || (cut.moments.length > 0 && s >= cut.moments[0] - 1e-6);
      let state;
      if (scene.card) state = { card: { t: s, ...scene.card } };
      else {
        // Stills: the page is not asked to do anything, and is not stepped. Only the camera moves.
        if (!still) await tickActs(s);
        if (cut !== current) { current = cut; resolved = await resolveShot(shot); }
        const subject = shot.track && !still ? await measure(shot.on, "tracking") : null;
        if (subject) {
          const c = centre(subject, shot.offset);
          const delta = [c[0] - resolved.c[0], c[1] - resolved.c[1]];
          resolved.c = c;
          for (const look of [resolved.look0, resolved.look1]) { look[0] += delta[0]; look[1] += delta[1]; }
        }
        // (A focus or rack target that is not there, on a live page: the focus stays on the subject.)
        if (shot.focus && !resolved.focus) { const at = await measure(shot.focus, "focus"); resolved.focus = at ? centre(at) : resolved.c; }
        if (shot.rack && !resolved.racked && local >= shot.rack.at - 1e-6) { resolved.racked = true; const at = await measure(shot.rack.to, "rack focus"); resolved.rackTo = at && centre(at); }
        const u = clamp(local / shot.len, 0, 1);
        const cam = camAt(resolved, u);
        const focus = focusAt(resolved, local);
        // The light trails its subject, like a follow spot: the mean of where the focus has been.
        const lightAt = [0, 0];
        for (let k = 0; k < 5; k++) { const f = focusAt(resolved, Math.max(0, local - 0.1 * k)); lightAt[0] += f[0] / 5; lightAt[1] += f[1] / 5; }
        const ls = resolved.lightSpec;
        const grow = 1 + (ls?.grow ?? 0) * u;
        state = {
          cam, focus, dof: resolved.dof,
          light: ls && { at: lightAt, sw: (ls.along * FW * grow) / cam.mag, sh: (ls.across * FW * grow) / cam.mag / Math.max(0.55, Math.cos((cam.pitch * Math.PI) / 180)), core: ls.core, key: ls.key && [(ls.key[0] * FW) / cam.mag, (ls.key[1] * FW) / cam.mag], flag: ls.flag, strength: ls.strength },
        };
        if (shot.exit && local > shot.len - shot.exit) { const k = (local - (shot.len - shot.exit)) / shot.exit; state.veil = k; state.veilBlur = 12 * k; }
        if (shot.reveal) state.reveal = { t: local, len: shot.len, ...shot.reveal };
        if (!still) await advance(dt);
        if (wanted) {
          if (shot.reveal && !cut.wired) { cut.wired = true; const drawing = await page.evaluate(`(${REVEAL_SCAN})(${JSON.stringify(shot.reveal)})`); if (drawing && scene.live) drawing.dark = dark; /* a live page wears no class to say which stage it is on */ await comp.evaluate((w) => window.__reveal?.build?.(w), drawing); }
          const pics = !still ? await pictures(cam) : cut.plated ? null : await plate(resolved);
          cut.plated = true;
          if (pics) await comp.evaluate(async ([pics, mime]) => { for (const [name, data, rect, feather] of pics) await window.__cine.put(name, data, mime, rect, feather); }, [pics, mime]);
          // For tests and for checking sharpness: what was asked of the page, and the pixels that came back.
          if (pics && opts.trace) opts.trace({ scene: index + 1, shot: cuts.indexOf(cut) + 1, tier, mag: cam.mag, stagePixelRatio: sdsf, pictures: pics.filter((p) => p[1]).map(([name, , rect]) => ({ name, rect })), canvases: await comp.evaluate(() => [...document.querySelectorAll("canvas")].filter((c) => c.style.display !== "none").map((c) => [c.width, c.height])) });
        }
      }
      if (!wanted) continue;
      // Four times a second of film; with stills, at every one.
      if (stills || i % Math.max(1, Math.round((fps * Q.sub) / 4)) === 0) opts.progress?.({ scene: index + 1, scenes: film.scenes.length, frame: i, frames: total });
      await comp.evaluate((st) => { window.__cine.frame(st); window.__reveal?.at?.(st); }, state);
      if (stills) {
        cut.moments.shift();
        cut.count = (cut.count ?? 0) + 1;
        const file = join(work, `still-${String(index + 1).padStart(2, "0")}-${String(cuts.indexOf(cut) + 1).padStart(2, "0")}-${cut.count}.png`);
        writeFileSync(file, await develop(true));
        made.push(file);
      } else {
        const frame = await develop();
        // For tests and for checking a quality is what it says: the size of the frames handed to ffmpeg, once a scene.
        if (opts.trace && i === 0) opts.trace({ scene: index + 1, frame: Q.shot === "png" ? [frame.readUInt32BE(16), frame.readUInt32BE(20)] : null, perSecond: fps * Q.sub, out: [outW, outH, fps] });
        if (!ffmpeg.stdin.write(frame)) await Promise.race([new Promise((drained) => ffmpeg.stdin.once("drain", drained)), encoded.then(() => { throw new Error("ffmpeg stopped before the scene was over"); })]); // (an ffmpeg that died never drains)
      }
    }

    if (page) {
      await page.mouse.up().catch(() => {});
      // One line a scene, not one an action; and none for a piece cut out of a longer scene (scene.cut), whose tail is left out on purpose.
      const late = still || scene.cut ? [] : acts.filter((a) => !a.started);
      if (late.length) warn(`  ${tag}: the action at ${late[0].at}s (${late[0].do})${late.length > 1 ? ` and ${late.length - 1} after it` : ""} never happened: the scene is ${length.toFixed(1)}s long`);
    }
    opts.progress?.({ scene: index + 1, scenes: film.scenes.length, frame: total, frames: total });
    let wav = null;
    if (!stills) {
      ffmpeg.stdin.end();
      await encoded;
      wav = segment.replace(/\.mp4$/, ".pcm");
      const samples = Math.round(length * 48000);
      let data = Buffer.alloc(samples * 4);
      if (page) {
        // Sound made before the scene's first frame (scene.lead) lies at the head of the recording and is left out.
        const sound = await page.evaluate(async ([length, skip]) => {
          const outs = [new Float32Array(length), new Float32Array(length)];
          let peak = 0;
          for (const off of window.__audio ?? []) {
            const mix = await off.startRendering().catch(() => null);
            if (!mix) continue;
            for (const c of [0, 1]) { const data = mix.getChannelData(Math.min(c, mix.numberOfChannels - 1)); for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs((outs[c][i] += data[i + skip] ?? 0))); }
          }
          if (!peak) return null;
          const gain = peak > 0.9 ? 0.9 / peak : 1;
          const pcm = new Int16Array(length * 2);
          for (let i = 0; i < length; i++) for (const c of [0, 1]) pcm[i * 2 + c] = outs[c][i] * gain * 32767;
          let binary = "";
          const bytes = new Uint8Array(pcm.buffer);
          for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
          return btoa(binary);
        }, [samples, Math.round((scene.lead ?? 0) * 48000)]);
        if (sound) data = Buffer.from(sound, "base64");
      }
      writeFileSync(wav, data);
    }
    return { segment, wav, length, stills: made, tier };
  }

  // --- shoot every scene, a few at a time, then cut them together ---
  const scenes = film.scenes.map((scene, i) => ({ scene, i })).filter(({ i }) => !only || only.includes(i + 1));
  const results = new Array(scenes.length);
  const errors = [];
  let next = 0;
  const started = Date.now();
  try {
    await Promise.all(Array.from({ length: Math.min(Number(opts.jobs ?? 3), scenes.length) }, async () => {
      while (next < scenes.length) {
        const mine = next++;
        const { scene, i } = scenes[mine];
        try { results[mine] = await shootScene(scene, i); log(`  scene ${i + 1}/${film.scenes.length} shot (${results[mine].length.toFixed(1)}s)`); }
        catch (error) { warn(`  scene ${i + 1} failed: ${error.message}`); errors.push(`scene ${i + 1}: ${error.message}`); results[mine] = null; }
      }
    }));
  } finally {
    if (!opts.browser) await browser.close().catch(() => {});
    server.close();
  }
  const good = results.filter(Boolean);
  // A film with a scene missing is not a film: say so, and leave nothing that looks like one.
  if (good.length < scenes.length) { rmSync(work, { recursive: true, force: true }); rmSync(out, { force: true }); throw new Error(`not cut: a scene failed\n${errors.join("\n")}`); }

  const tiers = good.map((r) => r.tier);
  const overall = tiers.includes("still") ? "still" : tiers.includes("live") ? "live" : "stage";
  if (stills) {
    const files = good.flatMap((r) => r.stills);
    const sheet = out.replace(/\.mp4$/, ".sheet.jpg");
    const cols = Math.min(4, Math.ceil(Math.sqrt(files.length)));
    const rows = Math.ceil(files.length / cols);
    const cellH = even((960 * FH) / FW);
    const inputs = files.flatMap((f) => ["-i", f]);
    const label = files.map((_, i) => `[${i}:v]scale=960:${cellH}:flags=lanczos[v${i}]`).join(";");
    const layout = files.map((_, i) => `${(i % cols) * 960}_${Math.floor(i / cols) * cellH}`).join("|");
    const graph = files.length > 1 ? `${label};${files.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=black[o]` : `[0:v]scale=960:-2[o]`;
    const made = spawnSync(FFMPEG, ["-y", "-loglevel", "error", ...inputs, "-filter_complex", graph, "-map", "[o]", "-frames:v", "1", "-update", "1", "-q:v", "3", sheet], { stdio: "inherit" });
    if (made.status !== 0) throw new Error("the contact sheet failed; the stills are in " + work);
    log(`${sheet}  ${files.length} stills (${cols}x${rows})  in ${work}`);
    return { sheet, stills: files, work, took: (Date.now() - started) / 1000, tiers, tier: overall };
  }
  const inputs = good.flatMap((r) => ["-i", r.segment, "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", r.wav]);
  const grain = film.grain ?? (film.stage === "dark" ? 4 : 3);
  const graph = `${good.map((_, i) => `[${i * 2}:v][${i * 2 + 1}:a]`).join("")}concat=n=${good.length}:v=1:a=1[v0][a];[v0]noise=c0s=${quality === "draft" ? Math.max(1, grain - 1) : grain}:c0f=t+u,format=yuv420p[v]`;
  mkdirSync(dirname(out), { recursive: true });
  const cut = spawnSync(FFMPEG, ["-y", "-loglevel", "error", ...inputs, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", String(Q.crf), "-profile:v", "high", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], { stdio: "inherit" });
  if (cut.status !== 0) throw new Error("cutting the film together failed");
  const poster = out.replace(/\.mp4$/, ".jpg");
  spawnSync(FFMPEG, ["-y", "-loglevel", "error", "-ss", String(film.poster ?? good[0].length * 0.5), "-i", out, "-frames:v", "1", "-update", "1", "-q:v", "3", poster]);
  rmSync(work, { recursive: true, force: true });
  const seconds = good.reduce((sum, r) => sum + r.length, 0);
  const took = (Date.now() - started) / 1000;
  log(`${out}  ${outW}x${outH}  ${fps}fps  ${seconds.toFixed(1)}s  ${(statSync(out).size / 1e6).toFixed(1)} MB  (shot in ${took.toFixed(0)}s)`);
  return { out, poster, seconds, width: outW, height: outH, fps, took, tiers, tier: overall };
}
