// Live scenes in shoot(): contact sheets of pages we serve ourselves. No network.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { launch, shoot } from "../src/shoot.mjs";
import { serve } from "./url-fixtures.mjs";

let browser, site, dir;
before(async () => { browser = await launch(); site = await serve(); dir = mkdtempSync(join(tmpdir(), "cineshot-url-")); });
after(async () => { await browser?.close(); await site?.close(); rmSync(dir, { recursive: true, force: true }); });

const ui = { w: 1280, h: 800 };
// The page tells the server what it saw: the only way to ask a page inside shoot() anything.
const tell = (at, what) => ({ at, do: "eval", js: `fetch("/said?" + encodeURIComponent(${what}))` });
const said = () => site.hits.filter((h) => h.startsWith("/said?")).map((h) => decodeURIComponent(h.slice(6)));
async function film(name, scene, opts = {}) {
  const lines = [], traces = [];
  site.hits.length = 0;
  const result = await shoot({ name, scenes: [{ ui, ...scene, url: site.origin + scene.url }] }, { quality: "draft", stills: true, out: join(dir, `${name}.mp4`), browser, jobs: 1, log: (m) => lines.push(m), warn: (m) => lines.push(m), trace: (t) => traces.push(t), ...opts });
  return { result, log: lines.join("\n"), traces };
}
const size = (png) => { const b = readFileSync(png); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
// The colour of a still at a share of its width and height, averaged over a small patch (the film has depth of field).
async function colour(png, fx, fy) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async ([data, fx, fy]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
      c.drawImage(bitmap, 0, 0);
      const d = c.getImageData(Math.round(bitmap.width * fx) - 8, Math.round(bitmap.height * fy) - 8, 16, 16).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (const k of [0, 1, 2]) sum[k] += d[i + k];
      return sum.map((v) => Math.round(v / (d.length / 4)));
    }, [readFileSync(png).toString("base64"), fx, fy]);
  } finally { await page.close(); }
}

test("a live page: missing targets are warnings, the page cannot leave, and it is filmed live", async () => {
  const { result, log } = await film("simple", {
    url: "/simple", live: true,
    actions: [
      { at: 0.1, do: "click", to: "#press" }, { at: 0.3, do: "click", to: "#not-there" }, { at: 0.4, do: "hover", to: "]]not a selector" },
      { at: 0.5, do: "click", to: "#away" }, { at: 0.7, do: "click", to: "#blank" }, { at: 0.9, do: "click", to: "#send" }, { at: 1.1, do: "click", to: "#open" }, { at: 1.3, do: "click", to: "#go" },
      { at: 1.5, do: "click", to: { x: 60, y: 60, w: 20, h: 20 } }, { at: 1.6, do: "key", key: "NoSuchKey" },
      tell(1.8, "JSON.stringify([!!window.__pressed, location.pathname, typeof window.__step, typeof window.__rect, window.__rect('.twin').w > 0])"),
    ],
    shots: [{ len: 0.7, on: "#title", scale: "medium" }, { len: 0.7, on: "#not-there", scale: "macro", focus: "#nor-this", rack: { at: 0.2, to: "]]" } }, { len: 0.7, on: { x: 60, y: 60, w: 400, h: 200 }, scale: "macro", cam: { toward: "#gone" } }],
  });
  assert.deepEqual(result.tiers, ["live"]);
  assert.equal(result.tier, "live");
  assert.equal(result.stills.length, 3);
  assert.deepEqual(size(result.stills[0]), [960, 540]);
  assert.deepEqual(said(), ['[true,"/simple","function","function",true]']);
  assert.ok(!site.hits.includes("/other"), `left the page: ${site.hits}`);
  assert.match(log, /the click at 0\.3s was skipped: nothing to press at "#not-there"/);
  assert.match(log, /nothing on the page at "#not-there" \(the shot's subject\)/);
  assert.match(log, /tried to leave for .*\/other: stopped/);
});

test("a stage of our own still fails loudly on a missing target", async () => {
  await assert.rejects(film("loud", { url: "/simple", shots: [{ len: 0.4, on: "#not-there" }] }), /nothing to film at "#not-there"/);
  await assert.rejects(film("loud2", { url: "/simple", actions: [{ at: 0, do: "click", to: "#not-there" }], shots: [{ len: 0.4, on: "#title" }] }), /nothing to press at "#not-there"/);
  const { result } = await film("ours", { url: "/simple", shots: [{ len: 0.4, on: "#title" }] });
  assert.deepEqual([result.tiers, result.tier], [["stage"], "stage"]);
});

test("the still tier: a page that moves by itself, moves on a clock we cannot hold, or throws", async () => {
  const shots = [{ len: 0.5, on: "h1", scale: "medium" }, { len: 0.5, on: "h1", scale: "macro" }];
  const actions = [tell(0.1, "'acted'")];
  const canvas = await film("canvas", { url: "/canvas", live: true, shots, actions });
  assert.deepEqual(canvas.result.tiers, ["still"]);
  assert.match(canvas.log, /filmed as stills \(it moves by itself.*1 action skipped/);
  assert.deepEqual(said(), []);
  // One picture a shot, however many frames.
  assert.equal(canvas.traces.length, 2);
  assert.match((await film("wild", { url: "/wild", live: true, shots })).log, /filmed as stills \(it moves on a clock that cannot be held/);
  assert.match((await film("throws", { url: "/throws", live: true, shots })).log, /filmed as stills \(it throws when its clock is stepped/);
  assert.match((await film("asked", { url: "/simple", live: true, still: true, shots })).log, /filmed as stills \(the plan asks for it/);
  // still: false films it live whatever it does.
  const forced = await film("forced", { url: "/canvas", live: true, still: false, shots, actions });
  assert.deepEqual([forced.result.tiers, said()], [["live"], ["acted"]]);
});

test("a held video is filmed live; a subject down the page is scrolled to at the cut", async () => {
  assert.deepEqual((await film("video", { url: "/video", live: true, shots: [{ len: 0.5, on: "#v", scale: "medium" }] })).result.tiers, ["live"]);
  const deep = await film("deep", { url: "/lazy", live: true, actions: [tell(0.6, "String(Math.round(document.querySelector('#deep-title').getBoundingClientRect().top))")], shots: [{ len: 0.4, on: "h1" }, { len: 0.4, on: "#deep-title" }] });
  const top = Number(said()[0]);
  assert.ok(top > 100 && top < 600, `#deep-title at ${top}`);
  assert.deepEqual(deep.result.tiers, ["live"]);
  // And the picture is of that place: a clip is in document px, so on a scrolled page the scroll is added.
  // (Without it this frame is the blank the viewport's rectangle holds 7000 px up the document.)
  const blue = await colour(deep.result.stills[1], 0.5, 0.5);
  assert.ok(blue[2] > blue[0] + 12, `the middle of the shot is ${blue}, not the blue-grey section`);
});

test("a beat whose selector is gone falls back to the rectangle the planner measured, and --select scrolled is filmed where it is", async () => {
  // select brings #deep to the middle before the film starts; the first beat's selector matches nothing, its `at` does.
  const { result, log, traces } = await film("at", { url: "/lazy", live: true, select: "#deep", shots: [{ len: 0.4, on: "#gone-since", at: { x: 60, y: 250, w: 600, h: 300 }, offset: [900, 900], frame: [10, 10], scale: "macro" }, { len: 0.4, on: "#deep-title", frame: [300, 60], scale: "macro" }] });
  assert.match(log, /nothing on the page at "#gone-since"/);
  const blue = await colour(result.stills[0], 0.5, 0.5);
  assert.ok(blue[2] > blue[0] + 12, `the fallback shot shows ${blue}, not the section`);
  // frame: the part to fill the frame with is 300 px wide, not the heading's own 1160: the camera comes closer.
  assert.ok(traces[1].mag > traces[0].mag * 1.5, `mags ${traces.map((t) => t.mag.toFixed(2))}`);
});

test("pictures of a live page (stage pixel ratio 2) come back at the size the shot needs", async () => {
  const { traces } = await film("sharp", { url: "/simple", live: true, shots: [{ len: 0.3, on: "#title", scale: "macro", cam: { mag: 4 } }] }, { quality: "final" });
  for (const t of traces) {
    assert.equal(t.stagePixelRatio, 2);
    // final: 1.1 picture px to a frame px, so mag x 1.1 to a UI px, whatever the stage's own ratio.
    const want = Math.min(8, t.mag * 1.1);
    t.pictures.forEach((p, i) => { const got = t.canvases[t.canvases.length - t.pictures.length + i][0] / p.rect.width; if (p.name === "det") assert.ok(Math.abs(got - want) < 0.05, `det is ${got.toFixed(2)} px to a UI px, wanted ${want.toFixed(2)}`); });
  }
  assert.ok(traces.length > 0);
});
