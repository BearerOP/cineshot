import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="wrap pt-24 sm:pt-36">
      <p className="slate text-faint">404</p>
      <h1 className="mt-4 text-[2.25rem] font-medium leading-[1.05] tracking-[-0.035em] sm:text-5xl">Page not found</h1>
      <p className="mt-4 max-w-[52ch] text-[15px] leading-relaxed text-quiet sm:text-base">There is nothing at this address. It may have moved, or the link may be wrong.</p>
      <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        <Link href="/" className="link">Home</Link>
        <Link href="/gallery/" className="link">Gallery</Link>
        <Link href="/docs/" className="link">Docs</Link>
      </p>
    </div>
  );
}
