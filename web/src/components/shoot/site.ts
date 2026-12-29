// The address someone types on the home page, and what is shown of it.

export type Site = {
  href: string; // https://bearerop.in
  shown: string; // the same without a closing slash, as it is typed in a terminal
  host: string; // bearerop.in
  local: boolean; // on their own machine or network: never sent anywhere
};
export type Preview = { title: string; image: string | null; icon: string | null };

export const EXAMPLE: Site = { href: "https://your-site.com/", shown: "https://your-site.com", host: "your-site.com", local: false };

const LOCAL = /^(localhost|.*\.(localhost|local|internal|lan|home|test))$/i;

/** The site in what was typed, or null while it is not an address yet. */
export function parseSite(text: string): Site | null {
  // A pasted command is as good as an address.
  const t = text.trim().replace(/^\$?\s*(npx\s+)?cineshot\s+/i, "").replace(/^["']|["']$/g, "");
  if (!t || /\s/.test(t)) return null;
  const scheme = /^[a-z][a-z\d+.-]*:\/\//i.test(t);
  if (scheme && !/^https?:\/\//i.test(t)) return null;
  const bareLocal = /^(localhost|127\.|10\.|192\.168\.|\[?::1)/i.test(t);
  let u: URL;
  try { u = new URL(scheme ? t : `${bareLocal ? "http" : "https"}://${t}`); } catch { return null; }
  if (u.username || u.password) return null;
  const ip = /^\d+(\.\d+){3}$|^\[/.test(u.hostname);
  const local = ip || LOCAL.test(u.hostname) || Boolean(u.port);
  if (!local && !/^([a-z\d-]+\.)+([a-z]{2,}|xn--[a-z\d-]+)$/i.test(u.hostname)) return null;
  return { href: u.href, shown: u.pathname === "/" && !u.search && !u.hash ? u.origin : u.href, host: u.host.replace(/^www\./, ""), local };
}

/** The command to run. An address a shell would read something into is quoted. */
export const commandFor = (s: Site) => `npx cineshot ${/^[\w./:~%+@-]+$/.test(s.shown) ? s.shown : `'${s.shown.replace(/'/g, "%27")}'`}`;

/** The name on the final film. */
export const fileFor = (s: Site) => {
  const slug = s.host.toLowerCase().replace(/[^a-z\d]+/g, "-").replace(/^-|-$/g, "");
  return `${slug.length > 20 ? `${slug.slice(0, 19)}…` : slug}-void.mp4`;
};

/** Settles when the picture is ready to be drawn; null when it cannot be. */
export const loaded = (src: string | null, ms = 6000) => new Promise<string | null>((ok) => {
  if (!src) return ok(null);
  const img = new Image();
  const late = setTimeout(() => ok(null), ms);
  img.referrerPolicy = "no-referrer";
  img.onload = () => { clearTimeout(late); ok(img.naturalWidth > 1 ? src : null); };
  img.onerror = () => { clearTimeout(late); ok(null); };
  img.src = src;
});
