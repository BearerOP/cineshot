"use client";
// The pinned figure. The section is about four screens tall; the figure sticks to the viewport
// while it passes, and how far it has passed is the scene's p. With reduced motion nothing is
// pinned: the five steps are five still figures.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { Accent } from "@/components/accent";
import { SoundOff, SoundOn } from "@/components/icons";
import { Morph } from "@/components/morph";
import { BEATS, STEPS, ShootStage, apply, stepOf } from "./scene";
import { useShoot } from "./shoot";
import { EXAMPLE } from "./site";
import { arm, play, useSound } from "./sound";

const ALT = "An isometric film studio. A strip of film runs across its floor. A terminal runs npx cineshot with your site’s address, and the page slides out of it along the film onto the set. Three marks show what to frame and what to press. A camera rides a curved track beside the page and a slate claps as the set is relit five times: studio, void, gallery, blueprint and studio:2. Each take lifts off the page and stands up on a monitor. A pointer chooses void, which is shot again and laid down on the film at full size: 1920 by 1080, 60 frames a second, as an mp4.";

function Caption({ step }: { step: number }) {
  const s = STEPS[step];
  return (
    <div className="rs-cap" aria-hidden>
      <p className="rs-cap__n slate">0{step + 1} / 0{STEPS.length}</p>
      <div key={step} className="rs-cap__text">
        <p className="rs-cap__title"><Accent text={s.title} word={s.word} /></p>
        <p className="rs-cap__body">{s.body}</p>
      </div>
    </div>
  );
}

/** Where the figure sticks, under the header, and how far it travels there. */
const travel = (el: HTMLElement) => {
  const pin = el.firstElementChild as HTMLElement;
  return { stop: parseFloat(getComputedStyle(pin).top) || 0, span: el.offsetHeight - pin.offsetHeight };
};

/** Plays the last beat between two places. Backwards only the lamps are heard, going out. */
function hear(from: number, to: number) {
  const passed = BEATS.filter((b) => (to > from ? b.at > from && b.at <= to : b.back && b.at > to && b.at <= from));
  const b = to > from ? passed.at(-1) : passed[0];
  if (b) play(to > from ? b.name : b.back!, b.n);
}

const REDUCE = "(prefers-reduced-motion: reduce)";
const useReducedMotion = () => useSyncExternalStore((f) => { const m = window.matchMedia(REDUCE); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => window.matchMedia(REDUCE).matches, () => false);

export function Scrub() {
  const { site, page } = useShoot();
  const [sound, toggleSound] = useSound();
  const reduced = useReducedMotion();
  const section = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const last = useRef(-1);
  const opened = useRef(0); // how far the scene has run by itself
  const rig = useRef<(p: number) => void>(null);
  const cue = useRef<(p: number) => void>(null);

  const read = useCallback(() => {
    const el = section.current;
    if (!el || !figure.current) return;
    const { stop, span } = travel(el);
    const p = Math.max(opened.current, span > 0 ? Math.min(1, Math.max(0, (stop - el.getBoundingClientRect().top) / span)) : 0);
    if (p === last.current) return;
    const was = last.current;
    last.current = p;
    if (was >= 0) hear(was, p);
    apply(figure.current, p);
    rig.current?.(p);
    cue.current?.(p);
    setStep(stepOf(p));
  }, []);
  // The stage changed its layout (wide to phone): its elements are back at p = 0, so pose them again.
  const ready = useCallback(() => { last.current = -1; read(); }, [read]);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; read(); }); };
    last.current = -1;
    read();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, [reduced, read]);

  useEffect(() => (reduced ? undefined : arm()), [reduced]);

  // A site that has just been read slides out of the terminal by itself, wherever the scroll bar is
  // before that point, so it is seen without leaving the field.
  useEffect(() => {
    if (reduced || page.site === EXAMPLE) { opened.current = 0; last.current = -1; read(); return; }
    let raf = 0, t0 = 0;
    const tick = (now: number) => {
      t0 ||= now;
      opened.current = STEPS[0].at * Math.min(1, (now - t0) / 1500);
      read();
      if (now - t0 < 1500) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [page, reduced, read]);

  const go = (i: number) => {
    const el = section.current;
    if (!el) return;
    const { stop, span } = travel(el);
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - stop + span * STEPS[i].at });
  };
  // The terminal looks as if it could be typed in. The field above is where that is done.
  const type = (e: MouseEvent) => { if ((e.target as Element).closest(".rs-term")) document.getElementById("site")?.focus(); };

  const told = (
    <ol className="sr-only">
      {STEPS.map((s) => <li key={s.title}>{s.title}. {s.body}</li>)}
    </ol>
  );

  if (reduced) {
    return (
      <div className="wrap">
        <ol className="rs-stills">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rs-figure">
              <Caption step={i} />
              <div role="img" aria-label={`Step ${i + 1} of ${STEPS.length}: ${s.title}. ${s.body}`}><ShootStage p={s.at} site={site} page={page} /></div>
            </li>
          ))}
        </ol>
        {told}
      </div>
    );
  }

  return (
    <div ref={section} className="rs-scrub">
      <div className="rs-pin">
        <div className="wrap">
          <div ref={figure} className="rs-figure">
            <Caption step={step} />
            <div role="img" aria-label={ALT} onClick={type}><ShootStage site={site} page={page} rig={rig} cue={cue} onReady={ready} /></div>
            <ol className="rs-index" aria-label="Steps of a run">
              {STEPS.map((s, i) => (
                <li key={s.title}><button type="button" className="slate" aria-current={i === step ? "step" : undefined} onClick={() => go(i)}><span>{s.title}</span></button></li>
              ))}
            </ol>
            <button type="button" className="rs-sound" onClick={toggleSound} aria-label={sound ? "Mute the set’s sounds" : "Unmute the set’s sounds"}><Morph on={!sound} from={<SoundOn />} to={<SoundOff />} /></button>
          </div>
        </div>
      </div>
      {told}
    </div>
  );
}
