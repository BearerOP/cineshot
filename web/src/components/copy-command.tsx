"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "./icons";

// A command in mono with a button that copies it. The icon turns to a tick for a moment.
export function CopyCommand({ command, className = "" }: { command: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(command); } catch { return; }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className={`flex h-11 max-w-full items-center rounded-lg bg-raise pl-4 pr-1.5 shadow-[inset_0_0_0_1px_var(--color-line)] ${className}`}>
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-[12px] text-ink [scrollbar-width:none] sm:text-[13px]">
        <span className="select-none text-faint max-[400px]:hidden" aria-hidden>$ </span>{command}
      </code>
      <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy command"} className="ml-2 grid size-8 shrink-0 place-items-center rounded-md text-quiet transition-[color,background-color,transform] duration-150 active:scale-[0.94] hover:bg-white/[0.07] hover:text-ink">
        <span key={String(copied)} className="swap">{copied ? <Check /> : <Copy />}</span>
      </button>
      <span className="sr-only" role="status">{copied ? "Copied to clipboard" : ""}</span>
    </div>
  );
}
