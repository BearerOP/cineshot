"use client";
import { useTheme } from "@/lib/theme";
import { Moon, Sun } from "./icons";

export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const dark = theme === "dark";
  return (
    <button type="button" onClick={toggle} aria-label={dark ? "Switch to the light theme" : "Switch to the dark theme"} className="grid size-9 place-items-center rounded-md text-quiet transition-[color,transform] duration-150 ease-out active:scale-[0.96] motion-reduce:active:scale-100 [@media(hover:hover)]:hover:text-ink">
      <span key={theme} className="swap">{dark ? <Sun /> : <Moon />}</span>
    </button>
  );
}
