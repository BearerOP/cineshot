# CineShot

Cinematic films of live UI. Point it at a URL; it films the page with a low camera and a thin band of focus, shoots several takes in different styles, and you choose one.

[![A frame from the reel: a code diff filmed close and oblique on the dark stage](web/public/films/reel/void.jpg)](web/public/films/reel/void.mp4)

The picture is a frame of [`web/public/films/reel/void.mp4`](web/public/films/reel/void.mp4), a draft at 960x540. The other films are in [`web/public/films`](web/public/films).

It runs on your own machine, or in a workflow in your own GitHub account. There is no hosted rendering and nothing is uploaded.

## Quick start

```sh
npx cineshot https://your-site.com
```

The package is [`cineshot` on npm](https://www.npmjs.com/package/cineshot). To work on it, or to run it from a clone, the workspace script takes the same arguments:

```sh
pnpm install
pnpm cineshot doctor                              # Node, a browser, ffmpeg
pnpm cineshot https://your-site.com --stills      # contact sheets, in seconds
pnpm cineshot https://your-site.com               # draft takes, then a page to choose on
```

It needs Node 20 or newer and Google Chrome or Microsoft Edge; with neither, it offers to download Chromium. ffmpeg comes with it. It has been run on macOS and on Linux (a GitHub runner, where films are far slower: see the GitHub workflow page) with Node 22.

What happens:

1. CineShot looks at the page and writes a plan: three to five things to look at, 10 to 14 seconds.
2. It shoots five drafts at 960x540: `studio`, `void`, `gallery`, `blueprint`, `studio:2`.
3. It serves a page on `127.0.0.1` with the drafts side by side.
4. You press **Choose this take**, then **Shoot it**. That take is shot again at 1920x1080 and 60 fps.

Everything lands in `./cineshot-out/<name>/`.

## Takes

A plan says what happens on the page and what to look at. A style decides where the camera stands, which stage the page lies on, and how the film opens. One plan, filmed by several styles, gives several takes of the same performance.

| Style | Stage | Look |
|---|---|---|
| `studio` | light | A white slab on warm grey, low oblique close-ups, hard cuts |
| `void` | dark | The page's dark theme in a black void, under a pool of light |
| `gallery` | light | A photographer's long lens, a level page, slow pushes |
| `noir` | dark | The long lens on the black stage |
| `blueprint` | dark | Opens on the page's wireframe drawing itself, then cuts in close |
| `drafting` | light | The same opening on the light stage |

`studio:2` is the same style from other camera positions. Camera style is a matter of taste, which is why you get several and choose.

## How it is made

No screen is recorded. The page performs flat, in headless Chrome, on a clock CineShot owns: timers, animation frames, CSS animations and random numbers all advance only when a frame is stepped. Each frame, the visible part of the page is photographed at the magnification the shot needs and laid on a tilted plane in a second page, which adds the blur and the light and is photographed in turn. ffmpeg encodes the frames. No frame is dropped, however slow the machine.

## Docs

- [Quick start](docs/quick-start.md): requirements, commands, flags, where files go
- [Styles](docs/styles.md): the six styles, seeds, light and dark pages
- [The plan format](docs/plan-format.md): every field, with a worked example
- [GitHub workflow](docs/github-workflow.md): filming on a runner in your own account
- [How it works](docs/how-it-works.md): the two passes, the clock, the camera, live and still pages
- [Limits](docs/limits.md): what it cannot film, measured times, known faults

## What it does not do

It does not film pages behind a sign-in or a bot check. It does not follow links from one page to another. It draws no cursor. It records only sound made through the Web Audio API. Pages that move by themselves are filmed as still pictures under a moving camera. Full quality takes about 15 to 19 seconds for each second of film on an Apple M1. The workflow template has not been run on GitHub yet; on a runner, with no GPU, films are far slower. [Limits](docs/limits.md) has the full list.

## This repository

| Path | What it is |
|---|---|
| `packages/cineshot` | The package: the CLI and the engine |
| `packages/cineshot/skill` | A Claude Code skill, so "film this page" works in your repository |
| `templates/cineshot.yml` | The GitHub Actions workflow to copy |
| `docs` | The documentation, also rendered by the site |
| `web` | The site: home, gallery, docs |
| `showcase` | Twelve components filmed from a site's source, and the reel |

[CONTRIBUTING.md](CONTRIBUTING.md) says how to run the tests and add a style.

## As a library

```js
import { autoplan, takes, pick } from "cineshot";

const plan = await autoplan({ url: "https://example.com" });
await takes(plan, { outDir: "out", takes: ["studio", "void"], stills: true });
await pick(plan, "studio", { outDir: "out" });
```

## Credits

The look and the wireframe reveal are adapted from two MIT-licensed skills: `cinematic-shot` by Yiwei Ho and `ui-wireframe-reveal` by Will Phan. The code is this project's own. See [NOTICE.md](NOTICE.md).

## Licence

MIT. See [LICENSE](LICENSE).
