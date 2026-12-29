// What search engines and shared links are told, read from the built site. Skipped until it has been built.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const out = fileURLToPath(new URL("../out/", import.meta.url));
const attr = (html, re) => html.match(re)?.[1]?.replace(/&amp;/g, "&").replace(/&#x27;/g, "'");

test("every page in the sitemap has its own title, description, address and card", { skip: !existsSync(`${out}sitemap.xml`) && "not built" }, () => {
  const urls = [...readFileSync(`${out}sitemap.xml`, "utf8").matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.length >= 8);
  const titles = new Set(), abouts = new Set();
  for (const url of urls) {
    const html = readFileSync(`${out}${new URL(url).pathname.slice(1)}index.html`, "utf8");
    const title = attr(html, /<title>(.*?)<\/title>/), about = attr(html, /<meta name="description" content="(.*?)"/);
    assert.ok(title.length <= 65, `${url}: title of ${title.length}`);
    assert.ok(about.length >= 70 && about.length <= 160, `${url}: description of ${about.length}`);
    assert.equal(attr(html, /<meta property="og:title" content="(.*?)"/), title);
    assert.equal(attr(html, /<meta property="og:description" content="(.*?)"/), about);
    assert.equal(attr(html, /<link rel="canonical" href="(.*?)"/), url);
    assert.equal(attr(html, /<meta property="og:url" content="(.*?)"/), url);
    assert.match(attr(html, /<meta property="og:image" content="(.*?)"/), /\/og\.jpg$/);
    assert.equal(html.match(/<h1/g).length, 1, `${url}: one h1`);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) JSON.parse(json);
    titles.add(title); abouts.add(about);
  }
  assert.equal(titles.size, urls.length);
  assert.equal(abouts.size, urls.length);
  assert.doesNotMatch(readFileSync(`${out}404.html`, "utf8"), /rel="canonical"/);
});
