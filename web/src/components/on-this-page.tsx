"use client";
import { useEffect, useRef, useState } from "react";
import type { Heading } from "@/lib/docs";
import { Mark } from "./icons";

const X = 8.5; // the trunk, under the middle of the mark
const TIP = [20, 34]; // where a branch ends: at a heading, and at one under it
const R = 6; // how round a branch leaves the trunk
const BEND = 1.6232 * R; // the length of that curve
const LINE = 120; // a section is being read once its heading is this far from the top of the window
const clamp = (n: number) => Math.min(1, Math.max(0, n));

type Branch = { leave: number; end: number; long: number }; // where it leaves the trunk, how far right it goes, its length
const curve = (b: Branch) => `q0 ${R} ${R} ${R}H${b.end}`;

// The headings of a doc as a tree: a trunk down from its title and a branch to each one. The way to the
// heading being read is lit, with a glowing tip. When the reader moves on, the tip draws back to the
// trunk, runs along it and turns in at the next.
export function OnThisPage({ title, headings }: { title: string; headings: Heading[] }) {
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const lit = useRef<SVGPathElement>(null);
  const fade = useRef<SVGLinearGradientElement>(null);
  const tip = useRef<SVGGElement>(null);
  const goal = useRef(-1);
  const go = useRef<() => void>(null);
  const [tree, setTree] = useState<Branch[] | null>(null);
  const [here, setHere] = useState(-1);

  // Drawn from the list as it stands, and again whenever a line of it wraps differently.
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const draw = () => {
      const next = [...ul.querySelectorAll("a")].map((a, i): Branch => {
        const css = getComputedStyle(a), end = TIP[headings[i].depth === 3 ? 1 : 0];
        const middle = Math.round(a.offsetTop + parseFloat(css.paddingTop) + parseFloat(css.lineHeight) / 2) + 0.5; // of its first line
        return { leave: middle - R, end, long: BEND + end - X - R };
      });
      setTree((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    const seen = new ResizeObserver(draw);
    for (const e of ul.children) seen.observe(e);
    return () => seen.disconnect();
  }, [headings]);

  // The tip. It is either on the trunk at y, or `on` branch `at`, that far along it.
  useEffect(() => {
    const path = lit.current, dot = tip.current;
    if (!tree || !path || !dot) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, then = 0, y = 0, at = -1, on = 0;
    const paint = () => {
      const b = on > 0 ? tree[at] : null, far = b ? b.leave + on : y;
      path.setAttribute("d", b ? `M${X} 0V${b.leave}${curve(b)}` : `M${X} 0V${Math.max(y, 0.01)}`);
      path.style.strokeDasharray = `${far} 9999`;
      const p = b ? path.getPointAtLength(far) : { x: X, y };
      fade.current?.setAttribute("y2", String(Math.max(p.y, 1)));
      dot.style.transform = `translate(${p.x}px, ${p.y}px)`;
      dot.style.opacity = String(clamp(far / 12));
    };
    /** Moves it `step` nearer its goal; with none, says how far that is. */
    const move = (step?: number) => {
      const j = goal.current, to = tree[j];
      const back = at !== j ? on : 0, along = at === j && on > 0 ? 0 : Math.abs((to?.leave ?? 0) - (on > 0 ? tree[at].leave : y));
      const into = to ? to.long - (at === j ? on : 0) : 0;
      if (step === undefined) return back + along + into;
      if (back) { const s = Math.min(step, on); on -= s; step -= s; y = tree[at].leave; if (on < 0.01) on = 0; }
      if (step > 0 && along) { const aim = to?.leave ?? 0, s = Math.min(step, Math.abs(aim - y)); y += Math.sign(aim - y) * s; step -= s; }
      if (step > 0 && to) { at = j; on = Math.min(to.long, on + step); }
      return 0;
    };
    const glide = (t: number) => {
      raf = 0;
      const dt = Math.min(48, t - then || 16), left = move();
      then = t;
      move(left < 0.2 ? left + 1 : left * (1 - Math.exp(-dt / 95)));
      paint();
      if (move() > 0.01) raf = requestAnimationFrame(glide);
    };
    go.current = () => {
      if (still.matches) { move(1e6); paint(); } else if (!raf && move() > 0.01) { then = performance.now(); raf = requestAnimationFrame(glide); }
    };
    move(1e6); // where the page was opened, or the list redrawn: there at once
    paint();
    return () => { cancelAnimationFrame(raf); go.current = null; };
  }, [tree]);

  useEffect(() => {
    const marks = headings.map((h) => document.getElementById(h.id));
    let raf = 0;
    const read = () => {
      raf = 0;
      const vh = window.innerHeight, max = document.documentElement.scrollHeight - vh, from = Math.max(0, max - vh);
      // Over the last screen the line slides to the foot of the window: the last sections can't scroll up to it.
      const line = LINE + (vh - LINE) * (max > 0 ? clamp((window.scrollY - from) / (max - from)) : 1);
      const i = marks.findLastIndex((e) => e && e.getBoundingClientRect().top <= line);
      if (i === goal.current) return;
      goal.current = i;
      setHere(i);
      go.current?.();
    };
    const ask = () => { raf ||= requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); };
  }, [headings]);

  // A list taller than the window keeps the current heading in sight.
  useEffect(() => {
    const box = nav.current, li = list.current?.children[here] as HTMLElement | undefined;
    if (!box || !li || box.scrollHeight <= box.clientHeight) return;
    const a = li.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.top < b.top + 48) box.scrollBy({ top: a.top - b.top - 48 }); else if (a.bottom > b.bottom - 48) box.scrollBy({ top: a.bottom - b.bottom + 48 });
  }, [here]);

  return (
    <nav ref={nav} aria-label="On this page" className="sticky top-[calc(var(--bar)+2rem)] -ml-3 hidden max-h-[calc(100dvh-var(--bar)-4rem)] self-start overflow-y-auto pb-3 pl-3 [scrollbar-width:none] xl:block">
      <p className="flex items-center gap-[10px] text-[13px] font-medium leading-5 text-ink"><Mark size={16} />{title}</p>
      <div className="toc mt-1.5 text-[13px] leading-[18px]">
        {tree && (
          <svg width="44" height="1" aria-hidden>
            <defs>
              <linearGradient ref={fade} id="toc-lit" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--color-ink)" stopOpacity="0.25" /><stop offset="1" stopColor="var(--color-ink)" /></linearGradient>
              <radialGradient id="toc-glow"><stop offset="0" stopColor="var(--toc-glow)" stopOpacity="0.8" /><stop offset="0.3" stopColor="var(--toc-glow)" stopOpacity="0.25" /><stop offset="1" stopColor="var(--toc-glow)" stopOpacity="0" /></radialGradient>
            </defs>
            <path className="toc__tree" d={`M${X} 0V${tree.at(-1)!.leave}${tree.map((b) => `M${X} ${b.leave}${curve(b)}`).join("")}`} />
            <path ref={lit} stroke="url(#toc-lit)" strokeWidth="1.25" />
            <g ref={tip} style={{ opacity: 0 }}><circle r="11" fill="url(#toc-glow)" /><circle r="2.25" fill="var(--color-ink)" /></g>
          </svg>
        )}
        <ul ref={list}>
          {headings.map((h, i) => (
            <li key={h.id} data-depth={h.depth}><a href={`#${h.id}`} aria-current={i === here ? "location" : undefined}>{h.text}</a></li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
