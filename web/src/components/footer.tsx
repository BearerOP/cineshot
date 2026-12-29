import Link from "next/link";
import { REPO_URL, SITE_NAME } from "@/lib/site";

export function Footer() {
  return (
    <footer className="wrap mt-32 pb-12">
      <div className="flex flex-col gap-4 border-t border-line pt-6 text-[13px] leading-5 text-quiet sm:flex-row sm:items-center sm:justify-between">
        <p>{SITE_NAME} is open source under the MIT licence. Every film on this site was shot with it.</p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link href="/gallery/" className="link">Gallery</Link>
          <Link href="/docs/" className="link">Docs</Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="link">GitHub</a>
        </nav>
      </div>
    </footer>
  );
}
