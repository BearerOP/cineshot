// A fully static site: `next build` writes ./out, which any static host can serve.
// NEXT_PUBLIC_BASE_PATH is for a host that serves it under a folder (GitHub Pages: /cineshot).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** @type {import('next').NextConfig} */
export default {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  reactStrictMode: true,
};
