"use client";
import { useEffect, useRef } from "react";
import { Up } from "./icons";

// Back to the top of the page. Its looks, and where it waits, are in globals.css.
export function ToTop() {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const el = button.current;
      if (!el) return;
      const scene = document.querySelector(".rs-scrub")?.getBoundingClientRect();
      el.toggleAttribute("data-shown", window.scrollY > window.innerHeight);
      el.toggleAttribute("data-scene", Boolean(scene && scene.bottom > window.innerHeight - 64));
    };
    const ask = () => { raf ||= requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); };
  }, []);
  const go = () => {
    window.scrollTo({ top: 0 }); // smooth, unless the visitor asked for less motion (globals.css)
    document.querySelector<HTMLElement>("header a")?.focus({ preventScroll: true }); // the button is about to go
  };
  return <button ref={button} type="button" onClick={go} aria-label="Back to top" className="to-top"><Up /></button>;
}
