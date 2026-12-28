#!/usr/bin/env node
// The smoke run: films the demo page (test/demo/index.html) end to end through the CLI, the way a person
// would, and checks what came out. Locally and in .github/workflows/smoke.yml; exits non-zero on failure.
//
//   node packages/cineshot/test/smoke.mjs [--out dir] [--styles studio,void] [--take studio] [--stills-only] [--no-render-check]
//
//   1. stills of the page from its address alone (the auto-planned path), one run a style
//   2. one short draft take of a hand-written plan in which the button is hovered and pressed
//   3. the render check: the same stills from the browser as launch() starts it and from one made to
//      composite through GL on the CPU (SwiftShader). They must match. Chrome's plain software compositor,
//      which a machine without a GPU can fall back to, draws the tilted plane wrongly (the slab goes missing,
//      rows come back mirrored), and nothing else here would notice: the files are there, the size is fine.
//
// Every take is its own CLI run, so its wall time is the whole cost: browser start, planning, shooting,
// encoding. The times go to stdout, to <out>/smoke.json and, on a runner, to the job summary: this is how
// render time on a machine without a GPU gets measured.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus, platform, arch, release, tmpdir, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// `node --test packages/cineshot/test/` runs every file in the folder: this one is not a unit test.
if (process.env.NODE_TEST_CONTEXT) { console.log("smoke.mjs films video; run it on its own: node packages/cineshot/test/smoke.mjs"); process.exit(0); }

const { direct, length, launch, shoot, FFMPEG } = await import("../src/index.mjs");

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, "../src/cli.mjs");
const DEMO = pathToFileURL(join(HERE, "demo/index.html")).href;

const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i < 0 ? fallback : argv[i + 1]; };
const OUT = resolve(opt("out", join(tmpdir(), "cineshot-smoke")));
const STYLES = opt("styles", "studio,void").split(",").map((s) => s.trim()).filter(Boolean);
const TAKE = opt("take", "studio");
const slug = (take) => take.replace(":", "-");

// The hand-written plan: the pointer comes to the button, rests on it, presses. Short on purpose.
const plan = {
  name: "demo", title: "CineShot smoke test", line: "Release notes", sub: "cineshot smoke test",
  live: true, ui: { w: 1280, h: 800 }, endingLen: 1.6,
  scene: {
    url: DEMO,
    actions: [
      { at: 0.5, do: "move", to: "#publish", dur: 0.7 },
      { at: 2.3, do: "click", to: "#publish" },
      { at: 4.2, do: "leave" },
    ],
    beats: [
      { len: 2.0, on: "#publish", scale: "macro" },
      { len: 1.8, on: "#publish", scale: "medium" },
      { len: 1.8, on: "#card", scale: "wide" },
    ],
  },
};

const failures = [];
const rows = [];
const check = (ok, message) => { if (!ok) { failures.push(message); console.error(`  ✗ ${message}`); } return ok; };
const size = (file) => (existsSync(file) ? statSync(file).size : 0);
const kb = (bytes) => `${Math.round(bytes / 1024)} kB`;

// ffprobe is not everywhere; ffmpeg is. `ffmpeg -i file` with no output exits 1 and describes the file on stderr.
function probe(file) {
  const text = spawnSync(FFMPEG, ["-hide_banner", "-i", file], { encoding: "utf8" }).stderr ?? "";
  const d = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
  const v = /Stream #[^\n]*Video:\s*(\w+)[^\n]*?\b(\d{2,5})x(\d{2,5})\b[^\n]*?(?:([\d.]+)\s*fps)?/.exec(text);
  const fps = /Video:[^\n]*?([\d.]+)\s*fps/.exec(text);
  return {
    seconds: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null,
    video: v ? { codec: v[1], width: Number(v[2]), height: Number(v[3]), fps: fps ? Number(fps[1]) : null } : null,
    audio: /Stream #[^\n]*Audio:\s*(\w+)/.exec(text)?.[1] ?? null,
  };
}

// One CLI run. --no-open and --no-serve: nothing here may wait for a person or keep a server up.
function cineshot(label, args) {
  console.log(`\n${label}\n  cineshot ${args.join(" ")}`);
  const started = Date.now();
  const run = spawnSync(process.execPath, [CLI, ...args, "--no-open", "--no-serve"], { encoding: "utf8", env: { ...process.env, CI: process.env.CI ?? "true" }, timeout: 15 * 60 * 1000 });
  const took = (Date.now() - started) / 1000;
  const said = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim();
  if (said) console.log(said.split("\n").map((l) => `  | ${l}`).join("\n"));
  check(run.status === 0, `${label}: the CLI exited ${run.status ?? run.signal}${run.error ? ` (${run.error.message})` : ""}`);
  return took;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// How a browser draws: the GL renderer it reports, and whether the page is composited on it or in plain software.
async function drawing(browser) {
  const page = await browser.newPage();
  const gl = await page.evaluate(() => { const c = document.createElement("canvas").getContext("webgl"); const e = c?.getExtension("WEBGL_debug_renderer_info"); return c ? (e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "unnamed") : "none"; }).catch(() => "?");
  await page.close();
  const cdp = await browser.newBrowserCDPSession();
  const info = await cdp.send("SystemInfo.getInfo").catch(() => null);
  await cdp.detach().catch(() => {});
  return { gl: gl.replace(/^ANGLE \((.*)\)$/, "$1"), device: info ? `${info.gpu?.devices?.[0]?.vendorString ?? ""} ${info.gpu?.devices?.[0]?.deviceString ?? ""}`.trim() : "?", compositing: info?.gpu?.featureStatus?.gpu_compositing ?? "?" };
}

// What is doing the filming: the times mean nothing without it.
let browserVersion = "none", drawn = null;
try { const b = await launch(); browserVersion = `${b.browserType().name()} ${b.version()}`; drawn = await drawing(b); await b.close(); }
catch (error) { check(false, `no browser: ${error.message.split("\n")[0]}`); }
const ffmpegVersion = /version (\S+)/.exec(spawnSync(FFMPEG, ["-version"], { encoding: "utf8" }).stdout ?? "")?.[1] ?? "?";
const machine = { os: `${platform()} ${release()} ${arch()}`, cpus: cpus().length, cpu: cpus()[0]?.model?.trim() ?? "?", memoryGB: Math.round(totalmem() / 2 ** 30), node: process.version, browser: browserVersion, gl: drawn?.gl ?? "?", compositing: drawn?.compositing ?? "?", ffmpeg: `${ffmpegVersion} (${FFMPEG === "ffmpeg" ? "on PATH" : "ffmpeg-static"})` };
console.log(Object.entries(machine).map(([k, v]) => `${k}: ${v}`).join("\n"));

if (!failures.length) {
  // 1. Stills from the address alone.
  const urlDir = join(OUT, "url");
  for (const style of STYLES) {
    const took = cineshot(`stills, ${style}`, [DEMO, "--stills", "--styles", style, "--jobs", "1", "--out", urlDir]);
    const sheet = join(urlDir, "takes", `${slug(style)}.sheet.jpg`);
    const info = existsSync(sheet) ? probe(sheet) : {};
    check(size(sheet) > 15 * 1024, `stills, ${style}: ${sheet} is ${existsSync(sheet) ? `only ${kb(size(sheet))}` : "missing"}`);
    check(!existsSync(sheet) || (info.video?.width ?? 0) >= 960, `stills, ${style}: the contact sheet is ${info.video?.width ?? "?"} px wide`);
    rows.push({ what: "stills", take: style, took, file: sheet, bytes: size(sheet), detail: info.video ? `${info.video.width}x${info.video.height} sheet` : "" });
  }
  check(size(join(urlDir, "index.html")) > 1000, "stills: no page to choose on (index.html)");
  check(size(join(urlDir, "job.json")) > 10, "stills: no job.json, so `cineshot pick` could not follow");

  // 2. One draft take of the plan, with the hover and the press in it.
  if (!argv.includes("--stills-only")) {
    const planFile = join(OUT, "demo.plan.json");
    writeFileSync(planFile, JSON.stringify(plan, null, 2));
    const planDir = join(OUT, "plan");
    const want = length(direct(plan, TAKE, planFile));
    const took = cineshot(`draft, ${TAKE}`, [planFile, "--styles", TAKE, "--jobs", "1", "--out", planDir]);
    const film = join(planDir, "takes", `${slug(TAKE)}.mp4`);
    const info = existsSync(film) ? probe(film) : {};
    check(size(film) > 50 * 1024, `draft, ${TAKE}: ${film} is ${existsSync(film) ? `only ${kb(size(film))}` : "missing"}`);
    if (existsSync(film)) {
      check(info.seconds != null && Math.abs(info.seconds - want) < 0.25, `draft, ${TAKE}: the film runs ${info.seconds ?? "?"}s, the plan is ${want.toFixed(2)}s`);
      check(info.video?.codec === "h264" && info.video.width >= 640 && info.video.height >= 360, `draft, ${TAKE}: video is ${info.video ? `${info.video.codec} ${info.video.width}x${info.video.height}` : "missing"}`);
      check(info.audio === "aac", `draft, ${TAKE}: the sound track is ${info.audio ?? "missing"}`);
      check(size(film.replace(/\.mp4$/, ".jpg")) > 5 * 1024, `draft, ${TAKE}: no poster frame beside the film`);
    }
    const frames = info.seconds && info.video?.fps ? Math.round(info.seconds * info.video.fps) : null;
    rows.push({ what: "draft", take: TAKE, took, file: film, bytes: size(film), seconds: info.seconds, frames, detail: info.video ? `${info.seconds?.toFixed(1)}s film, ${info.video.width}x${info.video.height} at ${info.video.fps} fps${frames ? `, ${(took / info.seconds).toFixed(1)}s a film second` : ""}` : "" });
  }

  // 3. The render check.
  if (!argv.includes("--no-render-check")) {
    console.log("\nrender check");
    const { chromium } = createRequire(resolve(HERE, "../src/shoot.mjs"))("playwright-core");
    const GL = ["--hide-scrollbars", "--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
    const film = direct(plan, "void", join(OUT, "demo.plan.json"));
    const sheets = {};
    for (const [name, start] of [["as-launched", launch], ["gl-on-cpu", () => chromium.launch({ headless: true, channel: "chrome", args: GL }).catch(() => chromium.launch({ headless: true, args: GL }))]]) {
      const started = Date.now();
      let browser = null;
      try {
        browser = await start();
        const how = await drawing(browser);
        const made = await shoot(film, { quality: "draft", stills: true, out: join(OUT, "render", `${name}.mp4`), browser, jobs: 1, log: () => {}, warn: (m) => console.error(`  ${m}`) });
        sheets[name] = made.sheet;
        // The comparison means nothing if the second browser fell back to plain software as well.
        if (name === "gl-on-cpu") check(how.compositing !== "disabled_software", "render check: the browser would not composite through GL even when asked to (--use-angle=swiftshader --enable-unsafe-swiftshader), so there is nothing sound to compare with");
        const took = (Date.now() - started) / 1000;
        console.log(`  ${name}: ${took.toFixed(1)}s, ${how.gl}, compositing ${how.compositing}`);
        rows.push({ what: "render check", take: name, took, file: made.sheet, bytes: size(made.sheet), detail: `${how.gl}; compositing ${how.compositing}` });
      } catch (error) { check(false, `render check, ${name}: ${error.message.split("\n")[0]}`); }
      finally { await browser?.close().catch(() => {}); }
    }
    if (sheets["as-launched"] && sheets["gl-on-cpu"]) {
      const said = spawnSync(FFMPEG, ["-hide_banner", "-i", sheets["as-launched"], "-i", sheets["gl-on-cpu"], "-filter_complex", "ssim", "-f", "null", "-"], { encoding: "utf8" }).stderr ?? "";
      const alike = Number(/SSIM Y:([\d.]+)/.exec(said)?.[1] ?? NaN);
      console.log(`  alike: ${alike} (1 is the same picture)`);
      // Measured on one machine: GPU against GL-on-CPU 0.9996; either against the plain software compositor 0.87.
      check(alike >= 0.985, `render check: the browser as launched draws another picture than GL compositing does (luma SSIM ${alike}, want 0.985 or more). On a machine with no GPU this is Chrome's plain software compositor, which draws the tilted plane wrongly. Compare ${sheets["as-launched"]} with ${sheets["gl-on-cpu"]}. launch() moves to GL on the CPU by itself when it finds software compositing, so either it did not find it here or the browser would not be moved; setting CINESHOT_CHROME_ARGS="--use-angle=swiftshader --enable-unsafe-swiftshader" forces it.`);
      rows.push({ what: "render check", take: "alike", took: 0, file: "", bytes: 0, detail: `luma SSIM ${alike} between the two (0.985 or more passes)` });
    }
  }
}

const ok = failures.length === 0;
const table = ["| | take | wall time | size | |", "|---|---|---:|---:|---|", ...rows.map((r) => `| ${r.what} | ${r.take} | ${r.file ? `${r.took.toFixed(1)}s` : ""} | ${r.file ? kb(r.bytes) : ""} | ${r.detail} |`)].join("\n");
const summary = `## CineShot smoke: ${ok ? "passed" : "failed"}\n\n${table}\n\n${machine.os}, ${machine.cpus} × ${machine.cpu}, ${machine.memoryGB} GB · Node ${machine.node} · ${machine.browser} (${machine.gl}; compositing ${machine.compositing}) · ffmpeg ${machine.ffmpeg}\n\nA take's wall time is one whole CLI run: starting the browser, planning, shooting, encoding.\n${failures.length ? `\n### Failed\n\n${failures.map((f) => `- ${f}`).join("\n")}\n` : ""}`;
writeFileSync(join(OUT, "smoke.json"), JSON.stringify({ ok, machine, takes: rows, failures }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(`\n${summary}\n${OUT}`);
process.exit(ok ? 0 : 1);
