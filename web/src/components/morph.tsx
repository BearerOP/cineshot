"use client";
import { useEffect, useRef, type ReactNode } from "react";

// Two icons in one place. Both stay on the page: one shrinks and blurs away while the other comes into
// focus, so a press halfway through simply turns it round. What the browser remembered from the last visit
// is shown as it is: it starts to move once the page has settled.
export function Morph({ on, from, to, className = "" }: { on?: boolean; from: ReactNode; to: ReactNode; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => box.current?.setAttribute("data-live", "")); });
    return () => cancelAnimationFrame(raf);
  }, []);
  return <span ref={box} className={`morph ${className}`} data-on={on || undefined} aria-hidden><span>{from}</span><span>{to}</span></span>;
}
