// The browsers a film can be shot with, in the order they are tried, and the download for a machine with none.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");

// Playwright's full Chromium comes before its headless shell: the shell never uses the GPU, and is several times slower.
export const BROWSERS = [
  ["Chrome", { channel: "chrome" }],
  ["Edge", { channel: "msedge" }],
  ["Chromium", { channel: "chromium" }],
  ["Chromium's headless shell", {}],
];
const absent = (message) => /is not found at|Executable doesn't exist|is not supported on/i.test(message);

export class NoBrowser extends Error {
  // broken: the ones that are installed and would not start, each as [name, reason].
  constructor(tried) {
    const broken = tried.filter(([, reason]) => !absent(reason));
    super(`${broken.length ? `No browser would start.\n${broken.map(([name, reason]) => `    ${name}: ${reason}`).join("\n")}\n` : "No browser to film with. "}Install Chrome or Edge, or run: npx cineshot install-browser`);
    this.name = "NoBrowser";
    this.broken = broken;
    // A Chromium that is here and will not start is not mended by fetching it again.
    this.fetchable = !broken.some(([name]) => name.startsWith("Chromium"));
  }
}

// The first browser that starts: { browser, name }. Throws NoBrowser. (engine: another one, for the tests.)
export async function startBrowser(options = {}, engine = chromium) {
  const tried = [];
  for (const [name, more] of BROWSERS) {
    try { return { browser: await engine.launch({ ...options, ...more }), name }; }
    catch (error) { tried.push([name, String(error.message).split("\n").map((line) => line.trim()).filter(Boolean)[0] ?? "no reason given"]); }
  }
  throw new NoBrowser(tried);
}

// Fetches the Chromium that this copy of playwright-core drives (each version wants its own build, so
// "npx playwright-core install" run elsewhere can fetch one that is never found). It goes into Playwright's
// folder, beside any other builds, which are left alone.
export function installBrowser({ signal, run = spawn } = {}) {
  const cli = join(dirname(require.resolve("playwright-core/package.json")), "cli.js");
  return new Promise((done, fail) => {
    const child = run(process.execPath, [cli, "install", "--no-shell", "--no-remove", "chromium"], { stdio: ["ignore", "inherit", "inherit"], signal });
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done() : fail(new Error("Unable to download Chromium. Check the connection and try again, or install Chrome or Edge."))));
  });
}
