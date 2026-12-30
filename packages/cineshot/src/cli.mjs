#!/usr/bin/env node
// cineshot: cinematic films of live UI.
//
// Exit codes: 0 done, 1 something failed (a take, a check, a file), 2 the command line was wrong, 130 stopped with Ctrl-C.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { direct, STYLES } from "./direct.mjs";
import { DEFAULT_TAKES, defaultTakes, loadJob, pick, roll, saveJob, takes } from "./takes.mjs";

const PACKAGE = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const USAGE = `cineshot ${PACKAGE.version}: cinematic films of live UI

  cineshot <url | page.html | plan.json | plan.mjs> [options]
                                                    shoot draft takes, then choose one in the browser
  cineshot open [dir]                               the page to choose on, for takes shot earlier
  cineshot pick <take> [--fine] [--out dir]         the chosen take at full quality, without the page
  cineshot plan <url> [--out plan.json]             write the plan, to edit by hand
  cineshot shoot <film.json> [--draft|--final|--fine] [--stills] [--out film.mp4]
  cineshot styles                                   the styles a take can be shot in
  cineshot doctor                                   check Node, the browser and ffmpeg
  cineshot install-browser                          download Chromium, for a machine with no Chrome or Edge

Takes
  --styles <a,b:2>    takes to shoot: ${Object.keys(STYLES).join(", ")}; "style:2" is another seed
                      (default: ${DEFAULT_TAKES.join(",")})
  --dark, --light     only takes on that stage
  --seeds <n>         n seeds of every style in the list
  --stills            contact sheets only: seconds, not minutes
  --jobs <n>          takes shot at once (default 2)
  --out <dir>         where the takes go (default ./cineshot-out/<name>)

The page
  --select <css>      film this part of the page
  --hide <css,css>    hide these (banners, chat bubbles)
  --size <WxH>        the page's viewport (default 1280x800)
  --tier <live|still> how a URL is filmed: live (it performs on the film's clock) or still (one sharp
                      picture a shot, only the camera moves). Default: live, unless the page moves by
                      itself or will not be stepped, which a look of a second decides

Choosing
  --no-serve          write the page and stop: open index.html, it gives the command to run
  --serve             serve the page even when not at a terminal
  --no-open           do not open the browser
  --port <n>          the port to serve on (default: any free one)

  -h, --help          this
  -v, --version       ${PACKAGE.version}

Everything is rendered on this machine. The page is served on 127.0.0.1 only.
`;

export class UsageError extends Error {}

const whole = (lo, hi) => (text, flag) => {
  if (!/^\d+$/.test(text) || Number(text) < lo || Number(text) > hi) throw new UsageError(`${flag} takes a whole number from ${lo} to ${hi}, not "${text}".`);
  return Number(text);
};
const some = (text, flag) => { if (!text.trim()) throw new UsageError(`${flag} needs a value.`); return text; };
const list = (text, flag) => { const items = text.split(",").map((s) => s.trim()).filter(Boolean); if (!items.length) throw new UsageError(`${flag} needs a value.`); return items; };
const takeList = (text, flag) => list(text, flag).map((take) => {
  const [style, seed, more] = take.split(":");
  if (!Object.hasOwn(STYLES, style)) throw new UsageError(`${flag}: no such style "${style}". One of: ${Object.keys(STYLES).join(", ")}.`);
  if (more != null || (seed != null && !/^[1-9]\d{0,2}$/.test(seed))) throw new UsageError(`${flag}: "${take}" is not a take. A take is a style, or style:seed with a seed from 1 (as in ${style}:2).`);
  return take;
});
const size = (text, flag) => {
  const m = /^(\d+)[x×](\d+)$/i.exec(text);
  if (!m || m[1] < 320 || m[1] > 3840 || m[2] < 240 || m[2] > 2160) throw new UsageError(`${flag} takes a width and a height, as in 1280x800 (320x240 to 3840x2160), not "${text}".`);
  return { w: Number(m[1]), h: Number(m[2]) };
};
const tier = (text, flag) => { if (!["live", "still", "auto"].includes(text)) throw new UsageError(`${flag} takes live, still or auto, not "${text}".`); return text; };
const port = (text, flag) => { if (text !== "0" && !(/^\d+$/.test(text) && text >= 1024 && text <= 65535)) throw new UsageError(`${flag} takes a port from 1024 to 65535 (or 0 for any free one), not "${text}".`); return Number(text); };

// A flag with a reader takes a value; null is a switch.
const FLAGS = {
  select: some, hide: list, styles: takeList, takes: takeList, seeds: whole(1, 9), size, tier, out: some, jobs: whole(1, 16), port,
  scenes: (text, flag) => list(text, flag).map((n) => whole(1, 999)(n, flag)), mblur: whole(1, 16),
  stills: null, dark: null, light: null, fine: null, draft: null, final: null, serve: null, "no-serve": null, "no-open": null, json: null,
  help: null, version: null,
};
// What each command takes: how many words after it, and which flags.
const COMMANDS = {
  takes: { words: [1, 1], flags: "select hide styles takes seeds size tier out jobs stills dark light serve no-serve no-open port", usage: "cineshot <url | page.html | plan.json | plan.mjs> [options]" },
  open: { words: [0, 1], flags: "no-open port", usage: "cineshot open [dir] [--no-open] [--port n]" },
  pick: { words: [1, 1], flags: "fine out jobs", usage: "cineshot pick <take> [--fine] [--out dir]" },
  plan: { words: [1, 1], flags: "select hide size tier out", usage: "cineshot plan <url> [--select css] [--hide css,css] [--size WxH] [--tier live|still] [--out plan.json]" },
  shoot: { words: [1, 1], flags: "draft final fine stills out scenes mblur jobs styles", usage: "cineshot shoot <film.json> [--draft|--final|--fine] [--stills] [--out film.mp4]" },
  styles: { words: [0, 0], flags: "json", usage: "cineshot styles [--json]" },
  doctor: { words: [0, 0], flags: "", usage: "cineshot doctor" },
  "install-browser": { words: [0, 0], flags: "", usage: "cineshot install-browser" },
};
const SHORT = { "-h": "--help", "-v": "--version", "-V": "--version" };

// The nearest name, if one is near: for "did you mean".
function near(word, names) {
  const distance = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const last = row; row = [i]; for (let j = 1; j <= b.length; j++) row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); }
    return row[b.length];
  };
  const best = names.map((name) => [distance(word, name), name]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(1, Math.floor(word.length / 3)) ? best[1] : null;
}

// argv → { command, words, flags }. Throws a UsageError that says what was wrong. Touches nothing.
export function parse(argv) {
  const words = [];
  const given = [];
  for (let i = 0; i < argv.length; i++) {
    let arg = SHORT[argv[i]] ?? argv[i];
    if (arg === "--") { words.push(...argv.slice(i + 1)); break; }
    if (!arg.startsWith("-") || arg === "-") { words.push(arg); continue; }
    if (!arg.startsWith("--")) throw new UsageError(`Unknown flag ${arg}. Flags are written with two dashes, as in --stills.`);
    const eq = arg.indexOf("=");
    const name = arg.slice(2, eq < 0 ? undefined : eq);
    const flag = `--${name}`;
    if (!Object.hasOwn(FLAGS, name)) { const meant = near(name, Object.keys(FLAGS)); throw new UsageError(`Unknown flag ${flag}.${meant ? ` Did you mean --${meant}?` : ""}`); }
    if (!FLAGS[name]) {
      if (eq >= 0) throw new UsageError(`${flag} takes no value.`);
      given.push([name, true]);
    } else {
      const value = eq >= 0 ? arg.slice(eq + 1) : argv[++i];
      if (value == null || (eq < 0 && value.startsWith("--"))) throw new UsageError(`${flag} needs a value.`);
      given.push([name, FLAGS[name](value, flag)]);
    }
  }
  const flags = Object.fromEntries(given);
  if (flags.help || words[0] === "help") return { command: "help", words: [], flags };
  if (flags.version) return { command: "version", words: [], flags };
  if (!words.length) throw new UsageError("Nothing to film. Give a URL or a plan, as in: cineshot https://example.com");
  const command = Object.hasOwn(COMMANDS, words[0]) && words[0] !== "takes" ? words.shift() : "takes";
  const spec = COMMANDS[command];
  const allowed = spec.flags.split(" ");
  for (const [name] of given) if (!allowed.includes(name)) throw new UsageError(`--${name} does not go with ${command === "takes" ? "shooting takes" : `"cineshot ${command}"`}.\nUsage: ${spec.usage}`);
  if (words.length < spec.words[0]) throw new UsageError(`Usage: ${spec.usage}`);
  if (words.length > spec.words[1]) throw new UsageError(`Did not expect "${words[spec.words[1]]}".\nUsage: ${spec.usage}`);
  const clash = (...names) => { const on = names.filter((n) => flags[n]); if (on.length > 1) throw new UsageError(`--${on[0]} and --${on[1]} cannot both be given.`); };
  clash("dark", "light"); clash("draft", "final", "fine"); clash("serve", "no-serve"); clash("styles", "takes");
  if (flags["no-serve"] && flags.port != null) throw new UsageError("--port and --no-serve cannot both be given.");
  if (flags.takes) { flags.styles = flags.takes; delete flags.takes; }
  if (command === "pick" && takeList(words[0], "pick").length !== 1) throw new UsageError(`One take at a time.\nUsage: ${spec.usage}`);
  return { command, words, flags };
}

const isUrl = (text) => /^(https?|file):/.test(text) || /^localhost(:\d+)?(\/|$)/.test(text);
const bareHost = (text) => /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(text);

// Progress, one line that is redrawn on a terminal and plain lines at each quarter anywhere else.
function board(out = process.stderr) {
  const tty = !!out.isTTY && !process.env.CI;
  const rows = new Map();
  let timer = null;
  const wipe = () => { if (tty && rows.size) out.write("\r\x1b[2K"); };
  const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
  const draw = () => {
    if (!tty || !rows.size) return;
    const cells = [...rows].map(([name, row]) => { const n = Math.round(row.fraction * 8); return `${name} ${"█".repeat(n)}${"░".repeat(8 - n)} ${String(Math.round(row.fraction * 100)).padStart(2)}%`; });
    const since = Math.min(...[...rows.values()].map((row) => row.started));
    out.write(`\r\x1b[2K${`  ${cells.join("   ")}   ${clock(Date.now() - since)}`.slice(0, (out.columns || 80) - 1)}`);
  };
  return {
    progress({ take = "film", fraction = 0, done = false }) {
      if (done) { wipe(); rows.delete(take); if (!rows.size) { clearInterval(timer); timer = null; } return draw(); }
      const row = rows.get(take) ?? { started: Date.now(), said: 0 };
      rows.set(take, row);
      row.fraction = fraction;
      if (tty) { timer ??= setInterval(draw, 1000); timer.unref(); return draw(); }
      const quarter = Math.floor(fraction * 4);
      // (Not for a take that is over in seconds, as contact sheets are: its own line says enough.)
      if (quarter > row.said) { row.said = quarter; if (Date.now() - row.started > 10000) out.write(`  ${take} ${quarter * 25}%\n`); }
    },
    log(message) { wipe(); console.log(message); draw(); },
    warn(message) { wipe(); console.error(message); draw(); },
    end() { wipe(); rows.clear(); clearInterval(timer); timer = null; },
  };
}

function openBrowser(url) {
  const [command, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try { spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch {}
}

// A yes-or-no question on the terminal: Enter is yes; Ctrl-D, or being stopped, is no.
export function confirm(question, { signal, input = process.stdin, output = process.stderr } = {}) {
  return new Promise((done) => {
    const rl = createInterface({ input, output });
    const end = (answer) => { signal?.removeEventListener("abort", no); done(answer); rl.close(); };
    const no = () => end(false);
    signal?.addEventListener("abort", no, { once: true });
    rl.on("SIGINT", () => process.emit("SIGINT")); // readline keeps Ctrl-C to itself
    rl.on("close", no);
    rl.question(`${question} [Y/n] `, (text) => end(/^(y(es)?)?$/i.test(text.trim())));
  });
}

// Finds a browser before any work is done, and offers to download one if there is none. Someone has to be there
// to say yes: a script or a CI job gets the error, which names the command.
async function readyBrowser({ signal, say = console.error } = {}) {
  const { startBrowser, installBrowser, NoBrowser } = await import("./find-browser.mjs");
  const look = async () => { const { browser } = await startBrowser({ headless: true }); await browser.close(); };
  try { return await look(); }
  catch (error) {
    if (!(error instanceof NoBrowser) || !error.fetchable || !process.stdin.isTTY || !process.stderr.isTTY || process.env.CI) throw error;
    say("There is no Chrome or Edge here to film with.");
    if (!(await confirm("Download Chromium for CineShot to use (about 200 MB)?", { signal }))) throw error;
    await installBrowser({ signal });
    await look();
  }
}

// Node, a browser to film with, and ffmpeg. Returns the exit code.
async function doctor(say = console.log) {
  let bad = 0;
  const line = (ok, what, hint) => { if (!ok) bad++; say(`${ok ? "✓" : "✗"} ${what}${!ok && hint ? `\n    ${hint}` : ""}`); };
  const need = Number(/\d+/.exec(PACKAGE.engines.node)[0]);
  line(Number(process.versions.node.split(".")[0]) >= need, `Node ${process.versions.node}`, `cineshot needs Node ${need} or newer.`);
  try {
    const { startBrowser } = await import("./find-browser.mjs");
    const { browser, name } = await startBrowser({ headless: true, args: ["--hide-scrollbars"] });
    line(true, `${name} ${browser.version()}`);
    // Asked of the browser as it starts by itself; a shoot moves one that says "software" onto GL on the CPU.
    const { compositing } = await import("./shoot.mjs");
    const gpu = await compositing(browser);
    await browser.close();
    say(gpu === "disabled_software" ? "  It has no GPU to composite with here: films are drawn through GL on the CPU, several times slower." : gpu ? "  It composites on the GPU." : "  It would not say how it composites.");
  } catch (error) { line(false, error.message); }
  try {
    const { FFMPEG } = await import("./shoot.mjs");
    const version = spawnSync(FFMPEG, ["-version"], { encoding: "utf8" });
    if (version.status !== 0) throw new Error(version.error?.message ?? `${FFMPEG} did not run`);
    const x264 = /libx264/.test(spawnSync(FFMPEG, ["-hide_banner", "-encoders"], { encoding: "utf8" }).stdout ?? "");
    line(x264, `${version.stdout.split("\n")[0].replace(/ Copyright.*/, "")}${FFMPEG === "ffmpeg" ? "" : " (the one that comes with cineshot)"}${x264 ? "" : ", but it has no libx264 encoder"}`, "Install an ffmpeg built with libx264 and put it on the PATH.");
  } catch (error) {
    line(false, "No ffmpeg", `Install ffmpeg and put it on the PATH. (The copy that comes with cineshot is fetched by ffmpeg-static's install script; with pnpm, allow it: pnpm approve-builds.)\n    ${String(error.message).split("\n")[0]}`);
  }
  say(bad ? `\n${bad} thing${bad > 1 ? "s" : ""} to fix.` : "\nReady to shoot.");
  return bad ? 1 : 0;
}

export async function main(argv) {
  let parsed;
  try { parsed = parse(argv); }
  catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`cineshot: ${error.message}\nSee: cineshot --help`);
    return 2;
  }
  const { command, words, flags } = parsed;
  if (command === "help") { console.log(USAGE); return 0; }
  if (command === "version") { console.log(PACKAGE.version); return 0; }
  if (command === "styles") {
    if (flags.json) console.log(JSON.stringify(Object.entries(STYLES).map(([name, s]) => ({ name, label: s.label, stage: s.stage, blurb: s.blurb, default: DEFAULT_TAKES.includes(name) })), null, 2));
    else {
      for (const [name, s] of Object.entries(STYLES)) console.log(`${name.padEnd(11)}${s.stage.padEnd(7)}${s.blurb}`);
      console.log(`\nShot when none are named: ${DEFAULT_TAKES.join(", ")}  (--dark: ${defaultTakes("dark").join(", ")}; --light: ${defaultTakes("light").join(", ")})\n"style:2" is the same style from other camera positions.`);
    }
    return 0;
  }
  if (command === "doctor") return doctor();

  // Ctrl-C: once to stop cleanly (browsers closed, ffmpeg ended, nothing half-made left), twice to leave at once.
  const stop = new AbortController();
  const show = board();
  let asked = 0;
  const onSignal = (code) => () => {
    if (asked++) process.exit(code);
    show.end();
    stop.abort();
  };
  process.on("SIGINT", onSignal(130));
  process.on("SIGTERM", onSignal(143));
  const stopped = new Promise((done) => stop.signal.addEventListener("abort", done, { once: true }));
  const fail = (message) => { show.end(); console.error(`cineshot: ${message}`); return 1; };

  let ready = null;
  const browser = () => (ready ??= readyBrowser({ signal: stop.signal }));

  // What the planner said of the page: the shoot finds the same things, and need not say them again.
  const planned = [];
  // A plan from a URL (written for it), a .json file, or a module's default export.
  async function planFrom(source) {
    const file = resolve(source);
    // A page on disk is a page: filmed from its file: address.
    if (!isUrl(source) && /\.x?html?$/i.test(file) && existsSync(file)) source = pathToFileURL(file).href;
    if (!isUrl(source) && !existsSync(file)) {
      if (bareHost(source)) source = `https://${source}`;
      else throw new Error(/[./\\]/.test(source) ? `No such file: ${source}` : `"${source}" is not a command, a URL or a file.${near(source, Object.keys(COMMANDS)) ? ` Did you mean "cineshot ${near(source, Object.keys(COMMANDS))}"?` : ""}`);
    }
    if (isUrl(source)) {
      const url = /^localhost/.test(source) ? `http://${source}` : source;
      await browser();
      const { autoplan } = await import("./url/autoplan.mjs");
      show.log(`looking at ${url}…`);
      const plan = await autoplan({ url, select: flags.select ?? null, hide: flags.hide ?? [], ui: flags.size ?? { w: 1280, h: 800 }, warn: (m) => { planned.push(m); show.warn(`  ${m}`); } });
      // --tier: the plan says how its page is filmed (still: true or false); left unsaid, the shoot looks and decides.
      if (flags.tier && flags.tier !== "auto") plan.still = flags.tier === "still";
      return { plan, planPath: "." };
    }
    // A plan file says these itself (select, hide, ui, still): a flag that silently did nothing would be worse.
    const pageFlag = ["select", "hide", "size", "tier"].find((name) => flags[name] != null);
    if (pageFlag) throw new UsageError(`--${pageFlag} goes with a URL. A plan file says it itself (${{ select: '"select"', hide: '"hide"', size: '"ui": { "w", "h" }', tier: '"still": true or false' }[pageFlag]}): edit ${source}.`);
    if (file.endsWith(".json")) {
      let plan;
      try { plan = JSON.parse(readFileSync(file, "utf8")); } catch (error) { throw new Error(`${source} is not JSON: ${error.message}`); }
      // A folder's job.json holds the plan its takes were shot from (or the path of one that is a module).
      if (plan && !plan.scene && !plan.scenes && plan.planPath) return planFrom(plan.planPath);
      if (plan && !plan.scene && !plan.scenes && plan.plan) plan = plan.plan;
      if (!plan || typeof plan !== "object" || !(plan.scene ?? plan.scenes?.[0])) throw new Error(`${source} is not a plan: a plan has a "scene" (or "scenes") with "url" and "beats". Write one from a page with: cineshot plan <url>`);
      if (plan.scenes?.[0]?.shots) throw new Error(`${source} is a film (its scenes have shots, not beats): shoot it with "cineshot shoot ${source}"`);
      return { plan, planPath: file };
    }
    const plan = (await import(pathToFileURL(file).href)).default;
    if (!plan || typeof plan !== "object") throw new Error(`${source} has no plan: a plan module's default export is the plan.`);
    return { plan, planPath: file };
  }

  // The page, served until Ctrl-C. Returns the exit code.
  async function host(outDir) {
    const { serve } = await import("./serve.mjs");
    const server = await serve(outDir, { port: flags.port ?? 0, log: show.log, progress: show.progress });
    show.log(`\nChoose a take:  ${server.url}\nServed from this machine only, until Ctrl-C. Later: npx cineshot open ${JSON.stringify(outDir)}`);
    if (!flags["no-open"] && process.stdout.isTTY && !process.env.CI) openBrowser(server.url);
    await stopped;
    const busy = server.busy();
    if (busy) show.log("stopping the shoot…");
    await server.close();
    return busy ? 130 : 0;
  }

  try {
    if (command === "install-browser") {
      const { installBrowser, startBrowser } = await import("./find-browser.mjs");
      await installBrowser({ signal: stop.signal });
      const found = await startBrowser({ headless: true });
      await found.browser.close();
      console.log(`Ready to shoot, with ${found.name}.`);
    } else if (command === "shoot") {
      const file = resolve(words[0]);
      if (!existsSync(file)) return fail(`No such file: ${words[0]}`);
      let film = JSON.parse(readFileSync(file, "utf8"));
      // A plan is filmed as its first take.
      if (!film.scenes?.[0]?.shots) film = direct(film, flags.styles?.[0] ?? "studio", file);
      await browser();
      const out = resolve(flags.out ?? film.out ?? `${film.name ?? "film"}.mp4`);
      await roll({ take: film.take ?? film.name ?? "film", ...film }, { quality: flags.draft ? "draft" : flags.fine ? "fine" : "final", stills: !!flags.stills, out, base: dirname(file), scenes: flags.scenes, mblur: flags.mblur, jobs: flags.jobs, log: show.log, warn: show.warn }, { signal: stop.signal, progress: show.progress });
    } else if (command === "plan") {
      const { plan } = await planFrom(words[0]);
      const out = resolve(flags.out ?? `${plan.name}.plan.json`);
      writeFileSync(out, JSON.stringify(plan, null, 2));
      console.log(`${out}\nEdit it, then: cineshot ${out}`);
    } else if (command === "pick") {
      const outDir = resolve(flags.out ?? ".");
      if (!existsSync(join(outDir, "job.json"))) return fail(`No takes in ${outDir}. Give the folder the takes were shot into: cineshot pick ${words[0]} --out <dir>`);
      const { plan, planPath } = await loadJob(outDir);
      await browser();
      await pick(plan, words[0], { planPath, outDir, fine: !!flags.fine, jobs: flags.jobs, log: show.log, warn: show.warn, progress: show.progress, signal: stop.signal });
    } else if (command === "open") {
      const outDir = resolve(words[0] ?? ".");
      if (!existsSync(join(outDir, "job.json")) || !existsSync(join(outDir, "index.html"))) return fail(`No takes in ${outDir}. Give the folder the takes were shot into (it holds index.html and job.json).`);
      return await host(outDir);
    } else {
      const { plan, planPath } = await planFrom(words[0]);
      await browser();
      if (stop.signal.aborted) return 130;
      const outDir = resolve(flags.out ?? join("cineshot-out", plan.name));
      saveJob(outDir, plan, planPath);
      const made = await takes(plan, { planPath, outDir, takes: flags.styles, seeds: flags.seeds, stage: flags.dark ? "dark" : flags.light ? "light" : undefined, stills: !!flags.stills, jobs: flags.jobs ?? 2, log: show.log, progress: show.progress, signal: stop.signal, said: planned });
      show.end();
      if (made.stopped) return 130;
      if (!made.good) return 1;
      // Stills are the quick look, and a script or a CI job must not be left waiting on a server.
      const serving = flags.serve || (!flags["no-serve"] && !flags.stills && process.stdout.isTTY && !process.env.CI);
      if (serving) return await host(outDir);
      console.log(`To choose in the browser and shoot from the page: npx cineshot open ${JSON.stringify(outDir)}`);
      return 0;
    }
    return 0;
  } catch (error) {
    if (stop.signal.aborted) { show.end(); return asked ? 130 : 1; }
    if (error instanceof UsageError) { show.end(); console.error(`cineshot: ${error.message}\nSee: cineshot --help`); return 2; }
    return fail(error?.message ?? String(error));
  } finally { show.end(); }
}

// Run when this file is the program (through npx it is reached by a link), not when it is imported.
const invoked = process.argv[1] ? (() => { try { return realpathSync(process.argv[1]); } catch { return process.argv[1]; } })() : "";
if (invoked === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => { console.error(error); process.exit(1); });
}
