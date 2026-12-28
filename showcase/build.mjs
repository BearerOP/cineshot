#!/usr/bin/env node
// Bundles the scenes in showcase/scenes (the real components, straight from the portfolio's source)
// into showcase/dist, one page a scene. Run after a scene or a component changes.
//
//   node build.mjs [scene…] [--no-css]
//
// The portfolio is CINESHOT_SITE (default: ../next-portfolio beside this repository). Its Tailwind, with its
// own config and plugins, writes the CSS; its node_modules give the components React and the rest.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { DIST, HERE, SITE } from "./site.mjs";

if (!existsSync(join(SITE, "src"))) { console.error(`No site at ${SITE}. Set CINESHOT_SITE to the portfolio's folder.`); process.exit(1); }
const esbuild = createRequire(import.meta.url)("esbuild");
mkdirSync(DIST, { recursive: true });

const args = process.argv.slice(2);
const named = args.filter((a) => !a.startsWith("--"));
const scenes = (named.length ? named : readdirSync(join(HERE, "scenes")).filter((f) => f.endsWith(".jsx")).map((f) => basename(f, ".jsx")));

if (!args.includes("--no-css") || !existsSync(join(DIST, "site.css"))) {
  const tailwind = join(SITE, "node_modules/.bin/tailwindcss");
  if (!existsSync(tailwind)) { console.error(`No Tailwind in ${SITE}: install the site's dependencies first.`); process.exit(1); }
  const css = spawnSync(tailwind, ["-i", "src/app/globals.css", "-o", join(DIST, "site.css")], { cwd: SITE, encoding: "utf8" });
  if (css.status !== 0) { console.error(css.stderr); process.exit(1); }
}
copyFileSync(join(HERE, "stage.css"), join(DIST, "stage.css"));

// A shim stands in for a module the stage cannot load. Its file name is the module's, with + for /:
// shims/next+link.jsx replaces "next/link".
const shims = Object.fromEntries(readdirSync(join(HERE, "shims")).filter((f) => f.includes("+")).map((f) => [f.replace(/\.[^.]+$/, "").replaceAll("+", "/"), join(HERE, "shims", f)]));

let failed = false;
for (const name of scenes) {
  const source = join(HERE, "scenes", `${name}.jsx`);
  if (!existsSync(source)) { console.error(`no scene ${name}`); failed = true; continue; }
  const entry = `
    import React from "react";
    import { createRoot } from "react-dom/client";
    import Scene from ${JSON.stringify(source)};
    const params = new URLSearchParams(location.search);
    document.documentElement.classList.toggle("dark", params.get("theme") === "dark");
    if (params.has("bare")) document.documentElement.dataset.bare = "";
    createRoot(document.getElementById("root")).render(React.createElement(Scene, { params, dark: params.get("theme") === "dark" }));
  `;
  try {
    await esbuild.build({
      stdin: { contents: entry, resolveDir: HERE, loader: "jsx" },
      bundle: true, jsx: "automatic", outfile: join(DIST, `${name}.js`), logLevel: "error", allowOverwrite: true,
      tsconfig: join(SITE, "tsconfig.json"),
      nodePaths: [join(SITE, "node_modules")],
      define: { "process.env.NODE_ENV": '"production"' },
      alias: { ...shims, "next/font/local": join(HERE, "shims/fonts.js"), "next/font/google": join(HERE, "shims/fonts.js"), "@": join(SITE, "src") },
      loader: { ".svg": "dataurl", ".png": "dataurl", ".jpg": "dataurl", ".webp": "dataurl", ".woff2": "dataurl" },
    });
  } catch (error) { console.error(`${name}: ${error.message}`); failed = true; continue; }
  const own = join(HERE, "scenes", `${name}.css`);
  if (existsSync(own)) copyFileSync(own, join(DIST, `${name}.css`));
  writeFileSync(join(DIST, `${name}.html`), `<!doctype html><meta charset="utf-8"><title>${name}</title><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/stage.css">${existsSync(own) ? `<link rel="stylesheet" href="/${name}.css">` : ""}<div id="root"></div><script>window.process={env:{NODE_ENV:"production"}}</script><script src="/${name}.js"></script>`);
  console.log(`built ${name}`);
}
process.exit(failed ? 1 : 0);
