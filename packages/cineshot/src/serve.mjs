// The page to choose on, served from this machine, so choosing a take can shoot it.
//
//   import { serve } from "cineshot"
//   const { url, close } = await serve(outDir)
//
// It listens on 127.0.0.1 only and serves nothing outside outDir. A page on another site must not be able
// to read the films or start a shoot, so a request is refused unless its Host is this server's own
// (DNS rebinding) and, for anything that changes state, its Origin is too (a cross-site POST).
import { createReadStream, existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { STYLES } from "./direct.mjs";

const MIME = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8" };
const names = (port) => [`127.0.0.1:${port}`, `localhost:${port}`];

// Why a request is refused: { status, error }, or null when it may go on.
export function refuse({ method = "GET", headers = {} } = {}, port) {
  if (!["GET", "HEAD", "POST"].includes(method)) return { status: 405, error: "Only GET and POST." };
  if (!names(port).includes(String(headers.host ?? "").toLowerCase())) return { status: 403, error: "This server answers only to its own address." };
  const own = names(port).map((host) => `http://${host}`);
  const origin = headers.origin;
  if (origin != null && !own.includes(String(origin).toLowerCase())) return { status: 403, error: "Requests from other sites are refused." };
  // The browser's own word on where a request came from; "none" is an address typed or opened.
  const site = headers["sec-fetch-site"];
  if (site != null && site !== "same-origin" && site !== "none") return { status: 403, error: "Requests from other sites are refused." };
  if (method === "POST") {
    if (origin == null) return { status: 403, error: "A POST must say where it comes from." };
    if (!/^application\/json\b/i.test(headers["content-type"] ?? "")) return { status: 415, error: "Send JSON." };
  }
  return null;
}

// The file a URL path names, if it is a file inside root (links that lead out of it included). Else null.
export function inside(root, urlPath) {
  let path;
  try { path = decodeURIComponent(urlPath); } catch { return null; }
  if (path.includes("\0") || path.includes("\\")) return null;
  root = resolve(root);
  const file = resolve(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) return null;
  try {
    const real = realpathSync(file), realRoot = realpathSync(root);
    if (!real.startsWith(realRoot + sep) || !statSync(real).isFile()) return null;
    return real;
  } catch { return null; }
}

// A take as the page may ask for it: a known style, and perhaps a seed.
export const takeOk = (take) => typeof take === "string" && /^[a-z]+(:[1-9]\d{0,2})?$/.test(take) && Object.hasOwn(STYLES, take.split(":")[0]);

// opts: port (0: any free one), log, progress (of a shoot the page asked for, as takes() reports it),
//       render({ take, fine, progress, signal, log }) → what shoot() returns; by default the plan in outDir/job.json through pick()
// Returns { url, port, close(), state(), busy() }.
export async function serve(outDir, { port = 0, log = () => {}, progress, render } = {}) {
  outDir = resolve(outDir);
  if (!existsSync(join(outDir, "index.html"))) throw new Error(`No takes in ${outDir}: there is no index.html there.`);
  const { loadJob, pick } = await import("./takes.mjs");
  const { plan, planPath } = await loadJob(outDir);
  render ??= ({ take, fine, progress, signal, log }) => pick(plan, take, { planPath, outDir, fine, progress, signal, log, warn: log });

  let job = null; // { take, fine, state: "shooting" | "done" | "failed" | "stopped", fraction, scene, scenes, … }
  let running = null, abort = null;
  const streams = new Set();
  // Films already shot at full quality: <plan>-<take>[-fine].mp4, beside the page.
  const films = () => readdirSync(outDir).flatMap((file) => {
    const m = file.startsWith(`${plan.name}-`) && /^(.+?)(-fine)?\.mp4$/.exec(file.slice(plan.name.length + 1));
    return m ? [{ file, take: m[1].replace("-", ":"), fine: !!m[2] }] : [];
  });
  const state = () => ({ cineshot: true, dir: outDir, job, films: films() });
  const tell = () => { const data = `data: ${JSON.stringify(state())}\n\n`; for (const res of streams) res.write(data); };

  function start(take, fine) {
    abort = new AbortController();
    const mine = (job = { take, fine, state: "shooting", fraction: 0, started: Date.now() });
    const lines = [];
    log(`shooting ${take}${fine ? " (fine)" : ""}, asked for on the page…`);
    running = render({ take, fine, signal: abort.signal, log: (m) => lines.push(String(m)), progress: (p) => { progress?.(p); if (p.done) return; Object.assign(mine, { fraction: p.fraction ?? mine.fraction, scene: p.scene, scenes: p.scenes }); tell(); } })
      .then((made) => {
        const file = made.out.slice(outDir.length + 1).split(sep).join("/");
        Object.assign(mine, { state: "done", fraction: 1, file, path: made.out, size: statSync(made.out).size, seconds: made.seconds, width: made.width, height: made.height, fps: made.fps, took: made.took, finished: Date.now() });
        log(`✓ ${made.out}`);
      })
      .catch((error) => {
        const stopped = abort.signal.aborted;
        Object.assign(mine, { state: stopped ? "stopped" : "failed", error: stopped ? undefined : [...lines.slice(-4), error?.message ?? String(error)].join("\n").slice(-900) });
        log(stopped ? `stopped ${take}` : `✗ ${take}: ${error?.message ?? error}`);
      })
      .finally(() => { running = null; progress?.({ take, fraction: 1, done: true }); tell(); });
    tell();
  }

  const json = (res, status, body) => { const text = JSON.stringify(body); res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text), "cache-control": "no-store", "x-content-type-options": "nosniff" }).end(text); };
  const body = (req) => new Promise((done, fail) => {
    let text = "";
    req.on("data", (chunk) => { text += chunk; if (text.length > 4096) { fail(new Error("too long")); req.destroy(); } });
    req.on("end", () => { try { done(JSON.parse(text || "{}")); } catch (error) { fail(error); } });
    req.on("error", fail);
  });

  const server = http.createServer(async (req, res) => {
    try {
      const no = refuse(req, server.address().port);
      if (no) return json(res, no.status, { error: no.error });
      const path = new URL(req.url, "http://x").pathname;
      if (req.method === "POST") {
        const asked = await body(req).catch(() => null);
        if (!asked || typeof asked !== "object") return json(res, 400, { error: "That was not JSON." });
        if (path === "/api/pick") {
          if (!takeOk(asked.take)) return json(res, 400, { error: "No such take." });
          if (running) return json(res, 409, { error: "A take is being shot already. Stop it, or wait for it." });
          start(asked.take, asked.fine === true);
          return json(res, 202, state());
        }
        if (path === "/api/stop") { abort?.abort(); await running; return json(res, 200, state()); }
        return json(res, 404, { error: "Nothing here." });
      }
      if (path === "/api/state") return json(res, 200, state());
      if (path === "/api/events") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" });
        res.write(`retry: 2000\ndata: ${JSON.stringify(state())}\n\n`);
        streams.add(res);
        req.on("close", () => streams.delete(res));
        return;
      }
      const file = inside(outDir, path === "/" ? "/index.html" : path);
      if (!file) return json(res, 404, { error: "Nothing here." });
      const size = statSync(file).size;
      // Films are shot again under the same name, so nothing is kept by the browser; and nothing is lent to other sites.
      const head = { "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-store", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "same-origin" };
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
      let from = 0, to = size - 1, status = 200;
      if (range && (range[1] || range[2])) {
        if (range[1]) { from = Number(range[1]); if (range[2]) to = Math.min(to, Number(range[2])); }
        else from = Math.max(0, size - Number(range[2]));
        if (from > to || from >= size) return res.writeHead(416, { "content-range": `bytes */${size}` }).end();
        status = 206; head["content-range"] = `bytes ${from}-${to}/${size}`;
      }
      res.writeHead(status, { ...head, "content-length": size ? to - from + 1 : 0 });
      if (req.method === "HEAD" || !size) return res.end();
      createReadStream(file, { start: from, end: to }).on("error", () => res.destroy()).pipe(res);
    } catch (error) {
      if (!res.headersSent) json(res, 500, { error: error?.message ?? String(error) }); else res.destroy();
    }
  });
  // An SSE stream stays open for good; an idle one must not be timed out under the page.
  server.requestTimeout = 0;
  await new Promise((ready, fail) => { server.once("error", fail); server.listen(port, "127.0.0.1", ready); });
  const at = server.address().port;
  // Ends a shoot in flight (its browser and ffmpeg with it), then the server.
  const close = async () => {
    abort?.abort();
    await running;
    for (const res of streams) res.end();
    await new Promise((done) => { server.close(done); server.closeAllConnections(); });
  };
  return { url: `http://127.0.0.1:${at}/`, port: at, close, state, busy: () => !!running };
}
