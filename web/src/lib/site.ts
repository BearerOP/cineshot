// One place for what the site says about itself.

export const REPO_URL = "https://github.com/BearerOP/cineshot";

// Where the site is served. Used for the sitemap, robots and Open Graph addresses.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://cineshot.bearerop.in").replace(/\/$/, "");

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const SITE_NAME = "CineShot";
export const TAGLINE = "product films of your live UI, from a URL";
// Search results show about 155 characters.
export const DESCRIPTION =
  "Point CineShot at a URL and get a product film of your live UI. It shoots several takes and you choose one. Open source, and it runs on your own machine.";

// A file in public/, under the base path. Links through next/link get the base path themselves.
export const asset = (path: string) => `${BASE_PATH}${path}`;
