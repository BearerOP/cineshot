// Which browser is used, what is said when there is none, and the question before a download. Starts no browser.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { confirm, parse } from "../src/cli.mjs";
import { installBrowser, NoBrowser, startBrowser } from "../src/find-browser.mjs";

const MISSING = "browserType.launch: Chromium distribution 'x' is not found at /somewhere";
// An engine on a machine with only these channels ("" is the headless shell); a string is why one will not start.
const machine = (has) => {
  const asked = [];
  return { asked, launch: async (options) => { const channel = options.channel ?? ""; asked.push(channel); if (has[channel] === true) return { channel, options }; throw new Error(has[channel] ?? MISSING); } };
};

test("Chrome first, then Edge, then Chromium, then its headless shell", async () => {
  for (const [has, name, asked] of [
    [{ chrome: true, msedge: true }, "Chrome", ["chrome"]],
    [{ msedge: true, chromium: true }, "Edge", ["chrome", "msedge"]],
    [{ chromium: true, "": true }, "Chromium", ["chrome", "msedge", "chromium"]],
    [{ "": true }, "Chromium's headless shell", ["chrome", "msedge", "chromium", ""]],
  ]) {
    const engine = machine(has);
    assert.equal((await startBrowser({ headless: true }, engine)).name, name);
    assert.deepEqual(engine.asked, asked);
  }
});

test("the options reach the browser", async () => {
  const { browser } = await startBrowser({ headless: true, args: ["--x"] }, machine({ msedge: true }));
  assert.deepEqual(browser.options, { headless: true, args: ["--x"], channel: "msedge" });
});

test("with none, the error names the command, and a download would help", async () => {
  await assert.rejects(startBrowser({}, machine({})), (e) => e instanceof NoBrowser && e.fetchable && /No browser to film with\. Install Chrome or Edge, or run: npx cineshot install-browser/.test(e.message));
});

test("one that is installed and will not start is named with its reason", async () => {
  await assert.rejects(startBrowser({}, machine({ chrome: "crashed at once" })), (e) => e.fetchable && /Chrome: crashed at once/.test(e.message));
  await assert.rejects(startBrowser({}, machine({ chromium: "libnss3.so is missing" })), (e) => !e.fetchable && /Chromium: libnss3\.so is missing/.test(e.message));
});

test("the download is this package's own playwright-core, and leaves other builds alone", async () => {
  const runs = [];
  const run = (code) => (...call) => { runs.push(call); const child = new EventEmitter(); setImmediate(() => child.emit("close", code)); return child; };
  await installBrowser({ run: run(0) });
  const [program, args] = runs[0];
  assert.equal(program, process.execPath);
  assert.match(args[0], /playwright-core[/\\]cli\.js$/);
  assert.deepEqual(args.slice(1), ["install", "--no-shell", "--no-remove", "chromium"]);
  await assert.rejects(installBrowser({ run: run(1) }), /Unable to download Chromium/);
});

test("Enter and y are yes; n, the end of input and being stopped are no", async () => {
  const ask = (type, signal) => { const input = new PassThrough(); const answer = confirm("Download?", { input, output: new PassThrough(), signal }); if (type === null) input.end(); else if (type) input.write(type); return answer; };
  assert.equal(await ask("\n"), true);
  assert.equal(await ask("Y\n"), true);
  assert.equal(await ask("yes\n"), true);
  assert.equal(await ask("n\n"), false);
  assert.equal(await ask("what\n"), false);
  assert.equal(await ask(null), false);
  const stop = new AbortController();
  const answer = ask("", stop.signal);
  stop.abort();
  assert.equal(await answer, false);
});

test("install-browser is a command of its own", () => {
  assert.equal(parse(["install-browser"]).command, "install-browser");
  assert.throws(() => parse(["install-browser", "x"]), /Did not expect/);
});
