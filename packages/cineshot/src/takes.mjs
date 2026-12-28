// Several takes of one plan, to choose from; then the chosen one at full quality.
//
//   import { takes, pick } from "cineshot"
//   await takes(plan, { outDir, takes: ["studio", "void:2"], stills: false })
//   await pick(plan, "void", { outDir, fine: false })
//
// Both take  progress({ take, fraction, scene, scenes, frame, frames, done })  and  signal  (an AbortSignal:
// aborting closes the browsers, which ends ffmpeg and removes the half-made work).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { direct, length, STYLES } from "./direct.mjs";

export const DEFAULT_TAKES = ["studio", "void", "gallery", "blueprint", "studio:2"];
const slug = (take) => take.replace(":", "-");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// shoot.mjs brings the browser driver and looks for ffmpeg: loaded when something is shot, not to print --help.
const camera = () => import("./shoot.mjs");

// The takes shot when none are named. With a stage ("dark" or "light"): every style on it, and a second seed of the first.
// themes (a plan's own, as the planner found them: ["light"], ["dark"] or both) stand in for a stage nobody named:
// a page with no dark theme is a white slab on a black stage in the dark styles, so it gets none of those.
// (A page that is only dark is left the usual set: a dark slab on the light stage is a good picture.)
export function defaultTakes(stage, themes) {
  stage ??= Array.isArray(themes) && themes.length === 1 && themes[0] === "light" ? "light" : undefined;
  if (!stage) return [...DEFAULT_TAKES];
  const on = Object.keys(STYLES).filter((name) => STYLES[name].stage === stage);
  return [...on, `${on[0]}:2`];
}

// What a folder of takes was shot from: job.json holds the plan, or the path of a plan that is a module.
export function saveJob(outDir, plan, planPath = ".") {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "job.json"), JSON.stringify(/\.m?js$/.test(planPath) ? { planPath: resolve(planPath) } : { plan }, null, 2));
}
export async function loadJob(outDir) {
  const file = join(outDir, "job.json");
  if (!existsSync(file)) throw new Error(`No takes in ${outDir}: there is no job.json there.`);
  const job = JSON.parse(readFileSync(file, "utf8"));
  if (job.planPath && !existsSync(job.planPath)) throw new Error(`The plan these takes were shot from is gone: ${job.planPath}`);
  return { plan: job.planPath ? (await import(pathToFileURL(job.planPath).href)).default : job.plan, planPath: job.planPath ?? outDir };
}

function write(plan, take, planPath, takesDir) {
  const film = direct(plan, take, planPath);
  const file = join(takesDir, `${slug(take)}.json`);
  writeFileSync(file, JSON.stringify(film, null, 2));
  return { take, film, file };
}

// Work folders of the shoots in flight: if the process is ended under them, they do not stay behind.
const working = new Set();
let swept = false;
const sweep = () => { for (const dir of working) rmSync(dir, { recursive: true, force: true }); };

// One film through shoot(), in a browser of its own that an abort closes: every call into the page then
// fails, shoot() stops its ffmpeg and throws, and nothing half-made is left. opts are shoot()'s, with out.
export async function roll(film, opts, { signal, progress } = {}) {
  if (signal?.aborted) throw new Error("stopped");
  const { shoot, launch } = await camera();
  // With a signal the caller is the one who stops the shoot: the browser must not also end the process at Ctrl-C.
  const browser = opts.browser ?? (await launch({ warn: opts.warn, ...(signal ? { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false } : {}) }));
  const close = () => browser.close().catch(() => {});
  const work = resolve(opts.out).replace(/\.mp4$/, "") + ".work";
  if (!swept) { swept = true; process.once("exit", sweep); }
  working.add(work);
  if (!opts.browser) signal?.addEventListener("abort", close, { once: true });
  // A take is as far along as its scenes are, on average: they are shot side by side.
  const at = new Map();
  const report = progress && ((p) => { at.set(p.scene, p.frame / p.frames); progress({ ...p, take: film.take, fraction: Math.min(0.99, [...at.values()].reduce((a, b) => a + b, 0) / p.scenes) }); });
  try {
    if (signal?.aborted) throw new Error("stopped");
    return await shoot(film, { ...opts, browser, progress: report });
  } catch (error) {
    if (signal?.aborted) { rmSync(work, { recursive: true, force: true }); throw new Error("stopped"); }
    throw error;
  } finally {
    working.delete(work);
    signal?.removeEventListener("abort", close);
    if (!opts.browser) await close();
  }
}

// The chosen take, at full quality. Returns what shoot() returns.
export async function pick(plan, take, { planPath = ".", outDir, fine = false, roots = [], log = console.log, warn, browser, progress, signal, jobs } = {}) {
  outDir = resolve(outDir ?? join("cineshot-out", plan.name));
  const takesDir = join(outDir, "takes");
  mkdirSync(takesDir, { recursive: true });
  const { film } = write(plan, take, planPath, takesDir);
  const out = join(outDir, `${plan.name}-${slug(take)}${fine ? "-fine" : ""}.mp4`);
  log(`shooting ${take} (${length(film).toFixed(1)}s) at ${fine ? "4K scaled down, with motion blur" : "full size, 60 fps"}…`);
  return roll(film, { quality: fine ? "fine" : "final", out, roots, log, browser, ...(warn ? { warn } : {}), ...(jobs ? { jobs } : {}) }, { signal, progress });
}

// Several takes, as drafts (or as contact sheets with stills: true), and the page to choose on.
// stage: "dark" or "light" keeps only the takes on that stage. A take that fails is reported and the rest go on.
// With no takes named (here or in the plan) and no stage, plan.themes decides: see defaultTakes.
// Returns { results: [{ take, film, out, ok, log, tier }], index, good, stopped }. tier is shoot()'s: "still" when a
// live page would not perform on the film's clock and was filmed as one sharp picture a shot.
// said: what the person has been told already (by whoever wrote the plan): a shoot that finds the same is not repeated.
export async function takes(plan, { planPath = ".", outDir, takes: wanted, seeds, stage, stills = false, jobs = 2, roots = [], log = console.log, progress, signal, said = [] } = {}) {
  outDir = resolve(outDir ?? join("cineshot-out", plan.name));
  const takesDir = join(outDir, "takes");
  mkdirSync(takesDir, { recursive: true });
  const named = wanted ?? plan.takes;
  let list = [].concat(named ?? defaultTakes(stage, plan.themes)).map((t) => t.trim()).filter(Boolean);
  if (!named && !stage && plan.themes?.length === 1 && plan.themes[0] === "light") log("the page has no dark theme: light-stage takes only (name others with --styles, or pass --dark)");
  if (seeds) list = list.flatMap((t) => Array.from({ length: Number(seeds) }, (_, i) => `${t.split(":")[0]}:${i + 1}`));
  list = [...new Set(list.map((t) => (t.endsWith(":1") ? t.slice(0, -2) : t)))];
  if (stage) {
    list = list.filter((t) => (STYLES[t.split(":")[0]]?.stage ?? stage) === stage);
    if (!list.length) throw new Error(`None of those takes is on the ${stage} stage. On it: ${defaultTakes(stage).slice(0, -1).join(", ")}`);
  }
  const results = [];
  // What a shoot had to say about the page (a target that was not there, a page filmed as stills): once, not once a take.
  const told = new Set([...said].map((line) => String(line).trim()));
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(Number(jobs) || 1, list.length)) }, async () => {
    while (next < list.length && !signal?.aborted) {
      const take = list[next++];
      const out = join(takesDir, `${slug(take)}.mp4`);
      // Nothing left from an earlier run may stand in for this one.
      for (const old of [out, out.replace(/\.mp4$/, ".jpg"), out.replace(/\.mp4$/, ".sheet.jpg")]) rmSync(old, { force: true });
      const started = Date.now();
      const lines = [];
      let job = { take, film: null };
      let ok = true, made = null;
      // Everything a take can do wrong stays its own: a style nobody knows, a page that will not load, a browser that dies.
      try {
        job = write(plan, take, planPath, takesDir);
        progress?.({ take, fraction: 0 });
        made = await roll(job.film, { quality: "draft", stills, out, jobs: 2, roots, log: (m) => lines.push(m), warn: (m) => lines.push(m) }, { signal, progress });
        // Kept with the take, so the page can say how it was filmed on a later run too.
        writeFileSync(job.file, JSON.stringify({ ...job.film, shot: { tier: made.tier, tiers: made.tiers, stills: !!stills } }, null, 2));
      } catch (error) { ok = false; lines.push(error?.message ?? String(error)); }
      progress?.({ take, fraction: 1, done: true });
      // A take the person stopped is not a take that failed.
      if (!ok && signal?.aborted) { for (const half of [out, out.replace(/\.mp4$/, ".jpg")]) rmSync(half, { force: true }); continue; }
      const notes = ok ? lines.filter((line) => /^\s*scene \d+: |^this (machine's )?browser /.test(line) && !told.has(line.trim()) && !told.has(line.trim().replace(/^scene \d+: /, ""))) : [];
      for (const line of notes) told.add(line.trim());
      // Why a take failed: the error says it (scene by scene); the lines that led up to it only repeat it.
      const failed = ok ? [] : lines.join("\n").split("\n").filter((line) => line.trim() && !/^\s*scene \d+\/\d+ shot|^\s*scene \d+ failed: /.test(line));
      log(`${ok ? "✓" : "✗"} ${take.padEnd(14)} ${job.film ? `${length(job.film).toFixed(1)}s film, ` : ""}${((Date.now() - started) / 1000).toFixed(0)}s to shoot${made?.tier === "still" ? ", as stills of the page" : ""}${ok ? notes.map((line) => `\n    ${line.trim()}`).join("") : failed.map((line) => `\n    ${line.trim()}`).join("")}`);
      results.push({ ...job, out, ok, log: lines.join("\n"), tier: made?.tier });
    }
  }));
  results.sort((a, b) => list.indexOf(a.take) - list.indexOf(b.take));
  // The page shows every take there is, not only this run's: earlier takes stay on it.
  for (const file of readdirSync(takesDir).filter((f) => f.endsWith(".json"))) {
    let film = null;
    try { film = JSON.parse(readFileSync(join(takesDir, file), "utf8")); } catch { continue; }
    if (!film?.take || results.some((r) => r.take === film.take)) continue;
    const out = join(takesDir, file.replace(/\.json$/, ".mp4"));
    if (existsSync(out) || existsSync(out.replace(/\.mp4$/, ".sheet.jpg"))) results.push({ take: film.take, film, out, ok: true, log: "", earlier: true, tier: film.shot?.tier });
  }
  const index = chooser(plan, results, outDir);
  const ran = results.filter((r) => !r.earlier);
  const good = ran.filter((r) => r.ok).length;
  const stopped = !!signal?.aborted;
  log(`\n${good}/${stopped ? list.length : ran.length} takes${stopped ? " (stopped)" : ""}  →  ${index}`);
  return { results, index, good, stopped };
}

// The page to choose on. Returns its path. Opened from disk it gives the command to run; served by
// serve.mjs (cineshot <url>, cineshot open <dir>) the same page shoots the chosen take itself.
export function chooser(plan, results, outDir) {
  const rel = (file) => relative(outDir, file).split("\\").join("/");
  const aspect = `${plan.frame?.w ?? 16}/${plan.frame?.h ?? 9}`;
  const cards = results.map((r) => {
    const sheet = r.out.replace(/\.mp4$/, ".sheet.jpg");
    const label = r.film?.label ?? r.take;
    const film = r.ok && existsSync(r.out);
    const media = film
      ? `<video src="${rel(r.out)}" poster="${rel(r.out.replace(/\.mp4$/, ".jpg"))}" muted loop playsinline preload="metadata"></video>`
      : r.ok && existsSync(sheet) ? `<img src="${rel(sheet)}" alt="Stills of the ${esc(label)} take">` : `<div class="failed">This take failed to shoot.<pre>${esc(r.log.slice(-600))}</pre></div>`;
    const shots = r.film?.scenes.reduce((n, s) => n + (s.card ? 0 : s.shots.length), 0);
    return `<article data-take="${esc(r.take)}" tabindex="0">
    <div class="media">${media}</div>
    <header><h2>${esc(label)}</h2>${r.film ? `<span${r.tier === "still" ? ` title="The page would not perform on the film's clock: each shot is one sharp picture of it, and only the camera moves."` : ""}>${length(r.film).toFixed(1)} s · ${shots} shots · ${r.film.stage} stage${r.tier === "still" ? " · page held still" : ""}</span>` : ""}</header>
    <p>${esc(r.film?.blurb ?? STYLES[r.take.split(":")[0]]?.blurb ?? "")}</p>
    <footer>${r.film ? `<button type="button" class="choose">Choose this take</button>` : ""}${film ? `<button type="button" class="sound" aria-pressed="false">Sound off</button>` : ""}<span class="made"></span></footer>
  </article>`;
  }).join("\n");
  const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(plan.title ?? plan.name)}: takes</title><link rel="icon" href="data:,">
<style>
  :root{color-scheme:dark;--bg:#0b0b0c;--card:#141416;--line:#26262a;--ink:#f2f2f0;--dim:#9a9aa0;--pick:#f2f2f0}
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;-webkit-font-smoothing:antialiased}
  main{max-width:1500px;margin:0 auto;padding:48px 32px 160px}
  h1{margin:0;font-size:28px;font-weight:600;letter-spacing:-.02em}
  .lede{margin:6px 0 32px;color:var(--dim);max-width:70ch}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:20px}
  article,.result{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;outline:none;transition:border-color .15s,box-shadow .15s}
  article:focus-visible{border-color:#6a6a72}
  article[data-chosen]{border-color:var(--pick);box-shadow:0 0 0 1px var(--pick)}
  .media{aspect-ratio:${aspect};background:#000;display:grid}
  .media video,.media img{width:100%;height:100%;object-fit:cover;display:block}
  .failed{padding:16px;color:#ffb4a8;font-size:13px;overflow:auto}.failed pre{white-space:pre-wrap;color:var(--dim);font-size:11px}
  header{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:14px 16px 0}
  h2{margin:0;font-size:17px;font-weight:600;letter-spacing:-.01em}
  header span{color:var(--dim);font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
  article p{margin:4px 16px 14px;color:var(--dim);font-size:14px}
  footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:0 16px 16px}
  button,.button{font:inherit;font-size:14px;font-weight:500;height:36px;padding:0 14px;border-radius:9px;border:1px solid var(--line);background:#1c1c1f;color:var(--ink);cursor:pointer;transition:background-color .15s,transform .1s;display:inline-flex;align-items:center;text-decoration:none;white-space:nowrap}
  button:hover,.button:hover{background:#26262a}button:active,.button:active{transform:scale(.97)}
  button:disabled{opacity:.45;cursor:default}button:disabled:hover{background:#1c1c1f}button:disabled:active{transform:none}
  button:focus-visible,.button:focus-visible,a:focus-visible{outline:2px solid #6a6a72;outline-offset:2px}
  article[data-chosen] .choose,.primary{background:var(--pick);color:#111;border-color:var(--pick)}
  .primary:hover{background:#dcdcd8}
  .made{margin-left:auto;font-size:13px}.made a{color:var(--dim);text-underline-offset:3px}.made a:hover{color:var(--ink)}.made a+a{margin-left:10px}
  .result{margin:0 0 32px;max-width:1100px}
  .result video{width:100%;aspect-ratio:${aspect};background:#000;display:block}
  .result header span{white-space:normal}
  .result footer{padding-top:12px}
  .bar{position:fixed;left:0;right:0;bottom:0;background:rgb(16 16 18 / .92);backdrop-filter:blur(14px);border-top:1px solid var(--line);padding:16px 32px;display:none}
  .bar[data-on]{display:block}
  .bar>div{max-width:1436px;margin:0 auto;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
  .bar b{font-weight:600}
  #say{font-variant-numeric:tabular-nums}
  #say.wide{flex:1;min-width:280px}
  #say small{display:block;color:#ffb4a8;font-size:13px;max-width:90ch;overflow-wrap:anywhere}
  code{flex:1;min-width:280px;font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:#000;border:1px solid var(--line);border-radius:9px;padding:9px 12px;white-space:nowrap;overflow:auto}
  .meter{flex:1;min-width:200px;height:6px;border-radius:3px;background:#26262a;overflow:hidden}
  .meter i{display:block;height:100%;width:100%;background:var(--pick);transform-origin:0 50%;transform:scaleX(0);transition:transform .4s linear}
  label{display:flex;gap:6px;align-items:center;color:var(--dim);font-size:14px}
  @media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style>
<main>
  <h1>${esc(plan.title ?? plan.name)}</h1>
  <p class="lede">${results.length} takes of the same performance, each shot by a different director. Hover a draft to play it; a take shot only as stills shows its contact sheet. Choose one <span id="how">and run the command to shoot it at full quality.</span></p>
  <section class="result" id="result" hidden aria-live="polite">
    <video controls playsinline></video>
    <header><h2></h2><span></span></header>
    <footer><a class="button primary" id="download" download>Download</a><code id="path"></code><button type="button" id="copypath">Copy path</button></footer>
  </section>
  <div class="grid">
${cards}
  </div>
</main>
<div class="bar" aria-live="polite"><div><span id="say"></span><code id="cmd"></code><div class="meter" id="meter" hidden><i></i></div><label id="finelabel"><input type="checkbox" id="fine"> Fine: drawn at 4K, with motion blur</label><button type="button" id="copy">Copy</button><button type="button" class="primary" id="go" hidden>Shoot it</button><button type="button" id="stop" hidden>Stop</button></div></div>
<script>
  const dir = ${JSON.stringify(outDir).replace(/</g, "\\u003c")};
  const $ = (id) => document.getElementById(id);
  const bar = document.querySelector(".bar"), say = $("say"), cmd = $("cmd"), fine = $("fine"), meter = $("meter"), result = $("result");
  const cards = [...document.querySelectorAll("article")];
  const labelOf = (take) => cards.find((c) => c.dataset.take === take)?.querySelector("h2").textContent ?? take;
  const text = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  // live: this page is served by cineshot, which shoots the chosen take itself. From disk it shows the command.
  let chosen = null, live = false, was = false, job = null, shown = null;

  function show() {
    const busy = live && job?.state === "shooting";
    for (const card of cards) { const b = card.querySelector(".choose"); if (b) b.disabled = busy; }
    if (!chosen && !busy) { delete bar.dataset.on; return; }
    bar.dataset.on = "";
    const name = "<b>" + text(busy ? labelOf(job.take) : chosen.querySelector("h2").textContent) + "</b>";
    const quality = (f) => (f ? "at 4K, with motion blur" : "at full quality");
    // What the last shoot came to, while the bar still speaks of that take.
    const last = live && job && chosen?.dataset.take === job.take ? job : null;
    cmd.hidden = $("copy").hidden = live || !chosen;
    $("go").hidden = !live || busy || !chosen;
    $("stop").hidden = meter.hidden = !busy;
    $("finelabel").hidden = busy || !chosen;
    say.className = live && !busy ? "wide" : "";
    if (busy) {
      const pct = Math.round((job.fraction ?? 0) * 100);
      const secs = Math.max(0, Math.floor((Date.now() - job.started) / 1000));
      say.innerHTML = "Shooting " + name + " " + quality(job.fine) + "… " + pct + "% · " + Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
      meter.firstElementChild.style.transform = "scaleX(" + (job.fraction ?? 0) + ")";
    } else if (!live) {
      say.innerHTML = (was ? "cineshot is no longer running here. To shoot " + name + " at full quality, run:" : "Shoot " + name + " at full quality:");
      cmd.textContent = "npx cineshot pick " + chosen.dataset.take + (fine.checked ? " --fine" : "") + " --out " + JSON.stringify(dir);
    } else if (last?.state === "failed") {
      say.innerHTML = name + " did not shoot.<small>" + text((last.error || "").split("\\n").slice(-3).join(" · ")) + "</small>";
      $("go").textContent = "Try again";
    } else if (last?.state === "stopped") {
      say.innerHTML = "Stopped. Nothing of " + name + " was kept.";
      $("go").textContent = "Shoot it";
    } else if (last?.state === "done" && last.fine === fine.checked) {
      say.innerHTML = name + " is shot: it is at the top of this page.";
      $("go").textContent = "Shoot it again";
    } else {
      say.innerHTML = "Shoot " + name + " " + quality(fine.checked) + ". It takes a few minutes" + (fine.checked ? ", several times longer in 4K." : ".");
      $("go").textContent = "Shoot it";
    }
  }

  // The finished film: played here, saved from here, and where it is on disk.
  function finished() {
    if (!job || job.state !== "done" || shown === job.file + job.finished) return;
    shown = job.file + job.finished;
    result.hidden = false;
    const video = result.querySelector("video");
    video.src = job.file + "?" + job.finished;
    video.play().catch(() => {});
    result.querySelector("h2").textContent = labelOf(job.take) + ", " + (job.fine ? "4K with motion blur" : "full quality");
    result.querySelector("header span").textContent = [job.width + "×" + job.height, job.fps + " fps", job.seconds?.toFixed(1) + " s", (job.size / 1e6).toFixed(1) + " MB", "shot in " + Math.round(job.took) + " s"].join(" · ");
    $("download").href = job.file; $("download").download = job.file;
    $("path").textContent = job.path;
    result.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  }
  // Films already shot at full quality, on the take they came from.
  function made(films) {
    for (const card of cards) {
      const mine = (films ?? []).filter((f) => f.take === card.dataset.take);
      card.querySelector(".made").innerHTML = mine.map((f) => '<a href="' + encodeURI(f.file) + '" target="_blank">' + (f.fine ? "4K film" : "Full-quality film") + "</a>").join("");
    }
  }
  function take(state) { job = state.job; made(state.films); show(); finished(); }
  const call = async (path, body) => {
    const res = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "cineshot answered " + res.status);
    return data;
  };
  function lost() { if (!live) return; live = false; was = true; job = null; $("how").textContent = "and run the command to shoot it at full quality."; show(); }
  async function connect() {
    if (location.protocol === "file:") return;
    let state;
    try { state = await call("api/state"); } catch { return; }
    if (!state.cineshot) return;
    live = true;
    $("how").textContent = "and it is shot at full quality, here.";
    take(state);
    const events = new EventSource("api/events");
    events.onmessage = (e) => take(JSON.parse(e.data));
    // The stream reconnects by itself; only when the server does not answer either is it gone.
    events.onerror = () => call("api/state").catch(() => { events.close(); lost(); });
  }

  for (const card of cards) {
    const video = card.querySelector("video");
    const play = () => video?.play().catch(() => {});
    const stop = () => { if (video && !card.dataset.chosen) video.pause(); };
    card.addEventListener("pointerenter", play); card.addEventListener("pointerleave", stop);
    card.addEventListener("focus", play); card.addEventListener("blur", stop);
    const button = card.querySelector(".choose");
    if (!button) continue;
    const choose = () => { if (button.disabled) return; for (const other of cards) { delete other.dataset.chosen; const b = other.querySelector(".choose"); if (b) b.textContent = "Choose this take"; if (other !== card) other.querySelector("video")?.pause(); } card.dataset.chosen = ""; button.textContent = "Chosen"; chosen = card; play(); show(); };
    button.addEventListener("click", choose);
    card.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === card) choose(); });
    card.querySelector(".sound")?.addEventListener("click", (e) => { video.muted = !video.muted; e.currentTarget.textContent = video.muted ? "Sound off" : "Sound on"; e.currentTarget.setAttribute("aria-pressed", String(!video.muted)); play(); });
  }
  fine.addEventListener("change", show);
  const copied = (button, words) => async () => { await navigator.clipboard.writeText(words()); const old = button.textContent; button.textContent = "Copied"; setTimeout(() => (button.textContent = old), 1200); };
  $("copy").addEventListener("click", copied($("copy"), () => cmd.textContent));
  $("copypath").addEventListener("click", copied($("copypath"), () => $("path").textContent));
  $("go").addEventListener("click", async () => {
    if (!chosen) return;
    try { take(await call("api/pick", { take: chosen.dataset.take, fine: fine.checked })); }
    catch (error) { if (error instanceof TypeError) lost(); else { job = { take: chosen.dataset.take, fine: fine.checked, state: "failed", error: error.message }; show(); } }
  });
  $("stop").addEventListener("click", () => call("api/stop", {}).then(take).catch(() => {}));
  // The count is by the second of film, which can take a while to shoot: the clock shows it is still going.
  setInterval(() => { if (live && job?.state === "shooting") show(); }, 1000);
  connect();
</script>
</html>
`;
  const index = join(outDir, "index.html");
  writeFileSync(index, html);
  return index;
}
