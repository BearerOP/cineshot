import type { Metadata } from "next";
import Link from "next/link";
import { Accent } from "@/components/accent";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="wrap pt-24 sm:pt-36">
      <p className="slate text-faint">404</p>
      <h1 className="mt-4 text-[1.625rem] font-medium leading-[1.12] tracking-[-0.03em] sm:text-[2.125rem]"><Accent text="Page not found" /></h1>
      <p className="mt-4 max-w-[52ch] text-[15px] leading-[1.6] text-quiet">There is nothing at this address. It may have moved, or the link may be wrong.</p>
      <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link href="/" className="link">Home</Link>
        <Link href="/gallery/" className="link">Gallery</Link>
        <Link href="/docs/" className="link">Docs</Link>
      </p>
    </div>
  );
}
