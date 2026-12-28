import Link from "next/link";
import { CopyCommand } from "@/components/copy-command";
import { Film } from "@/components/film";
import { HeroFilm } from "@/components/hero-film";
import { Arrow } from "@/components/icons";
import { Viewer } from "@/components/viewer";
import { components, reel, styleFilms, STYLES } from "@/lib/films";
import { COMMAND, REPO_URL } from "@/lib/site";

const STEPS = [
  { title: "Point it at a URL", body: "A deployed site, a preview, or localhost. CineShot opens the page in headless Chrome, reads what is on it and writes a shooting plan: what to press, what to frame." },
  { title: "It shoots several takes", body: "The page performs once per take. Each take films it another way: a different stage, lens and cut. Drafts come first, at half size, so the wait is short." },
  { title: "Choose one", body: "The drafts open side by side on a page in your browser. Pick the take you like and CineShot shoots it again at full quality." },
];
const numeral = (n: number) => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] ?? String(n);

export default function Home() {
  const film = reel() ?? components()[0] ?? null;
  // The hero opens on a dark take: it sits in the page, and the light takes are one press away.
  const takes = film ? [...film.takes].sort((a, b) => Number(b.stage === "dark") - Number(a.stage === "dark")) : [];
  const styles = styleFilms();
  const shown = styles.filter((s) => s.take && s.component);
  const total = components().reduce((n, c) => n + c.takes.length, 0);

  return (
    <>
      <section className="pt-8 sm:pt-12">
        <div className="wrap grid gap-x-12 gap-y-6 pb-8 sm:pb-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <h1 className="max-w-[18ch] text-balance text-[2.25rem] font-medium leading-[1.05] tracking-[-0.035em] sm:text-5xl lg:text-[3.5rem]">A film of your UI, from its URL.</h1>
            <p className="mt-4 max-w-[52ch] text-pretty text-[15px] leading-relaxed text-quiet sm:text-base">
              CineShot films a live page with a low camera and shallow focus. It shoots several takes, and you choose one.
            </p>
          </div>
          <CopyCommand command={COMMAND} className="lg:mb-1" />
        </div>
        {film ? (
          <div className="wrap max-sm:px-0"><HeroFilm takes={takes} title={film.title} /></div>
        ) : (
          <p className="wrap text-quiet">No films have been added to this site yet.</p>
        )}
      </section>

      <section aria-labelledby="how" className="wrap mt-24 sm:mt-36">
        <h2 id="how" className="slate text-faint">How it works</h2>
        <ol className="mt-6 grid gap-x-10 gap-y-10 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-t border-line pt-5">
              <span className="slate tabular-nums text-faint" aria-hidden>0{i + 1}</span>
              <h3 className="mt-3 text-xl font-medium tracking-tight">{s.title}</h3>
              <p className="mt-2 max-w-[44ch] text-pretty text-[15px] leading-relaxed text-quiet">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="styles" className="wrap mt-24 sm:mt-36">
        <div className="grid gap-x-12 gap-y-4 lg:grid-cols-2 lg:items-end">
          <h2 id="styles" className="text-3xl font-medium tracking-[-0.03em] sm:text-4xl">{numeral(STYLES.length)} styles</h2>
          <p className="max-w-[56ch] text-pretty text-[15px] leading-relaxed text-quiet">
            A style is a stage and a camera. Ask for any mix with <code className="font-mono text-[13px] text-ink">--styles studio,void</code>; add a number, as in <code className="font-mono text-[13px] text-ink">void:2</code>, for another cut of the same style.
          </p>
        </div>
        <Viewer items={shown.map((s) => ({ title: s.component!.title, take: s.take! }))}>
          <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-14">
            {styles.map((s) => (
              <li key={s.style.name}>
                {s.take && s.component ? (
                  <Film take={s.take} title={`${s.style.label} style: ${s.component.title}`} index={shown.indexOf(s)} caption={false} />
                ) : (
                  <div className="frame grid place-items-center !bg-raise"><p className="slate px-6 text-center text-faint">No {s.style.label} film on this site yet</p></div>
                )}
                <div className="mt-4 flex items-baseline justify-between gap-4">
                  <h3 className="text-lg font-medium tracking-tight">{s.style.label}</h3>
                  <span className="slate text-faint">{s.style.stage} stage{s.component ? ` · ${s.component.title}` : ""}</span>
                </div>
                <p className="mt-1.5 max-w-[58ch] text-pretty text-[15px] leading-relaxed text-quiet">{s.style.blurb}</p>
              </li>
            ))}
          </ul>
        </Viewer>
        {total > 0 && (
          <p className="mt-14">
            <Link href="/gallery/" className="group inline-flex items-center gap-2 text-[15px] text-ink">
              <span className="link">All {total} films in the gallery</span>
              <span className="transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"><Arrow /></span>
            </Link>
          </p>
        )}
      </section>

      <section aria-labelledby="yours" className="wrap mt-24 sm:mt-36">
        <div className="border-t border-line pt-10 sm:pt-14">
          <h2 id="yours" className="max-w-[24ch] text-balance text-3xl font-medium leading-[1.1] tracking-[-0.03em] sm:text-4xl lg:text-5xl">
            It runs on your machine, or in your own GitHub. Nothing is uploaded.
          </h2>
          <div className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-medium tracking-tight">On your machine</h3>
              <p className="mt-2 max-w-[52ch] text-pretty text-[15px] leading-relaxed text-quiet">
                One command, with Node 20 or later and Chrome. The browser, the frames and the encoder all run locally, so it can film localhost and pages behind your VPN. There is no account and no server of ours in between.
              </p>
              <CopyCommand command={COMMAND} className="mt-5 w-fit" />
              <p className="mt-4 text-[15px]"><Link href="/docs/quick-start/" className="link">Quick start</Link></p>
            </div>
            <div>
              <h3 className="text-lg font-medium tracking-tight">In your own GitHub</h3>
              <p className="mt-2 max-w-[52ch] text-pretty text-[15px] leading-relaxed text-quiet">
                Add one workflow file to a repository and run it from the Actions tab. The films are shot on GitHub's runner under your account and come back as that run's artifacts.
              </p>
              <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
                <Link href="/docs/github-workflow/" className="link">Set up the workflow</Link>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="link">Source on GitHub</a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
