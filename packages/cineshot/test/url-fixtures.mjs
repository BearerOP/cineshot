// Pages for the url-*.test.mjs tests, served from this machine: nothing here touches the network.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FFMPEG } from "../src/shoot.mjs";

const page = (body, head = "") => `<!doctype html><html><head><meta charset="utf-8"><title>Fixture</title><style>body{margin:0;font:16px system-ui;background:#fff;color:#111}main{padding:60px}h1{font-size:56px;margin:0 0 20px}button,a.btn{font:inherit;padding:10px 18px;border-radius:8px;border:1px solid #bbb;background:#f4f4f4}</style>${head}</head><body>${body}</body></html>`;
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#e4572e"/></svg>`;

const PAGES = {
  "/simple": page(`<main><h1 id="title">A simple page</h1><p>Some words to film.</p>
    <button id="press" onclick="this.textContent='Pressed';window.__pressed=true">Press</button>
    <a id="away" href="/other">Leave</a> <a id="blank" href="/other" target="_blank">New tab</a> <a id="hash" href="#title">Here</a>
    <form id="form" action="/other"><input name="q" value="x"><button id="send">Send</button></form>
    <button id="open" onclick="window.open('/other')">Open</button>
    <button id="go" onclick="location.href='/other'">Go</button>
    <span class="twin" style="display:none">hidden twin</span><span class="twin" id="seen">seen twin</span></main>`),
  "/other": page(`<main><h1 id="elsewhere">Somewhere else</h1></main>`),
  "/consent": page(`<main><h1>News</h1><p>An article that mentions cookies in passing.</p><button id="decoy" onclick="window.__decoy=true">Accept</button></main>
    <div class="cookie-banner" style="position:fixed;left:0;right:0;bottom:0;padding:20px;background:#222;color:#fff">We use cookies to improve your experience.
      <button onclick="window.__said='reject';this.parentElement.remove()">Reject all</button>
      <button onclick="window.__said='accept';this.parentElement.remove()">Accept all</button></div>
    <div style="position:fixed;left:20px;top:20px;padding:10px;background:#eee" id="promo">Sale ends soon <button onclick="window.__promo=true">OK</button></div>
    <div id="intercom-container" style="position:fixed;right:20px;bottom:90px;width:60px;height:60px;background:#06f"></div>
    <div id="mine" style="height:40px;background:#fc0">hide me</div>`),
  // A banner with no class to know it by, and one whose button does nothing.
  "/consent-plain": page(`<main><h1>Shop</h1></main>
    <div style="position:fixed;right:20px;bottom:20px;width:320px;padding:16px;background:#fff;border:1px solid #ccc" id="plain">This site uses cookies. <a href="/other">Learn more</a> <button onclick="window.__said='ok';this.parentElement.remove()">Got it</button></div>
    <div id="onetrust-banner-sdk" style="position:fixed;left:0;right:0;top:0;padding:16px;background:#ddd">We value your privacy and use cookies. <button id="stuck">Accept</button></div>`),
  "/video": page(`<main><h1>Film</h1><video id="v" src="/clip.mp4" autoplay muted loop playsinline width="640" height="360"></video></main>`),
  "/canvas": page(`<main><h1>Canvas</h1><canvas id="c" width="800" height="400" style="width:800px;height:400px;background:#000"></canvas></main>
    <script>const c=document.getElementById("c").getContext("2d");let n=0;(function draw(){n++;c.clearRect(0,0,800,400);c.fillStyle="#3cf";c.fillRect((n*23)%700,60,220,260);requestAnimationFrame(draw)})()</script>`),
  // Moves on a clock nobody can hold: a CSS animation inside a frame.
  "/wild": page(`<main><h1>Wild</h1><iframe id="f" src="/spinner" width="800" height="400" style="border:0"></iframe></main>`),
  "/spinner": page(`<div style="width:300px;height:300px;background:#e4572e;animation:go .6s linear infinite alternate"></div><style>@keyframes go{to{transform:translateX(480px)}}</style>`),
  "/throws": page(`<main><h1>Throws</h1></main><script>(function loop(){requestAnimationFrame(loop);if(window.__frozen)throw new Error("stepped and broke")})()</script>`),
  "/lazy": page(`<main><h1>Tall</h1><div style="height:6000px"></div><img id="late" loading="lazy" src="/pic.svg" width="400" height="200"><div style="height:400px"></div><section id="deep" style="height:300px;background:#cde"><h2 id="deep-title" style="margin:0;padding:40px;font-size:48px">Deep down</h2></section><div style="height:900px"></div></main>`),
  "/challenge": { status: 403, headers: { "cf-mitigated": "challenge" }, body: page(`<div id="challenge-form">Verifying you are human. This may take a few seconds.</div>`, "<title>Just a moment...</title>") },
  "/checkpoint": page(`<p>We are verifying you are human before you continue.</p>`),
  "/gone": { status: 404, body: page(`<main><h1>Not found</h1></main>`) },
  "/broken": { status: 500, body: page(`<main><h1>Oops</h1></main>`) },
};

export async function serve() {
  // A second of moving picture, made here so no binary lives in the repo.
  const dir = mkdtempSync(join(tmpdir(), "cineshot-test-"));
  spawnSync(FFMPEG, ["-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=30:duration=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(dir, "clip.mp4")]);
  const clip = readFileSync(join(dir, "clip.mp4"));
  rmSync(dir, { recursive: true, force: true });
  const hits = [];
  const server = http.createServer((req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    hits.push(req.url);
    if (path === "/clip.mp4") {
      // Chrome will not seek a video it cannot ask for in ranges.
      const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
      const from = range ? Number(range[1]) : 0, to = range?.[2] ? Number(range[2]) : clip.length - 1;
      return res.writeHead(range ? 206 : 200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": to - from + 1, ...(range ? { "content-range": `bytes ${from}-${to}/${clip.length}` } : {}) }).end(clip.subarray(from, to + 1));
    }
    if (path === "/pic.svg") return res.writeHead(200, { "content-type": "image/svg+xml" }).end(SVG);
    const found = PAGES[path];
    if (!found) return res.writeHead(404, { "content-type": "text/plain" }).end("no");
    const { status = 200, headers = {}, body } = typeof found === "string" ? { body: found } : found;
    res.writeHead(status, { "content-type": "text/html", ...headers }).end(body);
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { origin: `http://127.0.0.1:${server.address().port}`, hits, close: () => new Promise((done) => server.close(done)) };
}
