"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { REPO_URL, SITE_NAME } from "@/lib/site";
import { Mark } from "./icons";
import { ThemeToggle } from "./theme-toggle";

const NAV = [{ href: "/gallery/", label: "Gallery" }, { href: "/docs/", label: "Docs" }];

export function Header() {
  const path = usePathname() ?? "/";
  const item = "rounded px-2 py-2 text-[13px] transition-colors duration-150 hover:text-ink sm:px-2.5";
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-ground">
      <div className="wrap flex h-16 items-center justify-between">
        <Link href="/" className="-ml-1 flex items-center gap-2 rounded px-1 py-2 text-[15px] font-medium tracking-[-0.02em] text-ink" aria-label={`${SITE_NAME}, home`}>
          <Mark size={20} />{SITE_NAME}
        </Link>
        <nav aria-label="Main" className="-mr-2 flex items-center sm:-mr-2.5">
          {NAV.map((n) => {
            const here = path.startsWith(n.href.replace(/\/$/, ""));
            return <Link key={n.href} href={n.href} aria-current={here ? "page" : undefined} className={`${item} ${here ? "text-ink" : "text-quiet"}`}>{n.label}</Link>;
          })}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={`${item} text-quiet`}>GitHub</a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
