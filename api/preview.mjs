// GET /api/preview?url=bearerop.in
// Reads what a public page says about itself (title, description, picture, icon) so the home page can
// put it on the set. The only part of the site that runs on a server. It stores nothing itself; the cache in front of it
// holds an answer for an hour, and may serve it for a day after that while it asks again.
//
// The address comes from a stranger, so this must not become a way into somewhere private:
//   http(s) on the usual ports, names only (no IP addresses), and every address a name resolves to
//   has to be public. The connection is made to the addresses that were checked, not looked up again,
//   and each redirect goes through the same checks. Time and size are capped.
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

const TIME = 7000, SIZE = 1_500_000, HOPS = 5;

class Refused extends Error {
  constructor(code, status = 422) { super(code); this.code = code; this.status = status; }
}

const PRIVATE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]]) PRIVATE.addSubnet(net, bits, "ipv4");
const GLOBAL6 = new BlockList(); // of IPv6 only 2000::/3 is public, less the ranges that wrap an IPv4 address or are set aside
GLOBAL6.addSubnet("2000::", 3, "ipv6");
const PRIVATE6 = new BlockList();
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) PRIVATE6.addSubnet(net, bits, "ipv6");

export const isPublic = (ip) => {
  const v = isIP(ip);
  if (v === 4) return !PRIVATE.check(ip, "ipv4");
  return v === 6 && GLOBAL6.check(ip, "ipv6") && !PRIVATE6.check(ip, "ipv6");
};

/** The address to fetch, or a refusal. */
export function target(raw) {
  const text = String(raw ?? "").trim();
  if (!text || text.length > 2000) throw new Refused("bad-url", 400);
  let url;
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { throw new Refused("bad-url", 400); }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Refused("bad-url", 400);
  if (url.port || url.username || url.password) throw new Refused("bad-url", 400); // a default port reads as ""
  const host = url.hostname.replace(/\.$/, "");
  if (isIP(host) || host.startsWith("[") || !host.includes(".") || /\.(localhost|local|internal|lan|home|corp|test|example|invalid|arpa|onion)$/i.test(host)) throw new Refused("not-public");
  url.hash = "";
  return url;
}

async function addresses(host, resolve) {
  let found;
  try { found = await resolve(host, { all: true }); } catch { throw new Refused("not-found"); }
  if (!found.length) throw new Refused("not-found");
  if (!found.every((a) => isPublic(a.address))) throw new Refused("not-public");
  return found;
}

function open(url, found, signal) {
  return new Promise((ok, fail) => {
    const req = (url.protocol === "https:" ? https : http).request(url, {
      signal,
      agent: false,
      // The connection may only go to the addresses that were checked.
      lookup: (_host, opts, done) => (opts.all ? done(null, found) : done(null, found[0].address, found[0].family)),
      headers: { "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)", accept: "text/html,application/xhtml+xml", "accept-encoding": "gzip, br, deflate", "accept-language": "en" },
    }, ok);
    req.on("error", fail);
    req.end();
  });
}

const DECODE = { gzip: createGunzip, "x-gzip": createGunzip, br: createBrotliDecompress, deflate: createInflate };

async function read(res) {
  const make = DECODE[String(res.headers["content-encoding"] ?? "").toLowerCase()];
  const body = make ? res.pipe(make()) : res;
  if (make) res.on("error", (e) => body.destroy(e));
  const parts = [];
  let size = 0, seen = "";
  try {
    for await (const part of body) {
      parts.push(part);
      size += part.length; // after unpacking, so a small file that unpacks to a huge one stops here too
      seen = seen.slice(-16) + part.toString("latin1");
      if (size > SIZE) break;
      // Everything needed is normally in the head. Some frameworks stream it into the body instead.
      if (/<\/head/i.test(seen) && /og:image/i.test(Buffer.concat(parts).toString("latin1"))) break;
    }
  } catch (e) {
    if (!parts.length) throw e;
  } finally { res.destroy(); }
  const bytes = Buffer.concat(parts);
  const named = /charset=["']?([\w-]+)/i.exec(res.headers["content-type"] ?? "")?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 4096).toString("latin1"))?.[1];
  try { return new TextDecoder(named || "utf-8").decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", middot: "·", bull: "•", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™", raquo: "»", laquo: "«" };
const point = (n) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");
const text = (s, max) => {
  const t = String(s ?? "").replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) => (hex ? point(parseInt(hex, 16)) : dec ? point(+dec) : NAMED[name.toLowerCase()] ?? all)).replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};
const attrs = (tag) => {
  const out = {};
  for (const m of tag.matchAll(/([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) out[m[1].toLowerCase()] ??= m[2] ?? m[3] ?? m[4];
  return out;
};

/** What the page says about itself. `url` is where the page was finally found. */
export function describe(html, url) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1\s*>/gi, "");
  const meta = {};
  let icon = "", best = -1, base = url;
  for (const [tag] of clean.matchAll(/<(?:meta|link|base)\b(?:"[^"]*"|'[^']*'|[^"'>])*>/gi)) {
    const a = attrs(tag);
    if (/^<meta/i.test(tag)) { const key = (a.property ?? a.name)?.toLowerCase(); if (key && a.content) meta[key] ??= a.content; }
    else if (/^<base/i.test(tag)) { try { base = new URL(text(a.href, 2000), url); } catch { /* keep the page's own address */ } }
    else if (a.href && /(^|\s)icon(\s|$)/i.test(a.rel ?? "")) {
      // An SVG first, then the size nearest to what the page shows.
      const size = parseInt(a.sizes ?? "", 10) || 16;
      const score = /svg/i.test(a.type ?? a.href) ? 1000 : size > 200 ? 100 : size;
      if (score > best) { best = score; icon = a.href; }
    }
  }
  const link = (v) => {
    if (!v) return null;
    try {
      const u = new URL(text(v, 2000), base);
      if (u.protocol === "http:" && !u.port) u.protocol = "https:"; // the site itself is https: a plain one would be blocked
      return u.protocol === "https:" && !u.username ? u.href : null;
    } catch { return null; }
  };
  return {
    url: url.href,
    title: text(meta["og:title"] ?? meta["twitter:title"] ?? /<title[^>]*>([\s\S]*?)<\/title/i.exec(clean)?.[1], 120),
    description: text(meta["og:description"] ?? meta.description ?? meta["twitter:description"], 240),
    siteName: text(meta["og:site_name"], 60),
    image: link(meta["og:image:secure_url"] ?? meta["og:image"] ?? meta["og:image:url"] ?? meta["twitter:image"] ?? meta["twitter:image:src"]),
    icon: link(icon || "/favicon.ico"),
  };
}

export async function preview(raw, { resolve = lookup, request = open } = {}) {
  const signal = AbortSignal.timeout(TIME);
  const late = new Promise((_, fail) => signal.addEventListener("abort", () => fail(new Refused("timeout", 504)), { once: true }));
  late.catch(() => {});
  const run = async () => {
    let url = target(raw);
    for (let hop = 0; hop <= HOPS; hop++) {
      const res = await request(url, await addresses(url.hostname, resolve), signal);
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.destroy();
        let next;
        try { next = new URL(res.headers.location, url); } catch { throw new Refused("unreadable", 502); }
        url = target(next.href);
        continue;
      }
      if (status >= 400) { res.destroy(); throw new Refused(status === 404 ? "no-page" : "blocked", 502); }
      if (!/html/i.test(res.headers["content-type"] ?? "text/html")) { res.destroy(); throw new Refused("not-a-page"); }
      return describe(await read(res), url);
    }
    throw new Refused("unreadable", 502);
  };
  return Promise.race([run(), late]);
}

const json = (body, status, cache) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache, "x-content-type-options": "nosniff" } });

export async function GET(request) {
  // For this site's own page, not a service for others.
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin" && from !== "none") return json({ error: "forbidden" }, 403, "no-store");
  try {
    return json(await preview(new URL(request.url, "http://localhost").searchParams.get("url")), 200, "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.code }, e.status, "public, max-age=30");
    return json({ error: "not-found" }, 502, "public, max-age=30"); // the name exists but nothing answered
  }
}
