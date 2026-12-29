import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

// A static site: `next build` writes ./out, which any static host can serve. The one thing that needs a
// server is api/preview.mjs at the root of the repository, which Vercel runs beside it; on a host
// without it the home page still works, and only says it could not read the site you typed.
// NEXT_PUBLIC_BASE_PATH is for a host that serves it under a folder (GitHub Pages: /cineshot).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** @returns {import('next').NextConfig} */
export default (phase) => {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    ...(dev ? {} : { output: "export" }),
    // Files named *.dev.ts are routes in development and nothing in a build.
    pageExtensions: dev ? ["dev.ts", "tsx", "ts"] : ["tsx", "ts"],
    trailingSlash: true,
    basePath,
    images: { unoptimized: true },
    reactStrictMode: true,
  };
};
