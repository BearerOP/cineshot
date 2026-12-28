"use client";
import { useEffect, useRef, useState } from "react";
import type { Take } from "@/lib/films";
import { useViewer } from "./viewer";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// One take, as a still that plays while the pointer or the keyboard focus is on it.
// The poster is a lazy image; the video element is only made when the film is near the viewport,
// and it fetches nothing but its header until it is asked to play. It stops when it scrolls away.
// Pressing it opens the large view (on a touch screen, where nothing hovers, that is how it plays).
export function Film({ take, title, index, caption = true, sizes }: { take: Take; title: string; index?: number; caption?: boolean; sizes?: string }) {
  const box = useRef<HTMLButtonElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [shown, setShown] = useState(false); // the video has a frame to show over the poster
  const over = useRef(false);
  const viewer = useViewer();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const close = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); close.disconnect(); } }, { rootMargin: "500px 0px" });
    const seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) video.current?.pause(); });
    close.observe(el);
    seen.observe(el);
    return () => { close.disconnect(); seen.disconnect(); };
  }, []);

  const play = () => { over.current = true; video.current?.play().catch(() => {}); };
  const stop = () => { over.current = false; video.current?.pause(); };

  return (
    <figure>
      <button
        ref={box}
        type="button"
        className="frame group block w-full text-left"
        aria-label={`${title}, ${take.label} take, ${clock(take.seconds)}. Open large.`}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") play(); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") stop(); }}
        onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) play(); }}
        onBlur={stop}
        onClick={() => { stop(); if (index != null) viewer?.open(index); }}
      >
        <img src={take.poster} alt="" loading="lazy" decoding="async" sizes={sizes} />
        {near && (
          <video
            ref={video}
            src={take.video}
            muted
            loop
            playsInline
            preload="none"
            tabIndex={-1}
            aria-hidden
            className={`transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}
            onPlaying={() => setShown(true)}
            // The pointer may have left while the film was still loading.
            onCanPlay={(e) => { if (!over.current) e.currentTarget.pause(); }}
          />
        )}
      </button>
      {caption && (
        <figcaption className="slate mt-2.5 flex items-baseline justify-between gap-3">
          <span className="text-quiet">{take.label}</span>
          <span className="tabular-nums text-faint">{clock(take.seconds)}</span>
        </figcaption>
      )}
    </figure>
  );
}
