"use client";
// The real reel, inside the column: the takes of one film to cut between, play and sound.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Take } from "@/lib/films";
import { Pause, Play, SoundOff, SoundOn } from "@/components/icons";
import { Morph } from "@/components/morph";

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function Reel({ takes, title }: { takes: Take[]; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [started, setStarted] = useState(false);
  const wanted = useRef(true); // the visitor's wish to play, kept while the film is off screen
  const resume = useRef<number | null>(null); // where the next take picks up
  const take = takes[index];

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    wanted.current = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (wanted.current) v.play().catch(() => {}); }
      else v.pause();
    }, { threshold: 0.25 });
    seen.observe(v);
    return () => seen.disconnect();
  }, []);

  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    wanted.current = v.paused;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }, []);

  const cut = (n: number) => {
    if (n === index) return;
    const v = video.current;
    resume.current = v && Math.abs(takes[n].seconds - take.seconds) < 0.5 ? v.currentTime : 0;
    setIndex(n);
  };

  return (
    <div className="rs-reel">
      <div className="frame">
        {!started && <img src={takes[0].poster} alt="" />}
        <video
          ref={video}
          src={take.video}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          aria-label={`${title}, ${take.label} take. A film of UI components, ${time(take.seconds)} long.`}
          className={`cursor-pointer transition-opacity duration-300 ${started ? "opacity-100" : "opacity-0"}`}
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onPlaying={() => setStarted(true)}
          onLoadedMetadata={(e) => {
            if (resume.current == null) return;
            e.currentTarget.currentTime = resume.current;
            resume.current = null;
            if (wanted.current) e.currentTarget.play().catch(() => {});
          }}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div role="group" aria-label="Take" className="-ml-2.5 flex flex-wrap items-center">
          {takes.map((t, n) => (
            <button key={t.slug} type="button" aria-pressed={n === index} onClick={() => cut(n)} className={`slate active:scale-[0.97] min-h-11 rounded px-2.5 transition-[color,transform] duration-150 [@media(hover:hover)]:hover:text-ink ${n === index ? "text-ink" : "text-faint"}`}>
              <span className={`border-b pb-1 transition-colors duration-150 ${n === index ? "border-ink" : "border-transparent"}`}>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggle} className="ctl text-[13px] max-sm:h-11">
            <Morph on={playing} from={<Play />} to={<Pause />} /><span className="min-w-[5.2ch] text-left">{playing ? "Pause" : "Play"}</span>
          </button>
          <button type="button" onClick={() => setMuted((m) => !m)} className="ctl text-[13px] max-sm:h-11">
            <Morph on={muted} from={<SoundOn />} to={<SoundOff />} /><span className="min-w-[6.6ch] text-left">{muted ? "Unmute" : "Mute"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
