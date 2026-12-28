// The auto-planner against pages of our own, served from this process: what it picks, what it will not press,
// and that an empty page still gets a plan. Needs a browser (Chrome, or Playwright's Chromium); films nothing.
//
//   node --test packages/cineshot/test/autoplan-plan.test.mjs
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import { launch } from "../src/shoot.mjs";
import { autoplan, cast, compose, takesFor } from "../src/url/autoplan.mjs";

const PAGES = {
  // A card with a switch that really switches, a button that reacts to the pointer, and a form whose
  // submit button must never be pressed.
  "/card": `<!doctype html><title>Lamp | Acme</title><meta property="og:site_name" content="Acme">
    <style>body{font:16px system-ui;margin:0;background:#fff;color:#111}
      .card{width:420px;margin:120px auto;padding:28px;border:1px solid #ddd;border-radius:16px;box-shadow:0 2px 12px #0001}
      h1{font-size:34px;margin:0 0 18px} .row{display:flex;align-items:center;gap:12px;margin:18px 0}
      .sw{width:44px;height:26px;border-radius:13px;border:0;background:#ccc;cursor:pointer} .sw[aria-checked=true]{background:#1a7f37}
      .go{padding:10px 18px;border-radius:10px;border:0;background:#2456e6;color:#fff;cursor:pointer} .go:hover{background:#0b2a8a}
      form{margin-top:22px;display:flex;gap:8px} input{flex:1;padding:8px}</style>
    <div class="card"><h1>Desk lamp</h1>
      <div class="row"><button type="button" class="sw" id="power" role="switch" aria-checked="false" onclick="this.setAttribute('aria-checked', this.getAttribute('aria-checked') !== 'true')"></button><label for="power">Power</label></div>
      <button type="button" class="go" data-testid="brighter">Brighter</button>
      <form action="/sent" method="post"><input name="note" placeholder="A note"><button id="send">Send</button></form>
    </div>`,
  "/sent": `<!doctype html><title>Sent</title><p>The form was submitted.</p>`,
  "/empty": `<!doctype html><title></title>`,
  // Dark when asked.
  "/dark": `<!doctype html><title>Both</title><style>body{background:#fff;color:#111;font:16px system-ui}@media (prefers-color-scheme:dark){body{background:#0b0b0c;color:#eee}}</style><h1>Two themes</h1><p>${"Words to read. ".repeat(20)}</p>`,
};

let server, origin, browser;
const hits = [];
before(async () => {
  server = http.createServer((req, res) => { hits.push(`${req.method} ${req.url}`); const body = PAGES[new URL(req.url, "http://x").pathname]; res.writeHead(body == null ? 404 : 200, { "content-type": "text/html" }).end(body ?? ""); });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => { await browser?.close(); server?.close(); });

const total = (plan) => plan.scene.beats.reduce((s, b) => s + b.len, 0);

test("a card: the switch opens the film and is pressed, the form is left alone", async () => {
  const warned = [];
  const plan = await autoplan({ url: `${origin}/card`, browser, warn: (m) => warned.push(m) });
  const { beats, actions } = plan.scene;
  if (process.env.DEBUG_PLAN) console.log(JSON.stringify(plan, null, 1));
  assert.equal(plan.line, "Acme");
  assert.equal(plan.live, true);
  assert.deepEqual(plan.themes, ["light"]);
  assert.ok(beats.length >= 3 && beats.length <= 5, `3 to 5 beats, got ${beats.length}`);
  assert.ok(total(plan) >= 10 && total(plan) <= 14.6, `10 to 14 s, got ${total(plan)}`);
  assert.equal(beats[beats.length - 1].scale, "wide");
  assert.equal(beats[beats.length - 1].on, "div.card");
  for (let i = 1; i < beats.length; i++) assert.notEqual(beats[i].scale, beats[i - 1].scale, "neighbours differ in scale");
  for (const b of beats) assert.ok(b.at && b.at.w > 0 && b.at.h > 0, "every beat carries its measured rectangle");
  assert.equal(beats[0].on, "#power");
  const click = actions.filter((a) => a.do === "click");
  // The switch is pressed; the only other press is the one that puts the caret in the field before typing.
  assert.equal(click[0].to, "#power");
  assert.ok(click.every((a) => a.to === "#power" || a.to === 'input[name="note"]'), JSON.stringify(click));
  assert.ok(click[0].at > 0.5 && click[0].at < beats[0].len, "the press lands inside the opening close-up");
  assert.ok(plan.auto.hovered.some((h) => h.on === '[data-testid="brighter"]' && h.reacts), "the button that changes under the pointer was seen to");
  assert.ok(!actions.some((a) => a.to === "#send"), "a submit button is never a target");
  assert.ok(!hits.some((h) => h.includes("/sent")), "the form was not submitted while planning");
  assert.deepEqual(warned, []);
});

test("an empty page: three plain beats, nothing thrown", async () => {
  const plan = await autoplan({ url: `${origin}/empty`, browser });
  assert.equal(plan.scene.beats.length, 3);
  assert.deepEqual(plan.scene.beats.map((b) => b.scale), ["medium", "macro", "wide"]);
  assert.deepEqual(plan.scene.beats[0].on, { x: 0, y: 0, w: 1280, h: 800 });
  assert.deepEqual(plan.scene.actions, []);
});

test("a page with a dark theme says so", async () => {
  const plan = await autoplan({ url: `${origin}/dark`, browser });
  assert.deepEqual(plan.themes, ["light", "dark"]);
  assert.equal(plan.scene.beats[0].on, "h1");
  assert.deepEqual(takesFor(["light"]).filter((t) => /void|noir|blueprint/.test(t)), []);
});

test("--select: every target is inside the part asked for", async () => {
  const plan = await autoplan({ url: `${origin}/card`, select: "form", browser });
  assert.equal(plan.select, "form");
  assert.equal(plan.scene.beats[plan.scene.beats.length - 1].on, "form");
  for (const b of plan.scene.beats) assert.ok(typeof b.on !== "string" || /note|send|form/.test(b.on), `inside the form: ${b.on}`);
  assert.ok(!plan.scene.actions.some((a) => a.do === "click" && a.to === "#send"));
});

test("cast and compose are pure: a headline and one detail make four beats", () => {
  const box = (x, y, w, h) => ({ x, y, w, h });
  const seen = {
    ui: { w: 1280, h: 800 }, subject: null, lede: null, groups: [], media: [{ i: 2, kind: "media", sel: "img.hero", box: box(700, 200, 400, 300), see: box(700, 200, 400, 300), text: "", score: 4 }],
    headline: { i: 0, kind: "heading", sel: "h1", box: box(80, 200, 1000, 60), see: box(80, 200, 400, 60), text: "Hello" },
    controls: [{ i: 1, kind: "link", sel: "a.more", box: box(80, 300, 90, 20), see: box(80, 300, 90, 20), text: "More", score: 1.2 }],
  };
  const who = cast(seen);
  assert.equal(who.opener.sel, "h1");
  assert.equal(who.second.sel, "img.hero");
  const { beats, actions } = compose(who);
  assert.deepEqual(beats.map((b) => b.scale), ["xmacro", "medium", "macro", "wide"]);
  // The heading's words are the left 400 px of a 1000 px line: the camera is told where and how close.
  assert.deepEqual(beats[0].offset, [-300, 0]);
  assert.deepEqual(beats[0].frame, [400, 60]);
  assert.deepEqual(actions, []);
});
