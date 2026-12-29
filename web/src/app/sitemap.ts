import type { MetadataRoute } from "next";
import { slugs } from "@/lib/docs";
import { BASE_PATH, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const at = (path: string) => `${SITE_URL}${BASE_PATH}${path}`;
  return [
    { url: at("/"), priority: 1 },
    { url: at("/gallery/"), priority: 0.8 },
    // Not /docs/: it shows the first of these.
    ...slugs().map((s) => ({ url: at(`/docs/${s}/`), priority: 0.6 })),
  ];
}
