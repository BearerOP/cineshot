// The home page: a strip of film runs through a miniature film set, and the scroll bar runs the shoot.
// The page being filmed is the visitor's own, once they have typed its address.
import Link from "next/link";
import { Accent } from "@/components/accent";
import { Film } from "@/components/film";
import { Arrow } from "@/components/icons";
import { Reel } from "@/components/reel";
import { Scrub } from "@/components/shoot/scrub";
import { ShootProvider, SiteCommand } from "@/components/shoot/shoot";
import { SiteField } from "@/components/shoot/site-field";
import { Viewer } from "@/components/viewer";
import { components, reel, styleFilms } from "@/lib/films";
import { absolute, jsonLd, pageMeta } from "@/lib/meta";
import { DESCRIPTION, REPO_URL, SITE_NAME, TAGLINE } from "@/lib/site";
import "@/components/shoot/shoot.css";

export const metadata = pageMeta({ title: `${SITE_NAME}: ${TAGLINE}`, description: DESCRIPTION, path: "/" });
const LD = jsonLd(
  { "@type": "WebSite", name: SITE_NAME, url: absolute("/"), description: DESCRIPTION },
  {
    "@type": "SoftwareApplication", name: SITE_NAME, url: absolute("/"), description: DESCRIPTION, image: absolute("/og.jpg"),
    applicationCategory: "DeveloperApplication", operatingSystem: "macOS, Linux", softwareRequirements: "Node.js 20 or newer, Google Chrome",
    license: "https://opensource.org/license/mit", downloadUrl: "https://www.npmjs.com/package/cineshot", sameAs: [REPO_URL], offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  },
);

const NUMERAL = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const FACTS = [
  ["Needs", "Node 20 or newer, and Google Chrome"],
  ["Uploads", "None. Every frame stays on your disk"],
  ["Drafts", "960 × 540, 30 fps. Five takes by default, or four if the page has no dark theme"],
  ["Final", "1920 × 1080, 60 fps, mp4"],
  ["Also runs", "In your own GitHub Actions; the films come back as the run's artifacts"],
  ["Preview", "When you type a public address above, our server reads that page’s title, share picture and icon, and caches them for up to a day"],
  ["Licence", "MIT"],
];

export default function Home() {
  const film = reel();
  // The reel opens on a light take: it sits in the page, and the dark takes are one press away.
  const takes = film ? [...film.takes].sort((a, b) => Number(a.stage === "dark") - Number(b.stage === "dark")) : [];
  const styles = styleFilms();
  const shown = styles.filter((s) => s.take && s.component);
  const total = components().reduce((n, c) => n + c.takes.length, 0);
  const h2 = "text-balance text-[1.375rem] font-medium leading-[1.2] tracking-[-0.02em] sm:text-2xl";
  const copy = "text-pretty text-sm leading-[1.6] text-quiet";

  return (
    <ShootProvider>
      <script type="application/ld+json" dangerouslySetInnerHTML={LD} />
      <section aria-labelledby="h1" className="wrap pt-8 sm:pt-12">
        <div className="grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <h1 id="h1" className="text-balance text-[1.625rem] font-medium leading-[1.12] tracking-[-0.03em] sm:text-[2.125rem]">Lights, <em className="serif">camera</em>, URL.</h1>
            <p className="mt-3 max-w-[46ch] text-pretty text-[15px] leading-[1.6] text-quiet">CineShot films a live page with a low camera and shallow focus. It shoots several takes, and you choose one.</p>
          </div>
          <SiteField />
        </div>
      </section>

      <section aria-labelledby="how">
        <h2 id="how" className="sr-only">How it works</h2>
        <Scrub />
      </section>

      {film && (
        <section aria-labelledby="saw" className="wrap mt-20 sm:mt-28">
          <div className="grid grid-cols-1 gap-x-12 gap-y-4 lg:grid-cols-2 lg:items-end">
            <h2 id="saw" className={h2}><Accent text="What the camera saw" word="saw" /></h2>
            <p className={`max-w-[54ch] ${copy}`}>
              CineShot shot this reel from a hand-written plan: real UI components on a tilted plane, a low camera, a thin band of focus. The names under it are its takes, the same film on other stages.
            </p>
          </div>
          <div className="mt-8"><Reel takes={takes} title={film.title} /></div>
        </section>
      )}

      <section aria-labelledby="styles" className="wrap mt-20 sm:mt-28">
        <div className="grid grid-cols-1 gap-x-12 gap-y-4 lg:grid-cols-2 lg:items-end">
          <h2 id="styles" className={h2}><Accent text={`${NUMERAL[styles.length] ?? styles.length} ways to dress the set`} word="dress" /></h2>
          <p className={`max-w-[54ch] ${copy}`}>
            A style is a stage and a camera. A run shoots five takes unless you ask for another mix with <code className="whitespace-nowrap font-mono text-[0.9em] text-ink">--styles studio,void</code>; add a number, as in <code className="whitespace-nowrap font-mono text-[0.9em] text-ink">void:2</code>, for another take in the same style.
          </p>
        </div>
        <Viewer items={shown.map((s) => ({ title: s.component!.title, take: s.take! }))}>
          <table className="rs-sheet mt-10">
            <thead>
              <tr className="slate text-faint">
                <th scope="col">Style</th>
                <th scope="col">Stage</th>
                <th scope="col">Camera</th>
                <th scope="col">What it does</th>
                <th scope="col"><span className="sr-only">A film in this style</span></th>
              </tr>
            </thead>
            <tbody>
              {styles.map((s) => (
                <tr key={s.style.name}>
                  <th scope="row" className="rs-sheet__name text-sm font-medium text-ink">{s.style.label}</th>
                  <td className="rs-sheet__meta rs-sheet__meta--stage slate text-faint">{s.style.stage === "dark" ? "Dark" : "Light"} stage</td>
                  <td className="rs-sheet__meta rs-sheet__meta--camera slate text-faint">{s.style.camera === "photo" ? "Long lens" : "Film camera"}</td>
                  <td className={`rs-sheet__blurb ${copy}`}>{s.style.blurb}</td>
                  <td className="rs-sheet__film">
                    {s.take && s.component ? (
                      <Film take={s.take} title={`${s.style.label} style: ${s.component.title}`} index={shown.indexOf(s)} caption={false} sizes="152px" />
                    ) : (
                      <div className="frame grid place-items-center !bg-raise"><span className="slate text-faint">No film yet</span></div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Viewer>
        {total > 0 && (
          <p className="mt-8">
            <Link href="/gallery/" className="group inline-flex min-h-11 items-center gap-2 text-sm text-ink">
              <span className="link">All {total} films in the gallery</span>
              <span className="transition-transform duration-200 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover:translate-x-0.5"><Arrow /></span>
            </Link>
          </p>
        )}
      </section>

      <section aria-labelledby="yours" className="wrap mt-20 sm:mt-28">
        <div className="border-t border-line grid grid-cols-1 gap-x-12 gap-y-8 pt-10 sm:pt-14 lg:grid-cols-2">
          <div>
            <h2 id="yours" className={`max-w-[16ch] ${h2}`}><Accent text="The set is your machine. Your films stay on it." word="stay" /></h2>
            <p className={`mt-4 max-w-[46ch] ${copy}`}>
              The browser, the frames and the encoder all run locally, so CineShot can film localhost and pages behind your VPN. There is no account, and no server of ours in the filming.
            </p>
            <SiteCommand className="mt-6 w-fit" />
            <p className="mt-2 flex flex-wrap gap-x-6 text-sm">
              <Link href="/docs/quick-start/" className="link inline-flex min-h-11 items-center">Quick start</Link>
              <Link href="/docs/github-workflow/" className="link inline-flex min-h-11 items-center">Set up the GitHub workflow</Link>
            </p>
          </div>
          <dl className="rs-facts text-sm leading-[1.6]">
            {FACTS.map(([k, v]) => <div key={k}><dt className="text-faint">{k}</dt><dd className="tabular-nums text-ink">{v}</dd></div>)}
          </dl>
        </div>
      </section>
    </ShootProvider>
  );
}
