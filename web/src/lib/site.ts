// One place for what the site says about itself.

export const REPO_URL = "https://github.com/BearerOP/cineshot";

// Where the site is served. Used for the sitemap, robots and Open Graph addresses.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://cineshot.bearerop.in").replace(/\/$/, "");

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const SITE_NAME = "CineShot";
export const TAGLINE = "films of your live UI, shot on your own machine";
export const DESCRIPTION =
  "Point CineShot at a URL. It films the page with a low camera and shallow focus, shoots several takes, and you choose one. It runs on your machine or in your own GitHub account.";
export const COMMAND = "npx cineshot https://your-site.com";

// A file in public/, under the base path. Links through next/link get the base path themselves.
export const asset = (path: string) => `${BASE_PATH}${path}`;
