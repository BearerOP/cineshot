export type Theme = "light" | "dark";
export const THEME_KEY = "cineshot-theme";
export const GROUND: Record<Theme, string> = { light: "#ffffff", dark: "#0a0a0b" }; // --color-ground, for the browser's own bars

// Runs before the first paint, so a visitor who chose dark never sees a light page first.
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark"){document.documentElement.dataset.theme="dark";document.querySelector('meta[name="theme-color"]')?.setAttribute("content","${GROUND.dark}")}}catch{}`;
