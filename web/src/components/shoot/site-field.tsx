"use client";
// The command, with the address left for the visitor to fill in.
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Check, Copy } from "@/components/icons";
import { Morph } from "@/components/morph";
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

/** `again` is the second one, at the foot of the page. They hold the same address. */
export function SiteField({ again }: { again?: boolean }) {
  const id = again ? "site-again" : "site";
  const { text, setText, submit, clear, site, page, state, problem } = useShoot();
  const input = useRef<HTMLInputElement>(null);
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

  // A press anywhere on the strip or the line under it, but for the copy button, puts the cursor after the address.
  const enter = (e: MouseEvent) => {
    const el = input.current;
    if (!el || e.button !== 0 || e.target === el || (e.target as Element).closest("button")) return;
    e.preventDefault(); // or the press would take the focus away again
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  };

  const host = site.host.length > 32 ? `${site.host.slice(0, 31)}…` : site.host;
  const says = {
    idle: again ? "Type your site’s address, then copy the command." : "Type your site’s address to see it on the set.",
    reading: `Reading ${host}…`,
    ready: again ? `This films ${host}.` : page.preview?.image ? `${host} is on the set. Scroll to watch the shoot.` : `No share picture found for ${host}, so the set shows its title.`,
    local: "There’s no preview for this kind of address, and nothing was sent. The command can still film it.",
    failed: (PROBLEMS[problem] ?? unread)(host),
    invalid: "Enter a web address, such as example.com.",
  }[state];

  return (
    <form className="site-field" noValidate onMouseDown={enter} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="site-field__box" data-state={state}>
        <label htmlFor={id} className="site-field__cmd"><span aria-hidden><span className="site-field__sigil">$</span>npx cineshot</span><span className="sr-only">Your site’s address</span></label>
        <input
          ref={input} id={id} name="site" type="text" inputMode="url" enterKeyHint="go" autoComplete="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500}
          placeholder="your-site.com" value={text} aria-describedby={`${id}-says`} aria-invalid={state === "invalid" || undefined}
          onChange={(e) => { play("key"); setText(e.target.value); }}
          onKeyDown={(e) => { if (e.key === "Escape" && text) { e.preventDefault(); clear(); } }}
        />
        <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy command"} className="site-field__copy"><Morph on={copied} from={<Copy />} to={<Check />} /></button>
        <span className="sr-only" role="status">{copied ? `Copied: ${command}` : ""}</span>
      </div>
      {/* Only the first is read out: they say the same. */}
      <p id={`${id}-says`} className="site-field__says" role={again ? undefined : "status"}>{stuck === command ? `Unable to copy. Type this in your terminal: ${command}` : says}</p>
    </form>
  );
}
