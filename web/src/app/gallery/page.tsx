import type { Metadata } from "next";
import { Film } from "@/components/film";
import { Viewer } from "@/components/viewer";
import { components } from "@/lib/films";

export const metadata: Metadata = {
  title: "Gallery",
  description: "Every film on this site: UI components, each shot several ways from one plan.",
  alternates: { canonical: "/gallery/" },
};

export default function Gallery() {
  const all = components();
  const items = all.flatMap((c) => c.takes.map((take) => ({ title: c.title, take })));
  let n = 0;
  return (
    <div className="wrap pt-8 sm:pt-12">
      <h1 className="text-[1.625rem] font-medium leading-[1.12] tracking-[-0.03em] sm:text-[2.125rem]">Gallery</h1>
      {all.length === 0 ? (
        <p className="mt-4 text-quiet">No films have been added to this site yet.</p>
      ) : (
        <>
          <p className="mt-4 max-w-[60ch] text-pretty text-[15px] leading-[1.6] text-quiet">
            {items.length} films of {all.length} subjects. Each subject has one plan, shot several ways. <span className="[@media(hover:none)]:hidden">Hover over a film to play it. </span>Open one to see it large, with playback controls.
          </p>
          <nav aria-label="Subjects" className="-mx-2 mt-8 flex flex-wrap">
            {all.map((c) => <a key={c.name} href={`#${c.name}`} className="slate rounded px-2 py-2 text-quiet transition-colors duration-150 hover:text-ink">{c.title}</a>)}
          </nav>
          <Viewer items={items}>
            {all.map((c) => (
              <section key={c.name} id={c.name} aria-labelledby={`${c.name}-title`} className="mt-16 border-t border-line pt-6 first-of-type:mt-10 sm:mt-24 sm:first-of-type:mt-12">
                <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                  <li className="flex flex-col justify-between gap-2 pb-2 sm:pb-9">
                    <h2 id={`${c.name}-title`} className="text-xl font-medium leading-[1.2] tracking-[-0.02em] sm:text-2xl">{c.title}</h2>
                    <p className="slate text-faint">{c.takes.length} {c.takes.length === 1 ? "take" : "takes"}</p>
                  </li>
                  {c.takes.map((take) => <li key={take.slug}><Film take={take} title={c.title} index={n++} /></li>)}
                </ul>
              </section>
            ))}
          </Viewer>
        </>
      )}
    </div>
  );
}
