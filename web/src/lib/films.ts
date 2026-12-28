// The films in public/films, as their manifest describes them. Read when the site is built, so
// replacing the films and the manifest and building again is all it takes to change them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import generated from "@/generated/styles.json";
import { asset } from "./site";

export type Take = {
  take: string; // "studio" or "studio:2"
  slug: string;
  style: string;
  label: string;
  stage: "light" | "dark" | string;
  seconds: number;
  video: string;
  poster: string;
  quality?: string;
};
export type Component = { name: string; title: string; takes: Take[] };
export type Style = { name: string; label: string; blurb: string; stage: string; camera: string; reveal: boolean };

export const STYLES: Style[] = generated.styles;

// "card-spread" -> "Card Spread"
export const titleOf = (name: string) => name.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

const order = (style: string) => { const i = STYLES.findIndex((s) => s.name === style); return i < 0 ? STYLES.length : i; };
let cache: Component[] | null = null;
export function components(): Component[] {
  if (cache) return cache;
  let raw: unknown = [];
  try { raw = JSON.parse(readFileSync(join(process.cwd(), "public", "films", "manifest.json"), "utf8")); } catch { /* no films yet: the pages say so */ }
  const list = Array.isArray(raw) ? raw : ((raw as { components?: unknown[] })?.components ?? []);
  cache = (list as { name: string; title?: string; takes?: Take[] }[])
    .filter((c) => c?.name && Array.isArray(c.takes) && c.takes.length)
    .map((c) => ({
      name: c.name,
      title: c.title ?? titleOf(c.name),
      // In the order the styles are listed, a style's first take before its second.
      takes: c.takes!
        .map((t) => ({ ...t, label: t.label ?? titleOf(t.slug), video: asset(t.video), poster: asset(t.poster) }))
        .sort((a, b) => order(a.style) - order(b.style) || a.take.localeCompare(b.take, "en", { numeric: true })),
    }));
  return cache;
}

// The reel is the film of several components cut together; it leads the home page.
export const reel = () => components().find((c) => c.name === "reel") ?? null;

// One film for each style, from a different component where there are enough of them, so the row
// of styles is not one subject six times. A style nothing was shot in gets null.
export function styleFilms(): { style: Style; component: Component | null; take: Take | null }[] {
  const all = components();
  const singles = all.filter((c) => c.name !== "reel");
  const used = new Set<string>();
  return STYLES.map((style, i) => {
    const has = (c: Component) => c.takes.some((t) => t.style === style.name);
    // Start at a different component for each style, then take the first unused one that has it.
    const turned = singles.map((_, n) => singles[(n + i * 5) % singles.length]);
    const component = turned.find((c) => has(c) && !used.has(c.name)) ?? turned.find(has) ?? all.find(has) ?? null;
    if (component) used.add(component.name);
    const take = component?.takes.find((t) => t.take === style.name) ?? component?.takes.find((t) => t.style === style.name) ?? null;
    return { style, component, take };
  });
}

// 37.2 -> "0:37"
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
