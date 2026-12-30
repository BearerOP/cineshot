# cineshot

Cinematic films of live UI. Point it at a URL; it films the page with a low camera and a thin band of focus, shoots several takes in different styles, and you choose one.

Everything is rendered on your own machine. Nothing is uploaded.

```sh
npx cineshot https://your-site.com --stills    # contact sheets of every take, in seconds
npx cineshot https://your-site.com             # draft takes, then a page to choose on
```

Needs Node 20 or newer and Google Chrome or Microsoft Edge. With neither, it offers to download Chromium (in a script: `npx cineshot install-browser`). ffmpeg comes with the package: an `ffmpeg` on your PATH is used when there is one, otherwise the binary that the `ffmpeg-static` dependency downloads at install time (a GPL-3.0-or-later build, run as a separate program). With pnpm, allow that download with `pnpm approve-builds`. `npx cineshot doctor` checks all three. Run on macOS and on a Linux GitHub runner (far slower there, with no GPU) with Node 22.

## What you get

1. A plan written from the page: three to five things to look at, 10 to 14 seconds.
2. Five drafts at 960x540 in `./cineshot-out/<name>/takes/`: `studio`, `void`, `gallery`, `blueprint`, `studio:2`.
3. A page on `127.0.0.1` with the drafts side by side. Choose one and it is shot again at 1920x1080 and 60 fps.

## Commands

```text
cineshot <url | page.html | plan.json | plan.mjs> [options]   draft takes, then the page to choose on
cineshot open [dir]                                 serve the page for takes shot earlier
cineshot pick <take> [--fine] [--out dir]           the chosen take at full quality
cineshot plan <url> [--out plan.json]               write the plan, to edit by hand
cineshot shoot <film.json> [--draft|--final|--fine] [--stills] [--out film.mp4]
cineshot styles                                     the six styles
cineshot doctor                                     check Node, the browser and ffmpeg
cineshot install-browser                            download Chromium, for a machine with no Chrome or Edge
```

| Flag | Meaning |
|---|---|
| `--styles studio,void:2` | The takes to shoot. `style:2` is another seed: the same style from other camera positions. |
| `--dark`, `--light` | Only takes on that stage. |
| `--seeds 3` | Seeds 1 to 3 of every style in the list. |
| `--stills` | Contact sheets only. |
| `--jobs 2` | Takes shot at once. |
| `--out dir` | Where the takes go. |
| `--select "#pricing"` | Film this part of the page. URL only. |
| `--hide ".promo,.chat"` | Hide these. URL only. |
| `--size 1280x800` | The page's viewport. URL only. |
| `--tier live` or `still` | Let the page perform, or film it as still pictures under a moving camera. Left out, CineShot looks and decides. URL only. |
| `--no-serve`, `--serve`, `--no-open`, `--port n` | The page to choose on. |
| `--fine` | With `pick`: draw at 3840x2160 with motion blur, deliver 1920x1080. About 5 times slower. |

Exit codes: 0 done, 1 failed, 2 wrong command line, 130 stopped with Ctrl-C.

## Change the film

```sh
npx cineshot plan https://your-site.com --out site.plan.json
# edit beats and actions
npx cineshot site.plan.json --stills
```

A plan lists beats (what to look at, how long, how close) and actions (move, click, type, at set times). Styles choose the cameras.

## As a library

```js
import { autoplan, takes, pick } from "cineshot";

const plan = await autoplan({ url: "https://example.com" });
await takes(plan, { outDir: "out", takes: ["studio", "void"], stills: true });
await pick(plan, "studio", { outDir: "out" });
```

Exports: `shoot`, `launch`, `compositing`, `QUALITY`, `FFMPEG`, `direct`, `length`, `STYLES`, `takes`, `pick`, `chooser`, `roll`, `defaultTakes`, `saveJob`, `loadJob`, `DEFAULT_TAKES`, `serve`, `autoplan`, `loadPage`, `CONTEXT`.

## Limits

- No pages behind a sign-in or a bot check. No following links to another page.
- No cursor is drawn. Only sound made through the Web Audio API is recorded.
- A page that moves by itself is filmed as still pictures; only the camera moves.
- Full quality takes about 15 to 19 seconds for each second of film on an Apple M1.
- On a machine with no GPU the browser draws on the CPU. It works, and is far slower: on a GitHub runner a draft took about 116 seconds for each second of film, against about 4 on an Apple M1.

The full documentation is at https://cineshot.bearerop.in/docs/ and in the repository, https://github.com/BearerOP/cineshot/tree/main/docs: quick start, styles, the plan format, a GitHub Actions workflow, how it works, and limits. The package also carries a Claude Code skill in its `skill` folder (`node_modules/cineshot/skill` once installed); copy that folder to `.claude/skills/cineshot` in a project.

## Credits

The look and the wireframe reveal are adapted from two MIT-licensed skills: `cinematic-shot` by Yiwei Ho and `ui-wireframe-reveal` by Will Phan. See `NOTICE.md`.

MIT licence.
