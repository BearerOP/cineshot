// The local server: whom it answers, what it will hand over, and the shoot a page can ask for.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { inside, refuse, serve, takeOk } from "../src/serve.mjs";

const PORT = 4321;
const own = { host: `127.0.0.1:${PORT}` };
const ok = (req) => assert.equal(refuse(req, PORT), null);
const no = (req, status) => assert.equal(refuse(req, PORT)?.status, status);

test("only its own Host is answered (DNS rebinding)", () => {
  ok({ method: "GET", headers: own });
  ok({ method: "GET", headers: { host: `localhost:${PORT}` } });
  ok({ method: "HEAD", headers: { host: `LOCALHOST:${PORT}` } });
  no({ method: "GET", headers: { host: `evil.example:${PORT}` } }, 403);
  no({ method: "GET", headers: { host: "127.0.0.1" } }, 403);
  no({ method: "GET", headers: { host: `127.0.0.1:${PORT + 1}` } }, 403);
  no({ method: "GET", headers: { host: `127.0.0.1:${PORT}.evil.example` } }, 403);
  no({ method: "GET", headers: {} }, 403);
});

test("other sites are refused, reading or writing", () => {
  ok({ method: "GET", headers: { ...own, origin: `http://127.0.0.1:${PORT}`, "sec-fetch-site": "same-origin" } });
  ok({ method: "GET", headers: { ...own, "sec-fetch-site": "none" } });
  no({ method: "GET", headers: { ...own, origin: "https://evil.example" } }, 403);
  no({ method: "GET", headers: { ...own, origin: "null" } }, 403);
  no({ method: "GET", headers: { ...own, "sec-fetch-site": "cross-site" } }, 403);
  no({ method: "GET", headers: { ...own, "sec-fetch-site": "same-site" } }, 403);
  no({ method: "GET", headers: { ...own, origin: `https://127.0.0.1:${PORT}` } }, 403);
});

test("a POST must come from the page itself, as JSON", () => {
  const json = { "content-type": "application/json" };
  ok({ method: "POST", headers: { ...own, ...json, origin: `http://127.0.0.1:${PORT}` } });
  ok({ method: "POST", headers: { host: `localhost:${PORT}`, "content-type": "application/json; charset=utf-8", origin: `http://localhost:${PORT}` } });
  no({ method: "POST", headers: { ...own, ...json } }, 403);
  no({ method: "POST", headers: { ...own, ...json, origin: "https://evil.example" } }, 403);
  no({ method: "POST", headers: { ...own, ...json, origin: `http://127.0.0.1:${PORT + 1}` } }, 403);
  // A form posted from another page needs no preflight; it is not JSON, and it is refused.
  no({ method: "POST", headers: { ...own, origin: `http://127.0.0.1:${PORT}`, "content-type": "text/plain" } }, 415);
  no({ method: "POST", headers: { ...own, origin: `http://127.0.0.1:${PORT}`, "content-type": "application/x-www-form-urlencoded" } }, 415);
  no({ method: "PUT", headers: { ...own, ...json, origin: `http://127.0.0.1:${PORT}` } }, 405);
  no({ method: "DELETE", headers: own }, 405);
});

test("a take is a known style and perhaps a seed", () => {
  for (const take of ["studio", "void:2", "blueprint:12"]) assert.equal(takeOk(take), true, take);
  for (const take of ["", "nope", "studio:0", "studio:x", "../x", "studio:2:3", "constructor", "__proto__", 4, null, ["studio"]]) assert.equal(takeOk(take), false, String(take));
});

let dir, root, server;
const ask = (path, { method = "GET", headers = {}, body } = {}) => new Promise((done, fail) => {
  const req = http.request({ host: "127.0.0.1", port: server.port, path, method, headers: { host: `127.0.0.1:${server.port}`, ...headers } }, (res) => {
    let text = "";
    res.on("data", (chunk) => (text += chunk));
    res.on("end", () => done({ status: res.statusCode, headers: res.headers, text, json: () => JSON.parse(text) }));
  });
  req.on("error", fail);
  req.end(body);
});
const post = (path, body, more = {}) => ask(path, { method: "POST", headers: { origin: `http://127.0.0.1:${server.port}`, "content-type": "application/json", ...more }, body: JSON.stringify(body) });
const until = async (test) => { for (let i = 0; i < 200; i++) { if (await test()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error("never happened"); };

// A render that stands in for the camera: it waits to be let go, or to be stopped.
let release, renders = [];
const render = ({ take, fine, progress, signal }) => new Promise((done, fail) => {
  renders.push({ take, fine });
  progress({ take, fraction: 0.5, scene: 1, scenes: 2 });
  signal.addEventListener("abort", () => fail(new Error("stopped")));
  release = (error) => (error ? fail(error) : done({ out: join(root, "demo-studio.mp4"), seconds: 2, width: 1920, height: 1080, fps: 60, took: 1 }));
});

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "cineshot-serve-"));
  root = join(dir, "out");
  mkdirSync(join(root, "takes"), { recursive: true });
  writeFileSync(join(root, "index.html"), "<!doctype html><title>takes</title>");
  writeFileSync(join(root, "job.json"), JSON.stringify({ plan: { name: "demo" } }));
  writeFileSync(join(root, "takes", "studio.mp4"), "0123456789");
  writeFileSync(join(root, "demo-studio.mp4"), "film");
  writeFileSync(join(root, "demo-void-2-fine.mp4"), "film");
  writeFileSync(join(dir, "secret.txt"), "secret");
  symlinkSync(join(dir, "secret.txt"), join(root, "link.txt"));
  server = await serve(root, { render });
});
after(async () => { await server.close(); rmSync(dir, { recursive: true, force: true }); });

test("inside() names only files in the folder", () => {
  assert.ok(inside(root, "/index.html")?.endsWith("index.html"));
  assert.ok(inside(root, "/takes/studio.mp4"));
  assert.ok(inside(root, "/takes/../index.html"));
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/takes/../../secret.txt", "/..\\secret.txt", "/%00", "/%E0%A4%A", "/link.txt", "/takes", "/", "/nothing.mp4", "//etc/passwd", "/etc/passwd"]) assert.equal(inside(root, path), null, path);
});

test("it listens on loopback only", () => {
  assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
});

test("the page and its files are served; nothing else is", async () => {
  const page = await ask("/");
  assert.equal(page.status, 200);
  assert.match(page.headers["content-type"], /text\/html/);
  assert.equal(page.headers["x-content-type-options"], "nosniff");
  assert.equal((await ask("/takes/studio.mp4")).text, "0123456789");
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/link.txt", "/takes/", "/nothing"]) assert.equal((await ask(path)).status, 404, path);
});

test("a part of a film can be asked for", async () => {
  const part = await ask("/takes/studio.mp4", { headers: { range: "bytes=2-5" } });
  assert.equal(part.status, 206);
  assert.equal(part.text, "2345");
  assert.equal(part.headers["content-range"], "bytes 2-5/10");
  assert.equal((await ask("/takes/studio.mp4", { headers: { range: "bytes=-3" } })).text, "789");
  assert.equal((await ask("/takes/studio.mp4", { headers: { range: "bytes=50-" } })).status, 416);
});

test("a wrong Host or a foreign Origin gets nothing, over the wire too", async () => {
  assert.equal((await ask("/", { headers: { host: "evil.example" } })).status, 403);
  assert.equal((await ask("/api/state", { headers: { origin: "https://evil.example" } })).status, 403);
  assert.equal((await post("/api/pick", { take: "studio" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await post("/api/pick", { take: "studio" }, { "content-type": "text/plain" })).status, 415);
  assert.equal(renders.length, 0);
});

test("the state lists the films already shot", async () => {
  const state = (await ask("/api/state")).json();
  assert.equal(state.cineshot, true);
  assert.equal(state.job, null);
  assert.deepEqual(state.films.sort((a, b) => a.file.localeCompare(b.file)), [{ file: "demo-studio.mp4", take: "studio", fine: false }, { file: "demo-void-2-fine.mp4", take: "void:2", fine: true }]);
});

test("choosing a take shoots it, one at a time, and reports how it went", async () => {
  assert.equal((await post("/api/pick", { take: "nope" })).status, 400);
  assert.equal((await post("/api/pick", "studio")).status, 400);
  const started = await post("/api/pick", { take: "studio", fine: true });
  assert.equal(started.status, 202);
  assert.deepEqual(renders, [{ take: "studio", fine: true }]);
  const job = (await ask("/api/state")).json().job;
  assert.equal(job.state, "shooting");
  assert.equal(job.fraction, 0.5);
  assert.equal((await post("/api/pick", { take: "void" })).status, 409);
  release();
  await until(async () => (await ask("/api/state")).json().job.state === "done");
  const done = (await ask("/api/state")).json().job;
  assert.equal(done.file, "demo-studio.mp4");
  assert.equal(done.path, join(root, "demo-studio.mp4"));
  assert.equal(done.size, 4);
});

test("a shoot that fails says why; one that is stopped is not a failure", async () => {
  await post("/api/pick", { take: "void" });
  release(new Error("the page would not load"));
  await until(async () => (await ask("/api/state")).json().job.state === "failed");
  assert.match((await ask("/api/state")).json().job.error, /the page would not load/);
  await post("/api/pick", { take: "gallery" });
  const stopped = await post("/api/stop", {});
  assert.equal(stopped.json().job.state, "stopped");
  assert.equal(stopped.json().job.error, undefined);
});

test("progress is sent as events", async () => {
  const first = await new Promise((done, fail) => {
    const req = http.get({ host: "127.0.0.1", port: server.port, path: "/api/events", headers: { host: `127.0.0.1:${server.port}` } }, (res) => {
      assert.match(res.headers["content-type"], /text\/event-stream/);
      res.once("data", (chunk) => { done(String(chunk)); req.destroy(); });
    });
    req.on("error", (error) => { if (error.code !== "ECONNRESET") fail(error); });
  });
  assert.match(first, /data: \{"cineshot":true/);
});
