"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Take } from "@/lib/films";
import { Pause, Play, SoundOff, SoundOn } from "./icons";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// The reel, playing muted in a loop. Under it: the takes of the same film to switch between (the
// film carries on from the same moment, so the switch is a cut to another camera), play and sound.
export function HeroFilm({ takes, title }: { takes: Take[]; title: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [started, setStarted] = useState(false); // the first frame has shown: the poster can go
  const [time, setTime] = useState(0);
  const wanted = useRef(true); // the visitor's wish to play, kept while the film is off screen
  const resume = useRef<number | null>(null); // where the next take picks up
  const take = takes[index];

  // Starts by itself unless the visitor has asked for less motion; then it waits for Play.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    wanted.current = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (wanted.current) v.play().catch(() => {});
    // No film plays where nobody is looking.
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (wanted.current) v.play().catch(() => {}); }
      else v.pause();
    }, { threshold: 0.15 });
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
    // Takes of one plan run the same length; if this one differs, start it from the top.
    resume.current = v && Math.abs(takes[n].seconds - take.seconds) < 0.5 ? v.currentTime : 0;
    setIndex(n);
  };

  return (
    <div>
      <div className="frame max-sm:rounded-none max-sm:after:hidden">
        {!started && <img src={takes[0].poster} alt="" />}
        <video
          ref={video}
          src={take.video}
          muted={muted}
          loop
          playsInline
          preload="auto"
          aria-label={`${title}, ${take.label} take. A film of UI components, ${clock(take.seconds)} long.`}
          className={`cursor-pointer transition-opacity duration-300 ${started ? "opacity-100" : "opacity-0"}`}
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onPlaying={() => setStarted(true)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (resume.current == null) return;
            e.currentTarget.currentTime = resume.current;
            resume.current = null;
            if (wanted.current) e.currentTarget.play().catch(() => {});
          }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 max-sm:px-5">
        <div role="group" aria-label="Take" className="-ml-2 flex flex-wrap items-center sm:-ml-2.5">
          {takes.map((t, n) => (
            <button key={t.slug} type="button" aria-pressed={n === index} onClick={() => cut(n)}
              className={`slate rounded px-2 py-2.5 sm:px-2.5 transition-colors duration-150 hover:text-ink ${n === index ? "text-ink" : "text-faint"}`}>
              <span className={`border-b pb-1 transition-colors duration-150 ${n === index ? "border-ink" : "border-transparent"}`}>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="slate mr-2 whitespace-nowrap tabular-nums text-faint max-[420px]:hidden" aria-hidden>{clock(time)} / {clock(take.seconds)}</span>
          <button type="button" onClick={toggle} className="ctl text-[13px]">
            <span key={String(playing)} className="swap">{playing ? <Pause /> : <Play />}</span>{playing ? "Pause" : "Play"}
          </button>
          <button type="button" onClick={() => setMuted((m) => !m)} className="ctl text-[13px]" aria-label={muted ? "Turn sound on" : "Turn sound off"}>
            <span key={String(muted)} className="swap">{muted ? <SoundOff /> : <SoundOn />}</span>{muted ? "Sound off" : "Sound on"}
          </button>
        </div>
      </div>
    </div>
  );
}
