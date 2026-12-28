"use client";
import { useEffect } from "react";

// Gives every "Copy" button in the rendered markdown its work. The buttons are plain HTML made
// when the site is built, so one listener on the page serves them all.
export function CodeCopy() {
  useEffect(() => {
    const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
    const onClick = async (e: MouseEvent) => {
      const button = (e.target as Element | null)?.closest?.("[data-copy]");
      const code = button?.closest("figure")?.querySelector("pre code");
      if (!button || !code) return;
      try { await navigator.clipboard.writeText(code.textContent ?? ""); } catch { return; }
      button.textContent = "Copied";
      button.setAttribute("data-copied", "");
      button.setAttribute("aria-label", "Copied");
      clearTimeout(timers.get(button));
      timers.set(button, setTimeout(() => { button.textContent = "Copy"; button.removeAttribute("data-copied"); button.setAttribute("aria-label", "Copy code"); }, 1600));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
