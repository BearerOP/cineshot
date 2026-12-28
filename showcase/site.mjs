// Where the showcase's stages come from. The scenes mount the real components of a portfolio site:
// CINESHOT_SITE names its folder (default: next-portfolio, beside this repository).
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const SITE = resolve(process.env.CINESHOT_SITE ?? join(HERE, "..", "..", "next-portfolio"));
export const DIST = join(HERE, "dist");
// Every plan's `serve`: the built scenes (with stage.css beside them), then the site's public folder for its assets.
export const serve = [DIST, join(SITE, "public")];
