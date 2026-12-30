"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// The list of docs: a column beside the page on a wide screen, a row to scroll sideways above it on a narrow one.
export function DocsNav({ pages }: { pages: { slug: string; title: string }[] }) {
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const first = pages[0]?.slug;
  return (
    <nav aria-label="Docs" className="max-lg:-mx-5 max-lg:overflow-x-auto max-lg:border-b max-lg:border-line max-lg:px-5 max-lg:[scrollbar-width:none] lg:sticky lg:top-[calc(var(--bar)+2rem)] lg:self-start">
      <p className="slate mb-3 text-faint max-lg:hidden">Docs</p>
      <ul className="flex gap-1 lg:-ml-3 lg:flex-col lg:gap-0.5">
        {pages.map((p) => {
          const here = path.endsWith(`/docs/${p.slug}`) || (path.endsWith("/docs") && p.slug === first);
          return (
            <li key={p.slug} className="shrink-0">
              <Link href={`/docs/${p.slug}/`} aria-current={here ? "page" : undefined}
                className={`block whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] leading-5 transition-colors duration-150 hover:text-ink max-lg:px-2.5 max-lg:py-3 ${here ? "text-ink lg:bg-tint max-lg:shadow-[inset_0_-1px_0_var(--color-ink)] max-lg:rounded-none" : "text-quiet"}`}>
                {p.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
