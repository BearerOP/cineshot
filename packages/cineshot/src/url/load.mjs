// Loading a page we did not write. Used by the shoot (before the clock is frozen) and by the auto-planner.
//
//   await loadPage(page, { url, hide: [".cookie"], select: "#hero" })
//
// Never waits for the network to go idle: pages with analytics or sockets never do.
// Every wait here is kept by Node, not by the page: the shoot has already put the page's timers on a
// clock of its own, and a wait made inside the page would be at that clock's mercy.
//
// Returns { tier: "live", status, consent, hidden, bubbles, videos, still, took } (still: whether the page had stopped
// moving when it was last looked at; null if it was not looked at). Throws, naming the cause, when the
// address does not answer, answers 4xx/5xx, or answers with a bot check.

// Context options for a live page.
export const CONTEXT = { serviceWorkers: "block", bypassCSP: true, locale: "en-US" };

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const within = (promise, ms, otherwise) => Promise.race([Promise.resolve(promise).catch(() => otherwise), sleep(ms).then(() => otherwise)]);

// Widgets that sit over the page and are no part of it. Kept as a rule, not a sweep: most arrive seconds after load.
const CHAT = [
  "#intercom-container", ".intercom-lightweight-app", ".intercom-launcher", "#intercom-frame", "#hubspot-messages-iframe-container", "#crisp-chatbox", ".crisp-client",
  "#drift-widget-container", "#drift-frame-controller", "#drift-frame-chat", "#tidio-chat", "#tidio-chat-iframe", "[id^='tawk-']", ".tawk-min-container", "iframe[title*='chat widget' i]",
  "#fc_frame", "#freshworks-container", "#chat-widget-container", "#launcher[title]", "iframe#launcher", "iframe#webWidget", "#front-chat-container", "#olark-wrapper", ".olark-launch-button",
  "#beacon-container", ".BeaconFabButtonFrame", "#gorgias-chat-container", "#chatlio-widget", "#zsiq_float", ".zsiq_floatmain", "#ada-button-frame", "#kustomer-ui-sdk-iframe",
  "#chatbase-bubble-button", "#chatbase-message-bubbles", "#voiceflow-chat", ".woot-widget-bubble", ".woot--bubble-holder", "#podium-bubble", "#usersnap-button", "[id^='pylon-chat']", "#plain-chat",
];

// A request still open after this long is a stream or a long poll, not the page loading.
const STREAM = 5000;
function watch(page) {
  const open = new Map();
  // (A beacon is no part of the page loading; the last thing asked for that was, says when it last grew.)
  let asked = Date.now();
  const on = (r) => { open.set(r, Date.now()); if (!/^(ping|cspviolationreport|websocket|eventsource)$/.test(r.resourceType()) && !/^(data|blob):/.test(r.url())) asked = Date.now(); };
  const off = (r) => open.delete(r);
  page.on("request", on); page.on("requestfinished", off); page.on("requestfailed", off);
  const busy = () => { const now = Date.now(); let n = 0; for (const since of open.values()) if (now - since < STREAM) n++; return n; };
  return {
    // Quiet: no more than `most` requests in flight for `calm` ms.
    async quiet({ most = 2, calm = 500, cap = 8000 } = {}) {
      const end = Date.now() + cap;
      for (let since = null; Date.now() < end; await sleep(50)) {
        if (busy() > most) since = null;
        else if ((since ??= Date.now()) && Date.now() - since >= calm) return true;
      }
      return false;
    },
    // Settled: quiet, and nothing new asked for in `calm` ms. A page that loads in bursts (a loader fetching models,
    // a client-side app fetching its data, then its pictures) is quiet between them; it has settled only after the last.
    async settled({ most = 2, calm = 1500, cap = 6000 } = {}) {
      const end = Date.now() + cap;
      for (; Date.now() < end; await sleep(100)) if (busy() <= most && Date.now() - asked >= calm) return true;
      return false;
    },
    stop() { page.off("request", on); page.off("requestfinished", off); page.off("requestfailed", off); },
  };
}

const NET = [
  [/ERR_NAME_NOT_RESOLVED/, (u) => `no such site: ${u.hostname} does not resolve`],
  [/ERR_CONNECTION_REFUSED/, (u) => `nothing is listening at ${u.host}`],
  [/ERR_UNSAFE_PORT/, (u) => `the browser will not open port ${u.port}: it is on its list of ports kept for other services`],
  [/ERR_INVALID_URL|Cannot navigate to invalid URL/, (u) => `not an address: ${u.href}`],
  [/ERR_FILE_NOT_FOUND/, (u) => `no such file: ${decodeURIComponent(u.pathname)}`],
  [/ERR_ACCESS_DENIED/, (u) => `the browser may not read ${u.protocol === "file:" ? decodeURIComponent(u.pathname) : u.href}`],
  [/ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|ERR_ADDRESS_UNREACHABLE/, () => "no network"],
  [/ERR_CERT|ERR_SSL/, (u) => `${u.hostname} has a broken certificate`],
  [/ERR_TOO_MANY_REDIRECTS/, () => "the page redirects in a circle"],
  [/ERR_ABORTED|Download is starting/, () => "the address is a download, not a page"],
  [/ERR_HTTP2_PROTOCOL_ERROR|ERR_CONNECTION_(RESET|CLOSED)|ERR_EMPTY_RESPONSE/, (u) => `${u.hostname} dropped the connection (often how a site turns away an automated browser)`],
  [/Timeout \d+ms exceeded/, (u, ms) => `${u.hostname} did not answer in ${Math.round(ms / 1000)}s`],
];

// The name of the bot check standing where the page should be, or null. Runs in the page.
function challenge(headers) {
  const title = document.title ?? "";
  const text = (document.body?.innerText ?? "").replace(/\s+/g, " ").trim();
  const has = (sel) => !!document.querySelector(sel);
  if (headers["cf-mitigated"] === "challenge" || has("#challenge-form, #challenge-running, #cf-challenge-running, #challenge-error-text, script[src*='/cdn-cgi/challenge-platform/h/']") && text.length < 1500) return "a Cloudflare challenge";
  if (/^(just a moment|attention required)/i.test(title) && /cloudflare/i.test(document.documentElement.innerHTML.slice(0, 20000))) return "a Cloudflare challenge";
  if (headers["x-vercel-mitigated"] === "challenge" || /vercel security checkpoint/i.test(title)) return "a Vercel security checkpoint";
  if (has("#px-captcha, [id^='px-captcha']")) return "a PerimeterX press-and-hold check";
  if (has("iframe[src*='captcha-delivery.com']") || headers["x-datadome"] === "protected" && text.length < 400) return "a DataDome check";
  if (has("#sec-cpt-if, #sec-if-cpt-container, #sec-container")) return "an Akamai check";
  if (has("iframe[src*='_Incapsula_Resource']") || /pardon our interruption/i.test(title)) return "an Imperva check";
  if (has("#captcha-container") && /awswaf/i.test(document.documentElement.innerHTML.slice(0, 20000))) return "an AWS WAF captcha";
  if (/^access denied$/i.test(title.trim()) && /you don'?t have permission to access/i.test(text)) return "an access-denied page from the site's edge (Akamai)";
  if (/\/sorry\//.test(location.pathname) && /unusual traffic/i.test(text)) return "Google's unusual-traffic check";
  // Words alone count only on a page that says little else: an article about captchas is not one.
  if (text.length < 1200 && /verify (that )?you('| a)?re (a )?human|verifying you are human|are you a robot|i('| a)?m not a robot|unusual traffic|automated (access|queries|requests)|enable javascript and cookies to continue|press (and|&) hold|checking (if the site connection is secure|your browser)|complete the security check|human verification/i.test(`${title} ${text}`)) return "a bot check";
  return null;
}

// Finds consent UI and presses its accept button. Nothing outside something that looks like consent UI is ever
// pressed. `whole` (a consent provider's own frame): the document itself is the consent UI. Runs in the page.
function consent({ whole, hideLeft }) {
  const NAME = /cookie|consent|gdpr|ccpa|onetrust|didomi|usercentrics|cookiebot|cybot|osano|truste|termly|iubenda|klaro|complianz|cmplz|borlabs|privacy[-_ ]?(banner|notice|popup|modal|bar|prompt|settings)|(^|[-_ ])cmp([-_ ]|$)|(^|[-_ ])cc[-_](window|banner|dialog|main)|(^|[-_ ])cky[-_]/i;
  const TALK = /\bcookies?\b|\bconsent\b|\bgdpr\b|tracking technologies|personal data|privacy (policy|preferences|choices)/i;
  // Best first: a plain yes, then an acknowledgement, then a way past.
  const YES = [
    /^(accept|allow|agree|consent|yes)( to)?( all| the| our| these| optional| additional| and (close|continue|proceed)| & (close|continue|proceed))*( cookies?| tracking)?$|^(i|yes,? i) (accept|agree|consent)( to (all )?cookies)?$|^(accept|agree) (and|&) (close|continue|proceed)$|^alle (cookies )?akzeptieren$|^(tout )?accepter( et (fermer|continuer))?$|^aceptar( todo| todas)?$|^accetta( tutti)?$/,
    /^(ok|okay|k|got it|i understand|understood|that'?s (ok|fine)|fine by me|sounds good|no problem|i'?m ok with (that|this))$/,
    /^(continue|close|dismiss|hide( this)?( message| notice| banner)?)$/,
  ];
  const all = (root, sel, out = []) => {
    for (const n of root.querySelectorAll(sel)) out.push(n);
    for (const n of root.querySelectorAll("*")) if (n.shadowRoot) all(n.shadowRoot, sel, out);
    return out;
  };
  const shown = (n) => { const r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(n); return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.05; };
  const label = (n) => `${n.id ?? ""} ${typeof n.className === "string" ? n.className : n.getAttribute?.("class") ?? ""} ${n.getAttribute?.("aria-label") ?? ""} ${n.getAttribute?.("data-testid") ?? ""}`;
  // Over the page, not in its flow: itself or something it sits in is fixed or sticky, or it is a dialog.
  const over = (n) => {
    if (n.matches("dialog[open], [role=dialog], [role=alertdialog], [aria-modal=true]")) return true;
    for (let p = n, i = 0; p && p.nodeType === 1 && i < 6; p = p.parentElement ?? p.getRootNode()?.host, i++) if (/fixed|sticky/.test(getComputedStyle(p).position)) return true;
    return false;
  };
  const say = (n) => (n.innerText ?? n.textContent ?? "").replace(/\s+/g, " ").trim();
  let found = [];
  if (whole) found = [document.documentElement];
  else {
    const every = all(document, "div, section, aside, footer, header, form, dialog, article, [role=dialog], [role=alertdialog], [role=region], [role=banner]").slice(0, 8000);
    for (const n of every) {
      const named = NAME.test(label(n));
      // Named for consent, or unnamed but over the page, short, and talking about cookies with a button to press.
      if (!named && !/fixed|sticky/.test(getComputedStyle(n).position) && !n.matches("dialog[open], [role=dialog], [role=alertdialog]")) continue;
      if (!shown(n) || !over(n)) continue;
      const text = say(n);
      if (text.length > 4000 || !(named ? text.length < 12 || TALK.test(text) || NAME.test(text) : text.length >= 20 && text.length < 1500 && /\bcookies?\b/i.test(text))) continue;
      // A whole-page wrapper that merely has "cookie" in a class is not a banner.
      const r = n.getBoundingClientRect();
      if (!named && r.width * r.height > innerWidth * innerHeight * 0.9 && text.length > 1200) continue;
      found.push(n);
    }
    // The outermost of each nest stands for it.
    found = found.filter((n) => !found.some((m) => m !== n && m.contains(n)));
  }
  const report = { seen: found.length, pressed: [], hidden: 0 };
  for (const box of found) {
    const buttons = all(box, "button, [role=button], a, input[type=button], input[type=submit]").filter(shown);
    const word = (b) => (b.value || say(b) || b.getAttribute("aria-label") || "").toLowerCase().replace(/[^\p{L}\p{N}'& ]+/gu, " ").replace(/\s+/g, " ").trim();
    let best = null;
    for (const rank of YES) { best = buttons.find((b) => { const w = word(b); return w.length <= 40 && rank.test(w); }); if (best) break; }
    // A known provider's accept button, whatever it says.
    best ??= buttons.find((b) => /onetrust-accept|accept-recommended|CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll|didomi-notice-agree|cky-btn-accept|cc-allow|cc-dismiss|cmplz-accept|uc-accept-all|accept-all|acceptAll|allow-all/i.test(`${b.id} ${typeof b.className === "string" ? b.className : ""} ${b.getAttribute("data-testid") ?? ""} ${b.getAttribute("data-action") ?? ""}`));
    if (best && !hideLeft) { best.click(); report.pressed.push(word(best) || "accept"); }
    else if (hideLeft && !whole) { box.style.setProperty("display", "none", "important"); report.hidden++; }
  }
  return report;
}

// Fixed things in a bottom corner that call themselves chat or help: hidden. Runs in the page.
function chatBubbles() {
  let n = 0;
  for (const el of document.querySelectorAll("body > *, body > * > iframe, body > div > div")) {
    const s = getComputedStyle(el);
    if (s.position !== "fixed" || s.display === "none") continue;
    const r = el.getBoundingClientRect();
    const corner = r.width && r.width <= 420 && r.height <= 220 && r.bottom > innerHeight - 140 && (r.right > innerWidth - 140 || r.left < 140) && r.top > innerHeight * 0.5;
    if (!corner) continue;
    const name = `${el.id} ${typeof el.className === "string" ? el.className : ""} ${el.getAttribute("title") ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.querySelector?.("iframe")?.getAttribute("title") ?? ""}`;
    if (!/chat|messenger|message us|intercom|crisp|drift|zendesk|tawk|tidio|hubspot|livechat|freshchat|helpscout|beacon|olark|gorgias|launcher|support widget|help widget|ask ai|assistant/i.test(name)) continue;
    el.style.setProperty("display", "none", "important");
    n++;
  }
  return n;
}

// Down the page and back in real time, so what loads when it comes into view has loaded. Runs from Node.
async function scrollPass(page, cap) {
  const end = Date.now() + cap;
  const run = (fn, arg) => page.evaluate(fn, arg).catch(() => null);
  // The page's own scroller: the window, or (an app shell) the one big scrolling box.
  const size = await run(() => {
    let s = document.scrollingElement ?? document.documentElement;
    if (s.scrollHeight <= innerHeight + 40) {
      let best = null;
      for (const n of document.querySelectorAll("main, div, section, article")) {
        if (n.scrollHeight <= n.clientHeight + 80 || n.clientHeight < innerHeight * 0.5 || n.clientWidth < innerWidth * 0.5) continue;
        if (!/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
        if (!best || n.scrollHeight > best.scrollHeight) best = n;
      }
      if (best) s = best;
    }
    window.__cineScroller = s;
    return { h: s.scrollHeight, vh: s.clientHeight || innerHeight, top: s.scrollTop };
  });
  if (!size || size.h <= size.vh + 40) return 0;
  const to = (y) => run((y) => { const s = window.__cineScroller; if (!s?.isConnected) return 0; s.scrollTo({ top: y, behavior: "instant" }); return s.scrollHeight; }, y);
  let h = size.h, screens = 0;
  // A page that grows as it is scrolled is followed for thirty screens and no further.
  for (let y = size.vh * 0.85; y < h && screens < 30 && Date.now() < end; y += size.vh * 0.85, screens++) { h = (await to(y)) || h; await sleep(120); }
  if (Date.now() < end) { await to(h); await sleep(200); }
  await to(size.top);
  await sleep(250);
  await run(() => { delete window.__cineScroller; });
  return screens;
}

// The pictures in and near the viewport, loaded and decoded.
const pictures = (page, ms) => within(page.evaluate(() => Promise.all([...document.images].filter((img) => { const r = img.getBoundingClientRect(); return r.width && r.bottom > -innerHeight && r.top < innerHeight * 2 && img.currentSrc; }).map((img) => (img.complete ? Promise.resolve() : new Promise((done) => { img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); })).then(() => img.decode().catch(() => {})))).then(() => true)), ms, false);

// Every video stopped on one frame, and kept there: a playing video runs on the real clock, not the film's.
function stillVideos() {
  const proto = HTMLMediaElement.prototype;
  if (!proto.__cineStill) { proto.__cineStill = true; proto.play = function () { return Promise.resolve(); }; }
  const waits = [];
  for (const m of document.querySelectorAll("video, audio")) {
    m.autoplay = false;
    m.removeAttribute("autoplay");
    m.pause();
    if (m.tagName !== "VIDEO") continue;
    // Not the very first frame: many films open on black. A second in, or a quarter of a short loop.
    // (A stream has no length to take a share of: it stays where it stopped.)
    const at = Number.isFinite(m.duration) && m.duration > 0 ? Math.min(1, m.duration / 4) : m.currentTime;
    if (m.readyState >= 1 && Math.abs(m.currentTime - at) > 0.01) waits.push(new Promise((done) => { m.addEventListener("seeked", done, { once: true }); m.addEventListener("error", done, { once: true }); m.currentTime = at; }));
    else if (m.readyState >= 1 && m.readyState < 2) waits.push(new Promise((done) => { m.addEventListener("loadeddata", done, { once: true }); m.addEventListener("error", done, { once: true }); }));
  }
  return Promise.all(waits).then(() => document.querySelectorAll("video").length);
}

// opts: url, hide (selectors), select (film this part: scrolled to the centre), warn, timeout (the first answer),
//       scroll: false to skip the pass down the page, consent: false to leave banners alone,
//       wait: false to return at the first quiet moment, without waiting for late loading or an intro to end.
export async function loadPage(page, { url, hide = [], select = null, warn = () => {}, timeout = 30000, scroll = true, consent: dismiss = true, wait = true } = {}) {
  const started = Date.now();
  const net = watch(page);
  const run = (fn, arg, otherwise = null) => page.evaluate(fn, arg).catch(() => otherwise);
  try {
    let response;
    try {
      response = await page.goto(url, { waitUntil: "domcontentloaded", timeout });
      // "Too many, slow down" is often true for a few seconds only (a planner's two loads and a take's, in a row):
      // asked once more, after the wait the site names or a short one.
      if ([429, 503].includes(response?.status() ?? 0)) {
        const after = Number(response.headers()["retry-after"]);
        await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 10) * 1000 : 4000);
        response = await page.goto(url, { waitUntil: "domcontentloaded", timeout });
      }
    }
    catch (error) {
      const line = error.message.split("\n")[0];
      let u; try { u = new URL(url); } catch { throw new Error(`not an address: ${url}`); }
      const known = NET.find(([test]) => test.test(error.message));
      throw new Error(known ? known[1](u, timeout) : `could not open ${url}: ${line.replace(/^page\.goto: /, "")}`);
    }
    const status = response?.status() ?? 0;
    const headers = response?.headers() ?? {};
    if (/^application\/pdf\b/i.test(headers["content-type"] ?? "")) warn("the address is a PDF, not a page: what is filmed is the browser's own PDF viewer");
    await within(page.waitForLoadState("load"), 15000);
    await net.quiet();

    // A bot check may let a browser through by itself after a few seconds: give it that, then name it.
    let check = await run(challenge, headers);
    for (let i = 0; check && i < 5; i++) { await sleep(1000); check = await run(challenge, {}); }
    if (check) throw new Error(`${new URL(url).hostname} answered with ${check}${status >= 400 ? ` (HTTP ${status})` : ""}: it will not show this page to an automated browser`);
    // (403, 429 and 503 are how many sites turn an automated browser away without showing a check.)
    if (status >= 400) throw new Error(`${new URL(url).hostname} answered HTTP ${status}${response.statusText() ? ` ${response.statusText()}` : ""} for ${new URL(url).pathname}${[403, 429, 503].includes(status) && !/^(localhost|127\.|\[::1\])/.test(new URL(url).hostname) ? ": if the page opens in your own browser, the site is turning away an automated one, or this many loads in a row (one to plan, one to check the plan, one a take). Try one take (--styles studio --jobs 1), or again in a minute" : ""}`);

    await within(run(() => document.fonts.ready.then(() => true)), 5000);
    if (scroll) { await scrollPass(page, 7000); await net.quiet({ cap: 3000 }); }

    // Consent first, while its buttons are there to press; then what the user asked to hide; then chat bubbles.
    const said = { pressed: [], hidden: 0 };
    if (dismiss) {
      const providers = /consent|cookie|cmp|privacy-mgmt|sp_message|trustarc|onetrust|usercentrics|didomi|quantcast|fundingchoices/i;
      const sweep = async (hideLeft) => {
        let seen = 0;
        for (const frame of page.frames()) {
          const whole = frame !== page.mainFrame();
          if (whole && !providers.test(frame.url())) continue;
          const got = await frame.evaluate(consent, { whole, hideLeft }).catch(() => null);
          if (!got) continue;
          seen += got.seen; said.pressed.push(...got.pressed); said.hidden += got.hidden;
        }
        return seen;
      };
      // Some banners arrive a moment after the page goes quiet; some ask twice.
      for (let pass = 0; pass < 3; pass++) {
        const before = said.pressed.length;
        await sweep(false);
        if (said.pressed.length === before) { if (pass) break; await sleep(700); continue; }
        await sleep(600);
      }
      // What is still standing after its button was pressed, or had no button we would press, is hidden.
      await sweep(true);
      if (said.hidden) warn(`hid ${said.hidden} consent banner${said.hidden > 1 ? "s" : ""} that would not close`);
    }
    const rules = [`${CHAT.join(",")}{display:none!important}`];
    for (const sel of [].concat(hide ?? []).filter(Boolean)) {
      const count = await run((s) => { try { return document.querySelectorAll(s).length; } catch { return -1; } }, sel, 0);
      if (count < 0) { warn(`--hide ${sel} is not a selector: left out`); continue; }
      if (!count) warn(`--hide ${sel} matches nothing on the page yet`);
      rules.push(`${sel}{display:none!important}`);
    }
    await page.addStyleTag({ content: rules.join("\n") }).catch((error) => warn(`could not hide anything: ${error.message.split("\n")[0]}`));
    const bubbles = await run(chatBubbles, undefined, 0);

    if (select) {
      const found = await run((sel) => {
        let n; try { n = document.querySelector(sel); } catch { return "invalid"; }
        if (!n) return "missing";
        n.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const r = n.getBoundingClientRect();
        return r.width && r.height ? "ok" : "empty";
      }, select, "missing");
      if (found === "invalid") throw new Error(`${select} is not a selector`);
      if (found === "missing") throw new Error(`nothing on the page matches ${select}`);
      if (found === "empty") warn(`${select} is on the page but has no size: it may be hidden`);
      await sleep(250);
    }
    // The last of the loading: a page that fetches in bursts has more coming after its first quiet moment.
    if (wait) await net.settled();
    await pictures(page, 3000);

    let videos = 0;
    for (const frame of page.frames()) videos += (await within(frame.evaluate(stillVideos), 2000, 0)) || 0;
    // And the last of its arriving: an intro or a loader fading out runs on the page's own time. Two looks alike
    // half a second apart and it has arrived; a page that never stops moving is given three seconds and no more.
    let still = null;
    if (wait) {
      const cdp = await page.context().newCDPSession(page).catch(() => null);
      const look = async () => { const v = (await cdp.send("Page.getLayoutMetrics"))?.cssVisualViewport; return (await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, clip: { x: v.pageX, y: v.pageY, width: v.clientWidth, height: v.clientHeight, scale: 0.2 } })).data; };
      try {
        let last = cdp && (await look());
        for (const end = Date.now() + 3000; cdp && Date.now() < end && still !== true; ) { await sleep(450); const now = await look(); still = now === last; last = now; }
      } catch { /* a page that will not be looked at is filmed as it is */ }
      await cdp?.detach().catch(() => {});
    }
    return { tier: "live", status, consent: said.pressed, hidden: said.hidden, bubbles, videos, still, took: Date.now() - started };
  } finally { net.stop(); }
}
