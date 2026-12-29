"use client";
// The command, with the address left for the visitor to fill in.
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "@/components/icons";
import { commandFor } from "./site";
import { useShoot } from "./shoot";
import { play } from "./sound";

// What to do about an address that could not be read. Any other reason gets the last line below.
const PROBLEMS: Record<string, (host: string) => string> = {
  "not-found": (host) => `No site found at ${host}. Check the spelling.`,
  "no-page": (host) => `${host} has no page at that address. Check the path.`,
  timeout: (host) => `${host} took too long to answer. Try again in a moment.`,
  blocked: (host) => `${host} blocks previews. The command may still film it.`,
  "not-a-page": () => "That address is a file, not a web page. Enter the address of a page.",
  offline: () => "Unable to load the preview. Check your connection and try again.",
};
const unread = (host: string) => `Unable to preview ${host}. The command may still film it.`;

export function SiteField() {
  const { text, setText, submit, clear, site, page, state, problem } = useShoot();
  const [copied, setCopied] = useState(false);
  const [stuck, setStuck] = useState(""); // the command the browser would not copy
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const command = commandFor(site);
  const copy = async () => {
    try { await navigator.clipboard.writeText(command); } catch { setStuck(command); return; }
    setStuck("");
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  const host = site.host.length > 32 ? `${site.host.slice(0, 31)}…` : site.host;
  const says = {
    idle: "Type your site’s address to see it on the set.",
    reading: `Reading ${host}…`,
    ready: page.preview?.image ? `${host} is on the set. Scroll to watch the shoot.` : `No share picture found for ${host}, so the set shows its title.`,
    local: "There’s no preview for this kind of address, and nothing was sent. The command can still film it.",
    failed: (PROBLEMS[problem] ?? unread)(host),
    invalid: "Enter a web address, such as example.com.",
  }[state];

  return (
    <form className="site-field" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="site-field__box" data-state={state}>
        <label htmlFor="site" className="site-field__cmd"><span aria-hidden><span className="text-faint">$ </span>npx cineshot</span><span className="sr-only">Your site’s address</span></label>
        <input
          id="site" name="site" type="text" inputMode="url" enterKeyHint="go" autoComplete="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500}
          placeholder="your-site.com" value={text} aria-describedby="site-says" aria-invalid={state === "invalid" || undefined}
          onChange={(e) => { play("key"); setText(e.target.value); }}
          onKeyDown={(e) => { if (e.key === "Escape" && text) { e.preventDefault(); clear(); } }}
        />
        <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy command"} className="site-field__copy"><span key={String(copied)} className="swap">{copied ? <Check /> : <Copy />}</span></button>
        <span className="sr-only" role="status">{copied ? `Copied: ${command}` : ""}</span>
      </div>
      <p id="site-says" className="site-field__says" role="status">{stuck === command ? `Unable to copy. Type this in your terminal: ${command}` : says}</p>
    </form>
  );
}
