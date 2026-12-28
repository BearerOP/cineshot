import Link from "next/link";
import { notFound } from "next/navigation";
import { doc, docs } from "@/lib/docs";
import { REPO_URL } from "@/lib/site";
import { Arrow } from "./icons";

// One doc: its title, the markdown, the headings to jump to, and the pages before and after it.
export function DocPage({ slug }: { slug: string }) {
  const page = doc(slug);
  if (!page) notFound();
  const all = docs();
  const i = all.findIndex((d) => d.slug === slug);
  const prev = all[i - 1];
  const next = all[i + 1];
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-12 xl:grid-cols-[minmax(0,44rem)_12rem]">
      <article className="min-w-0">
        <h1 className="text-[2rem] font-medium leading-[1.1] tracking-[-0.03em] sm:text-[2.5rem]">{page.title}</h1>
        {page.empty ? (
          <p className="mt-6 max-w-[52ch] text-[15px] leading-relaxed text-quiet">
            This page has not been written yet. Until it is, the <a className="link text-ink" href={REPO_URL} target="_blank" rel="noreferrer">README on GitHub</a> is the reference.
          </p>
        ) : (
          <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: page.html }} />
        )}
        <nav aria-label="More docs" className="mt-16 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          {prev ? (
            <Link href={`/docs/${prev.slug}/`} className="group rounded">
              <span className="slate text-faint">Previous</span>
              <span className="mt-1 block text-[15px] text-ink"><span className="link">{prev.title}</span></span>
            </Link>
          ) : <span />}
          {next && (
            <Link href={`/docs/${next.slug}/`} className="group rounded sm:text-right">
              <span className="slate text-faint">Next</span>
              <span className="mt-1 flex items-center gap-2 text-[15px] text-ink sm:justify-end"><span className="link">{next.title}</span><Arrow /></span>
            </Link>
          )}
        </nav>
      </article>
      {page.headings.length > 1 && (
        <nav aria-label="On this page" className="sticky top-8 hidden max-h-[calc(100dvh-4rem)] self-start overflow-y-auto xl:block">
          <p className="slate text-faint">On this page</p>
          <ul className="mt-3 space-y-2 text-[13px] leading-snug">
            {page.headings.map((h) => (
              <li key={h.id} className={h.depth === 3 ? "pl-3" : ""}><a href={`#${h.id}`} className="rounded text-quiet transition-colors duration-150 hover:text-ink">{h.text}</a></li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
