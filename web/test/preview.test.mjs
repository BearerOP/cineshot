import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { GET, describe, isPublic, preview, target } from "../../api/preview.mjs";

const PUBLIC = async () => [{ address: "93.184.216.34", family: 4 }];
const answer = (body, headers = {}, statusCode = 200) => Object.assign(Readable.from([Buffer.from(body)]), { statusCode, headers: { "content-type": "text/html", ...headers } });
const code = (c) => (e) => e.code === c;

test("addresses that are not public are refused", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense"]) assert.equal(isPublic(ip), false, ip);
  for (const ip of ["93.184.216.34", "1.1.1.1", "2606:4700:4700::1111"]) assert.equal(isPublic(ip), true, ip);
});

test("only names on the usual ports", () => {
  for (const u of ["http://127.0.0.1", "http://2130706433", "http://0x7f.1", "http://[::1]/", "localhost", "http://intranet", "http://printer.local", "http://metadata.google.internal"]) assert.throws(() => target(u), code("not-public"), u);
  for (const u of ["", "file:///etc/passwd", "ftp://a.com", "https://a.com:8080", "https://user:pw@a.com", "http://"]) assert.throws(() => target(u), code("bad-url"), u);
  assert.equal(target("bearerop.in").href, "https://bearerop.in/");
  assert.equal(target("http://a.com:80/x#y").href, "http://a.com/x");
});

test("a name that resolves to a private address is refused, even as one of several", async () => {
  await assert.rejects(preview("evil.com", { resolve: async () => [{ address: "93.184.216.34", family: 4 }, { address: "127.0.0.1", family: 4 }], request: async () => assert.fail("connected") }), code("not-public"));
});

test("a redirect goes through the same checks", async () => {
  for (const location of ["http://127.0.0.1/", "http://localhost/", "http://[::1]/"]) await assert.rejects(preview("a.com", { resolve: PUBLIC, request: async () => answer("", { location }, 302) }), code("not-public"));
  await assert.rejects(preview("a.com", { resolve: PUBLIC, request: async () => answer("", { location: "/again" }, 302) }), code("unreadable"));
});

test("the connection is given the checked addresses", async () => {
  let got;
  await preview("a.com", { resolve: PUBLIC, request: async (_u, found) => { got = found; return answer("<title>A</title>"); } });
  assert.deepEqual(got, [{ address: "93.184.216.34", family: 4 }]);
});

test("reads the page's own words", () => {
  const d = describe(`<head><!-- <meta property="og:title" content="no"> --><title>Plain</title><meta content='Tom &amp; Jerry&#39;s &#x201C;site&#x201D; > all' property="og:title"><meta name=description content="Short"><meta property="og:image" content="/og.png?a=1&amp;b=2"><link rel="shortcut icon" href=/f.ico><link rel="icon" type="image/svg+xml" href="/i.svg"></head>`, new URL("https://a.com/b/"));
  assert.deepEqual(d, { url: "https://a.com/b/", title: "Tom & Jerry's “site” > all", description: "Short", siteName: "", image: "https://a.com/og.png?a=1&b=2", icon: "https://a.com/i.svg" });
});

test("a picture is only ever an https address", () => {
  for (const v of ["javascript:alert(1)", "data:image/png;base64,AAAA", "file:///x.png"]) assert.equal(describe(`<meta property="og:image" content="${v}">`, new URL("https://a.com")).image, null);
  assert.equal(describe(`<meta property="og:image" content="http://a.com/x.png">`, new URL("https://a.com")).image, "https://a.com/x.png");
});

test("packed pages are unpacked, and one that unpacks to far too much is cut off", async () => {
  const ok = await preview("a.com", { resolve: PUBLIC, request: async () => answer(gzipSync("<title>Packed</title>"), { "content-encoding": "gzip" }) });
  assert.equal(ok.title, "Packed");
  const bomb = gzipSync(Buffer.concat([Buffer.from("<title>Big</title>"), Buffer.alloc(80_000_000, 32)]));
  const t = performance.now();
  assert.equal((await preview("a.com", { resolve: PUBLIC, request: async () => answer(bomb, { "content-encoding": "gzip" }) })).title, "Big");
  assert.ok(performance.now() - t < 1500);
});

test("the endpoint answers with a code, and only its own site", async () => {
  const bad = await GET(new Request("https://x.y/api/preview?url=http://127.0.0.1"));
  assert.equal(bad.status, 422);
  assert.deepEqual(await bad.json(), { error: "not-public" });
  assert.equal((await GET(new Request("https://x.y/api/preview?url=a.com", { headers: { "sec-fetch-site": "cross-site" } }))).status, 403);
});
