"use client";
// What the home page knows about the visitor's own site: the address they typed, and what its page
// says about itself. The field writes it; the scene, and every command on the page, read it.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CopyCommand } from "@/components/copy-command";
import { BASE_PATH } from "@/lib/site";
import { EXAMPLE, commandFor, loaded, parseSite, type Preview, type Site } from "./site";

export type State = "idle" | "reading" | "ready" | "local" | "failed" | "invalid";
type Shoot = {
  text: string; setText: (t: string) => void; submit: () => void; clear: () => void;
  site: Site; // what the terminal types: follows the field
  page: { site: Site; preview: Preview | null }; // what is on the film: follows once it has been read
  state: State; problem: string; // why it failed, as the server's code
};
const Context = createContext<Shoot | null>(null);
export const useShoot = () => { const s = useContext(Context); if (!s) throw new Error("useShoot needs ShootProvider"); return s; };

const EMPTY = { site: EXAMPLE, preview: null };

export function ShootProvider({ children }: { children: ReactNode }) {
  const [text, write] = useState("");
  const [site, setSite] = useState(EXAMPLE);
  const [page, setPage] = useState<Shoot["page"]>(EMPTY);
  const [state, setState] = useState<State>("idle");
  const [problem, setProblem] = useState("");
  const seen = useRef(new Map<string, Preview>());
  const running = useRef<AbortController | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const asked = useRef(""); // the address being read, or already on the film

  const stop = () => { running.current?.abort(); running.current = null; if (wait.current) clearTimeout(wait.current); wait.current = null; };
  useEffect(() => stop, []);

  const read = useCallback(async (s: Site) => {
    if (asked.current === s.href) return;
    stop();
    asked.current = s.href;
    const kept = seen.current.get(s.href);
    if (s.local || kept) { setPage({ site: s, preview: kept ?? null }); setState(s.local ? "local" : "ready"); return; }
    const job = new AbortController();
    running.current = job;
    setState("reading");
    let failure = "unknown";
    try {
      const res = await fetch(`${BASE_PATH}/api/preview?url=${encodeURIComponent(s.href)}`, { signal: job.signal });
      const got = await res.json().catch(() => null);
      if (res.ok && got && typeof got.title === "string") {
        const [image, icon] = await Promise.all([loaded(got.image), loaded(got.icon, 2500)]);
        if (job.signal.aborted) return;
        const preview: Preview = { title: got.title, image, icon };
        seen.current.set(s.href, preview);
        setPage({ site: s, preview });
        setState("ready");
        return;
      }
      failure = got?.error ?? failure;
    } catch { failure = "offline"; } // or a newer address took over
    if (job.signal.aborted) return;
    asked.current = ""; // pressing Enter tries again
    setPage({ site: s, preview: null });
    setProblem(failure);
    setState("failed");
  }, []);

  const clear = useCallback(() => { stop(); asked.current = ""; write(""); setSite(EXAMPLE); setPage(EMPTY); setState("idle"); }, []);
  const setText = useCallback((t: string) => {
    write(t);
    if (!t.trim()) { clear(); return; }
    const s = parseSite(t);
    if (wait.current) clearTimeout(wait.current);
    if (!s) { running.current?.abort(); asked.current = ""; setState("idle"); return; }
    setSite(s);
    if (asked.current !== s.href) { running.current?.abort(); setState((now) => (now === "reading" ? now : "idle")); }
    wait.current = setTimeout(() => read(s), 600); // read once the typing pauses
  }, [clear, read]);
  const submit = useCallback(() => {
    const s = parseSite(text);
    if (s) read(s); else if (text.trim()) setState("invalid");
  }, [text, read]);

  const value = useMemo(() => ({ text, setText, submit, clear, site, page, state, problem }), [text, setText, submit, clear, site, page, state, problem]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The command for the site in the field. */
export function SiteCommand({ className }: { className?: string }) {
  return <CopyCommand command={commandFor(useShoot().site)} className={className} />;
}
