#!/usr/bin/env node
// Shoots the chosen take of every craft, and the reel, and hands them to the site.
//
//   node films.mjs [--quality draft|final|fine] [--jobs n] [--no-build] [--web dir] [name[=take] …]
//
//   node films.mjs                           every film below, at 1920x1080 and 60 fps
//   node films.mjs --quality fine            …drawn at 3840x2160 and scaled down, with motion blur (slow)
//   node films.mjs mailbox reel=noir         only these; "=take" shoots another take than the chosen one
//
// Each film is shot into out/<name>/, then its mp4 (encoded smaller for the web) and poster go to ../web/public/films/<name>/<take>.*
// and its entry in ../web/public/films/manifest.json is replaced. Takes that were not shot again keep theirs.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { direct, FFMPEG, length, QUALITY, shoot } from "../packages/cineshot/src/index.mjs";
import { HERE } from "./site.mjs";

// The take the site shows first for each film. Change one here, or for one run with name=take.
const CHOSEN = {
  "card-spread": "studio",
  "comet-text": "studio",
  "feature-cards": "studio",
  "folder": "studio",
  "mailbox": "studio",
  "peek-card": "studio",
  "prize-card": "studio",
  "soft-icons": "studio",
  "subscription-calendar": "studio",
  "tactile-button": "studio",
  "toast": "studio",
  "usage-meter": "studio",
  "reel": "studio",
};

const argv = process.argv.slice(2);
const VALUED = ["--quality", "--jobs", "--web"];
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i < 0 ? fallback : argv[i + 1]; };
const words = argv.filter((a, i) => !a.startsWith("--") && !VALUED.includes(argv[i - 1]));
const quality = opt("quality", "final");
if (!QUALITY[quality]) { console.error(`No such quality: ${quality}. One of: ${Object.keys(QUALITY).join(", ")}`); process.exit(1); }
const WEB = resolve(opt("web", join(HERE, "..", "web", "public", "films")));
const slug = (take) => take.replace(":", "-");

// The site's copy. A draft is small already; a full-quality film is encoded again for the web (the
// master in out/ is some 20 MB for the reel, the copy some 4 MB) and starts playing before it has all arrived.
const forWeb = (from, to) => {
  if (quality === "draft") return copyFileSync(from, to);
  const done = spawnSync(FFMPEG, ["-y", "-loglevel", "error", "-i", from, "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", to], { stdio: ["ignore", "inherit", "inherit"] });
  if (done.status !== 0) throw new Error(`could not encode ${from} for the web`);
};

const jobs = (words.length ? words : Object.keys(CHOSEN)).map((word) => { const [name, take] = word.split("="); return { name, take: take ?? CHOSEN[name] }; });
for (const job of jobs) if (!CHOSEN[job.name]) { console.error(`No film named ${job.name}. One of: ${Object.keys(CHOSEN).join(", ")}`); process.exit(1); }

// The films are of the source as it stands now, not of the last build.
if (!argv.includes("--no-build")) {
  const built = spawnSync(process.execPath, [join(HERE, "build.mjs")], { stdio: "inherit" });
  if (built.status !== 0) process.exit(1);
}

const manifestFile = join(WEB, "manifest.json");
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : [];
// Written after every film: a batch that stops half-way leaves a manifest that matches the files.
const save = () => { manifest.sort((a, b) => a.name.localeCompare(b.name)); writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + "\n"); };

const failed = [];
for (const { name, take } of jobs) {
  const planPath = join(HERE, "plans", `${name}.mjs`);
  try {
    const plan = (await import(pathToFileURL(planPath).href)).default;
    const film = direct(plan, take, planPath);
    const out = join(HERE, "out", name, `${name}-${slug(take)}${quality === "final" ? "" : `-${quality}`}.mp4`);
    console.log(`${name}: ${take} (${length(film).toFixed(1)}s) at ${quality}…`);
    const made = await shoot(film, { quality, out, jobs: Number(opt("jobs", 2)) });
    mkdirSync(join(WEB, name), { recursive: true });
    forWeb(made.out, join(WEB, name, `${slug(take)}.mp4`));
    copyFileSync(made.poster, join(WEB, name, `${slug(take)}.jpg`));
    const entry = {
      take, slug: slug(take), style: film.style, label: film.label, stage: film.stage, seconds: Math.round(made.seconds * 10) / 10,
      video: `/films/${name}/${slug(take)}.mp4`, poster: `/films/${name}/${slug(take)}.jpg`, quality,
    };
    let group = manifest.find((g) => g.name === name);
    if (!group) manifest.push((group = { name, takes: [] }));
    const at = group.takes.findIndex((t) => t.take === take);
    if (at < 0) group.takes.push(entry); else group.takes[at] = entry;
    save();
  } catch (error) { console.error(`${name}: ${error.message}`); failed.push(name); }
}
console.log(`\n${jobs.length - failed.length}/${jobs.length} films  →  ${WEB}${failed.length ? `\nfailed: ${failed.join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
