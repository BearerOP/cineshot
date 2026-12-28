// loadPage on pages we serve ourselves: with the clock real (the planner) and with it faked (the shoot).
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch } from "../src/shoot.mjs";
import { CONTEXT, loadPage } from "../src/url/load.mjs";
import { serve } from "./url-fixtures.mjs";

let browser, site;
before(async () => { browser = await launch(); site = await serve(); });
after(async () => { await browser?.close(); await site?.close(); });

async function open(path, opts = {}, { clock = false } = {}) {
  const context = await browser.newContext({ ...CONTEXT, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  if (clock) await page.clock.install();
  const warnings = [];
  const result = await loadPage(page, { url: site.origin + path, warn: (m) => warnings.push(m), ...opts }).catch(async (error) => { await context.close(); throw error; });
  return { page, context, result, warnings };
}

for (const clock of [false, true]) {
  const with_ = clock ? "the fake clock" : "the real clock";

  test(`consent: the accept button in the banner is pressed, and nothing else (${with_})`, async () => {
    const { page, context, result } = await open("/consent", { hide: ["#mine", "]]bad", ".nothing"] }, { clock });
    const state = await page.evaluate(() => ({ said: window.__said, decoy: !!window.__decoy, promo: !!window.__promo, banner: !!document.querySelector(".cookie-banner"), mine: getComputedStyle(document.querySelector("#mine")).display, chat: getComputedStyle(document.querySelector("#intercom-container")).display }));
    assert.deepEqual(state, { said: "accept", decoy: false, promo: false, banner: false, mine: "none", chat: "none" });
    assert.deepEqual(result.consent, ["accept all"]);
    await context.close();
  });

  test(`a tall page is scrolled so its lazy picture loads, and is back at the top (${with_})`, async () => {
    const { page, context } = await open("/lazy", {}, { clock });
    assert.deepEqual(await page.evaluate(() => ({ loaded: document.querySelector("#late").complete && document.querySelector("#late").naturalWidth > 0, y: scrollY })), { loaded: true, y: 0 });
    await context.close();
  });

  test(`a video is paused on one frame and stays there (${with_})`, async () => {
    const { page, context, result } = await open("/video", {}, { clock });
    const a = await page.evaluate(() => { const v = document.querySelector("#v"); v.play(); return { paused: v.paused, t: v.currentTime, ready: v.readyState }; });
    await new Promise((done) => setTimeout(done, 400));
    const b = await page.evaluate(() => document.querySelector("#v").currentTime);
    assert.equal(a.paused, true);
    assert.ok(a.t > 0.2 && a.t <= 1, `stopped at ${a.t}`);
    assert.equal(b, a.t);
    assert.equal(result.videos, 1);
    await context.close();
  });
}

test("a banner known only by its words is closed; one that will not close is hidden", async () => {
  const { page, context, result, warnings } = await open("/consent-plain");
  assert.deepEqual(await page.evaluate(() => ({ said: window.__said, plain: !!document.querySelector("#plain"), stuck: getComputedStyle(document.querySelector("#onetrust-banner-sdk")).display, at: location.pathname })), { said: "ok", plain: false, stuck: "none", at: "/consent-plain" });
  assert.equal(result.hidden, 1);
  assert.match(warnings.join("\n"), /would not close/);
  await context.close();
});

test("select: scrolled to the middle; a selector that matches nothing is an error", async () => {
  const { page, context } = await open("/lazy", { select: "#deep-title" });
  const r = await page.evaluate(() => { const b = document.querySelector("#deep-title").getBoundingClientRect(); return (b.top + b.bottom) / 2; });
  assert.ok(Math.abs(r - 400) < 60, `centre at ${r}`);
  await context.close();
  await assert.rejects(open("/simple", { select: "#nope" }), /nothing on the page matches #nope/);
  await assert.rejects(open("/simple", { select: "]]" }), /is not a selector/);
});

test("errors name their cause", async () => {
  await assert.rejects(open("/gone"), /answered HTTP 404/);
  await assert.rejects(open("/broken"), /answered HTTP 500/);
  await assert.rejects(open("/challenge"), /Cloudflare challenge \(HTTP 403\)/);
  await assert.rejects(open("/checkpoint"), /a bot check/);
  const shut = site.origin.replace(/:\d+$/, ":1024");
  await assert.rejects(loadPage(await (await browser.newContext()).newPage(), { url: shut + "/" }), /nothing is listening at 127\.0\.0\.1:1024/);
});
