"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Take } from "@/lib/films";
import { Close, Left, Right } from "./icons";

export type Item = { title: string; take: Take };
const Context = createContext<{ open: (index: number) => void } | null>(null);
export const useViewer = () => useContext(Context);

// Sound in the large view starts off and stays as the visitor last left it.
let quiet = true;

// One large view for all the films under it. A film opens it at its own place in `items`; the
// arrows (and the arrow keys) step through the rest. A native dialog: Escape closes it and the
// focus goes back to the film it was opened from.
export function Viewer({ items, children }: { items: Item[]; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const open = useCallback((index: number) => { setAt(index); }, []);
  const api = useMemo(() => ({ open }), [open]);
  const item = at == null ? null : items[at];
  const step = useCallback((by: number) => setAt((n) => (n == null ? n : (n + by + items.length) % items.length)), [items.length]);

  useEffect(() => {
    const d = dialog.current;
    if (!d || at == null || d.open) return;
    d.showModal();
    // Not the video, which would take the arrow keys for seeking.
    d.querySelector<HTMLElement>("[data-close]")?.focus();
  }, [at]);

  return (
    <Context.Provider value={api}>
      {children}
      <dialog
        ref={dialog}
        className="viewer"
        aria-label={item ? `${item.title}, ${item.take.label} take` : "Film"}
        onClose={() => setAt(null)}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).tagName === "VIDEO") return; // the arrows seek there
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        {item && at != null && (
          <div>
            <div className="frame">
              <video
                key={item.take.video}
                src={item.take.video}
                poster={item.take.poster}
                controls
                autoPlay
                loop
                playsInline
                muted={quiet}
                onVolumeChange={(e) => { quiet = e.currentTarget.muted; }}
                aria-label={`${item.title}, ${item.take.label} take`}
                className="!object-contain"
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-4">
              <p className="min-w-0" aria-live="polite">
                <span className="block truncate text-[15px] font-medium text-ink">{item.title}</span>
                <span className="slate mt-0.5 block text-quiet">{item.take.label}<span className="text-faint"> · {at + 1} of {items.length}</span></span>
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" className="ctl !px-0 w-9 justify-center" aria-label="Previous film" onClick={() => step(-1)}><Left /></button>
                <button type="button" className="ctl !px-0 w-9 justify-center" aria-label="Next film" onClick={() => step(1)}><Right /></button>
                <button type="button" className="ctl !px-0 ml-2 w-9 justify-center" aria-label="Close" data-close onClick={() => dialog.current?.close()}><Close /></button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </Context.Provider>
  );
}
