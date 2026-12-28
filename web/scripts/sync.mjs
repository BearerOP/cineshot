// Copies what the site shows from the package, so the two cannot drift: the styles (names, blurbs)
// from direct.mjs and the fonts. The copies are kept in the repo, so the site still builds when
// the package is not beside it (a host that checks out only web/).
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = join(web, "..", "packages", "cineshot");
const direct = join(pkg, "src", "direct.mjs");

if (!existsSync(direct)) {
  console.log("sync: packages/cineshot is not here; keeping the copies in src/generated and src/fonts");
} else {
  const { STYLES } = await import(pathToFileURL(direct).href);
  let takes = null;
  try { takes = (await import(pathToFileURL(join(pkg, "src", "takes.mjs")).href)).DEFAULT_TAKES; } catch { /* the list is optional */ }
  mkdirSync(join(web, "src", "generated"), { recursive: true });
  const styles = Object.entries(STYLES).map(([name, s]) => ({ name, label: s.label, blurb: s.blurb, stage: s.stage, camera: s.camera, reveal: !!s.reveal }));
  writeFileSync(join(web, "src", "generated", "styles.json"), JSON.stringify({ styles, defaultTakes: takes }, null, 2) + "\n");
  for (const font of ["geist.woff2", "geist-mono.woff2"]) {
    const from = join(pkg, "assets", "fonts", font);
    if (existsSync(from)) copyFileSync(from, join(web, "src", "fonts", font));
  }
  console.log(`sync: ${styles.length} styles (${styles.map((s) => s.name).join(", ")})`);
}
