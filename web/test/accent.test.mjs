import assert from "node:assert/strict";
import { test } from "node:test";
import { accent, accentHtml } from "../src/lib/accent.mjs";

const pick = (s) => { const at = accent(s); return at && s.slice(...at); };

test("the last word of four letters or more takes the serif, or the longest of short ones", () => {
  assert.deepEqual(["Film a page", "Where the files go", "Aim it", "Sound", "Joining a performance part-way", "2"].map(pick), ["page", "files", "Aim", "Sound", "part-way", "2"]);
  assert.equal(accent(""), null);
});

test("in a heading that is HTML, code, tags and entities are left alone", () => {
  assert.equal(accentHtml("Full quality and <code>--fine</code>"), 'Full <em class="serif">quality</em> and <code>--fine</code>');
  assert.equal(accentHtml("<code>cam</code>"), "<code>cam</code>");
  assert.equal(accentHtml("Ups &amp; downs &quot;"), 'Ups &amp; <em class="serif">downs</em> &quot;');
});
