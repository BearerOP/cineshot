import Link from "next/link";
import { notFound } from "next/navigation";
import { doc, docs } from "@/lib/docs";
import { absolute, jsonLd, pageMeta } from "@/lib/meta";
import { REPO_URL } from "@/lib/site";
import { Accent } from "./accent";
import { Arrow } from "./icons";
import { OnThisPage } from "./on-this-page";

export const docMeta = (slug: string) => {
  const page = doc(slug);
  return pageMeta({ title: `${page?.title ?? "Docs"} · CineShot docs`, description: page?.summary ?? "", path: `/docs/${slug}/` });
};

// One doc: its title, the markdown, the headings to jump to, and the pages before and after it.
export function DocPage({ slug }: { slug: string }) {
  const page = doc(slug);
  if (!page) notFound();
  const all = docs();
  const i = all.findIndex((d) => d.slug === slug);
  const prev = all[i - 1];
  const next = all[i + 1];
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-12 xl:grid-cols-[minmax(0,40rem)_12rem]">
      <article className="min-w-0">
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({ "@type": "BreadcrumbList", itemListElement: [["CineShot", "/"], ["Docs", "/docs/"], [page.title, `/docs/${slug}/`]].map(([name, path], n) => ({ "@type": "ListItem", position: n + 1, name, item: absolute(path) })) })} />
        <h1 className="text-balance text-2xl font-medium leading-[1.2] tracking-[-0.02em]"><Accent text={page.title} /></h1>
        {page.empty ? (
          <p className="mt-6 max-w-[52ch] text-sm leading-[1.6] text-quiet">
            This page has not been written yet. Until it is, the <a className="link text-ink" href={REPO_URL} target="_blank" rel="noreferrer">README on GitHub</a> is the reference.
          </p>
        ) : (
          <div className="prose mt-6" dangerouslySetInnerHTML={{ __html: page.html }} />
        )}
        <nav aria-label="More docs" className="mt-16 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          {prev ? (
            <Link href={`/docs/${prev.slug}/`} className="group rounded">
              <span className="slate text-faint">Previous</span>
              <span className="mt-1 block text-sm text-ink"><span className="link">{prev.title}</span></span>
            </Link>
          ) : <span />}
          {next && (
            <Link href={`/docs/${next.slug}/`} className="group rounded sm:text-right">
              <span className="slate text-faint">Next</span>
              <span className="mt-1 flex items-center gap-2 text-sm text-ink sm:justify-end"><span className="link">{next.title}</span><Arrow /></span>
            </Link>
          )}
        </nav>
      </article>
      {page.headings.length > 1 && (
        <OnThisPage key={slug} title={page.title} headings={page.headings} />
      )}
    </div>
  );
}
