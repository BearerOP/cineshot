"use client";
import { AnimatePresence, LazyMotion, MotionConfig, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Take } from "@/lib/films";
import { Close, Left, Right } from "./icons";

export type Item = { title: string; take: Take };
export type Shown = { still: string; seconds: number }; // the frame a film was showing when it was opened
type Api = { open: (index: number, from?: Shown) => void; at: number | null; idOf: (index: number) => string };
const Context = createContext<Api | null>(null);
export const useViewer = () => useContext(Context);

const features = () => import("@/lib/motion").then((r) => r.default);
const FLY = { type: "spring", duration: 0.45, bounce: 0 } as const;
const LAND = { type: "spring", duration: 0.35, bounce: 0 } as const; // back to its place, a little quicker
const CUT = { duration: 0 } as const;

// Sound in the large view starts off and stays as the visitor last left it.
let quiet = true;

// One large view for all the films under it. A film grows into it from its own place on the page and
// goes back there when it closes: the two frames share a layoutId, and this one stays opaque over the
// other, where Motion would cross-fade them and let the page show through. The arrows (and the arrow keys)
// cut to the next film without moving, and the view then closes into that film's place instead.
// A native dialog: Escape closes it, and the focus goes to the film it closed into.
export function Viewer({ items, children }: { items: Item[]; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const group = useId();
  const reduced = useReducedMotion();
  const [at, setAt] = useState<number | null>(null);
  const [stepped, setStepped] = useState(false);
  const [from, setFrom] = useState<Shown>();
  const last = useRef<number | null>(null);
  const idOf = useCallback((index: number) => `${group}${index}`, [group]);
  const open = useCallback((index: number, shown?: Shown) => { setStepped(false); setFrom(shown); setAt(index); }, []);
  const close = useCallback(() => { setStepped(false); setAt(null); }, []);
  const step = useCallback((by: number) => { setStepped(true); setFrom(undefined); setAt((n) => (n == null ? n : (n + by + items.length) % items.length)); }, [items.length]);
  const api = useMemo(() => ({ open, at, idOf }), [open, at, idOf]);
  const item = at == null ? null : items[at];

  // Before Motion measures, which it does once this commit is over.
  useLayoutEffect(() => {
    const d = dialog.current;
    if (!d || at == null) return;
    last.current = at;
    if (!d.open) {
      d.showModal();
      d.querySelector<HTMLElement>("[data-close]")?.focus(); // not the video, which would take the arrow keys for seeking
    } else document.querySelector(`[data-film="${idOf(at)}"]`)?.scrollIntoView({ block: "nearest", behavior: "instant" }); // so there is a place on screen to go back to
  }, [at, idOf]);

  const closed = () => {
    dialog.current?.close();
    if (last.current != null) document.querySelector<HTMLElement>(`[data-film="${idOf(last.current)}"]`)?.focus({ preventScroll: true });
  };

  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user" transition={at == null ? LAND : FLY}>
        <Context.Provider value={api}>
          {children}
          <dialog
            ref={dialog}
            className="viewer"
            data-shown={item ? "" : undefined}
            aria-label={item ? `${item.title}, ${item.take.label} take` : "Film"}
            onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); close(); } }}
            onClose={() => setAt(null)}
            onClick={(e) => { if (e.target === e.currentTarget) close(); }}
            onKeyDown={(e) => {
              if ((e.target as HTMLElement).tagName === "VIDEO") return; // the arrows seek there
              if (e.key === "ArrowLeft") step(-1);
              if (e.key === "ArrowRight") step(1);
            }}
          >
            <AnimatePresence onExitComplete={closed}>
              {item && at != null && (
                <m.div key="view" exit={reduced ? { opacity: 0, transition: { duration: 0.15 } } : undefined}>
                  <m.div key={at} layoutId={idOf(at)} className="frame !opacity-100" style={{ borderRadius: 6 }} transition={stepped ? CUT : undefined}>
                    <video
                      src={item.take.video}
                      poster={from?.still ?? item.take.poster}
                      onLoadedMetadata={(e) => { if (from) e.currentTarget.currentTime = from.seconds; }}
                      controls
                      autoPlay
                      loop
                      playsInline
                      muted={quiet}
                      onVolumeChange={(e) => { quiet = e.currentTarget.muted; }}
                      aria-label={`${item.title}, ${item.take.label} take`}
                      className="!object-contain"
                    />
                    {/* On the way back it turns into the still that waits in its place. */}
                    <m.img src={item.take.poster} alt="" className="pointer-events-none" initial={{ opacity: 0 }} exit={{ opacity: 1, transition: { duration: 0.2, ease: "easeOut" } }} />
                  </m.div>
                  <m.div
                    className="mt-3 flex items-center justify-between gap-4"
                    initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.25, delay: 0.1, ease: "easeOut" } }} exit={{ opacity: 0, transition: { duration: 0.12, ease: "easeOut" } }}
                  >
                    <p className="min-w-0" aria-live="polite">
                      <span className="block truncate text-[15px] font-medium text-ink">{item.title}</span>
                      <span className="slate mt-0.5 block text-quiet">{item.take.label}<span className="text-faint"> · {at + 1} of {items.length}</span></span>
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <button type="button" className="ctl !px-0 w-9 justify-center" aria-label="Previous film" onClick={() => step(-1)}><Left /></button>
                      <button type="button" className="ctl !px-0 w-9 justify-center" aria-label="Next film" onClick={() => step(1)}><Right /></button>
                      <button type="button" className="ctl !px-0 ml-2 w-9 justify-center" aria-label="Close film" data-close onClick={close}><Close /></button>
                    </div>
                  </m.div>
                </m.div>
              )}
            </AnimatePresence>
          </dialog>
        </Context.Provider>
      </MotionConfig>
    </LazyMotion>
  );
}
