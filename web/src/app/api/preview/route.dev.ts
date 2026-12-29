// `next dev` only (see pageExtensions in next.config.mjs). On Vercel the same function is served from
// the repository's api/ folder, beside the static site.
export { GET } from "../../../../../api/preview.mjs";
export const dynamic = "force-dynamic";
