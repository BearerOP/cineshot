"use client";
// Light unless the visitor has chosen dark. The choice is an attribute on <html>, which every colour
// follows, and is kept in the browser for the next visit.
import { useSyncExternalStore } from "react";
import { GROUND, THEME_KEY as KEY, type Theme } from "./theme-script";

const root = () => document.documentElement;
const now = (): Theme => (root().dataset.theme === "dark" ? "dark" : "light");
const listeners = new Set<() => void>();

function show(theme: Theme) {
  if (theme === now()) return;
  // Everything changes at once: without this each colour would fade at its own pace.
  root().dataset.switching = "";
  if (theme === "dark") root().dataset.theme = "dark"; else delete root().dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", GROUND[theme]);
  void getComputedStyle(document.body).color;
  requestAnimationFrame(() => requestAnimationFrame(() => { delete root().dataset.switching; }));
  listeners.forEach((f) => f());
}

function subscribe(f: () => void) {
  const other = (e: StorageEvent) => { if (e.key === KEY) show(e.newValue === "dark" ? "dark" : "light"); }; // changed in another tab
  listeners.add(f);
  window.addEventListener("storage", other);
  return () => { listeners.delete(f); window.removeEventListener("storage", other); };
}

export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, now, () => "light");
  const toggle = () => {
    const next = now() === "dark" ? "light" : "dark";
    try { localStorage.setItem(KEY, next); } catch { /* private window: the choice lasts for this page */ }
    show(next);
  };
  return [theme, toggle] as const;
}
