import type { Metadata } from "next";
import { asset, SITE_NAME, SITE_URL } from "./site";

const CARD = { url: asset("/og.jpg"), width: 1200, height: 630, type: "image/jpeg", alt: "CineShot. Product films of your live UI. cineshot.bearerop.in" };

/** A page's title and description, for search and for a shared link alike. Next does not carry one into the
    other: a page that sets only its title is shared with the home page's. */
export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "en_GB", title, description, url: path, images: [CARD] },
    twitter: { card: "summary_large_image", title, description, images: [CARD] },
  };
}

/** Facts for search engines, as a schema.org graph. */
export const jsonLd = (...graph: object[]) => ({ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") });
export const absolute = (path: string) => `${SITE_URL}${asset(path)}`;
