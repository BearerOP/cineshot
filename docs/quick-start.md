# Quick start

CineShot films a web page the way a product film is shot: a low camera looking across the interface, a thin band of focus, hard cuts. You give it a URL. It shoots several short drafts in different styles, called takes, and you choose one to shoot again at full quality.

Everything runs on your own machine. Nothing is uploaded, and there is no hosted version.

## What you need

- **Node 20 or newer.** It has been run on Node 22 on macOS only. Linux, Windows and Node 20 are untested.
- **Google Chrome or Microsoft Edge.** With neither, CineShot offers to download Chromium (about 200 MB) the first time you film. In a script, where nobody is there to answer, run `npx cineshot install-browser` first.
- **ffmpeg.** Nothing to install: a copy comes with the package. If an `ffmpeg` is already on your PATH, that one is used.

Check the machine with:

```sh
npx cineshot doctor
```

On the machine this was written on it prints:

```text
✓ Node 22.13.0
✓ Chrome 159.0.8154.113
  It composites on the GPU.
✓ ffmpeg version 6.0 (the one that comes with cineshot)

Ready to shoot.
```

`npx cineshot` fetches the package from npm; `npm install -g cineshot` keeps it. To run it from a clone of the repository, use the workspace script, which takes the same arguments:

```sh
git clone https://github.com/BearerOP/cineshot && cd cineshot
pnpm install
pnpm cineshot doctor
pnpm cineshot https://example.com --stills
```

With pnpm, the install script that fetches ffmpeg must be allowed. The repository's `pnpm-workspace.yaml` already allows it. In a project of your own, run `pnpm approve-builds` if `doctor` says there is no ffmpeg.

## Film a page

```sh
npx cineshot https://your-site.com
```

This does four things:

1. **Looks at the page** and writes a plan: three to five things to look at, 10 to 14 seconds in all, with at most one press, and some typing if the page has a plain text field. See [the automatic plan](how-it-works.md#the-automatic-plan).
2. **Shoots five drafts**, two at a time: `studio`, `void`, `gallery`, `blueprint` and `studio:2`. A draft is 960x540 at 30 frames a second. A page with no dark theme gets four light takes instead: `studio`, `gallery`, `drafting` and `studio:2`.
3. **Writes a page to choose on**, `index.html`, with every take as a card that plays when you hover it.
4. **Serves that page** on `127.0.0.1` and opens it in your browser. The server stays up until you press Ctrl-C.

A bare domain works too (`cineshot example.com` is read as `https://example.com`), and so does `localhost:3000` (read as `http://`), a `file://` address, or the path of an `.html` file on disk.

## Look at stills first

Drafts take about a minute a take. Stills take seconds, and show the same cameras:

```sh
npx cineshot https://your-site.com --stills
```

Each take becomes one contact sheet: one picture from every shot, side by side. On example.com the five sheets took 59 seconds in all, with `--jobs 1`, on an Apple M1. With `--stills` no server is started; open `index.html` from the output folder, or the `.sheet.jpg` files directly.

Use stills to decide which styles suit the page, then shoot drafts of only those:

```sh
npx cineshot https://your-site.com --styles studio,gallery,studio:2
```

The six styles are described in [Styles](styles.md).

## Choose a take

On the served page, press **Choose this take** on a card, then **Shoot it**. A progress bar and a Stop button appear. When the shoot is done, the film plays at the top of the page, with a Download button and its path on disk.

Tick **Fine** before pressing Shoot it to draw every frame at 4K with motion blur. The next section says what that costs.

If the server is not running (you passed `--no-serve`, or you opened `index.html` from disk), the page shows a command to copy instead:

```sh
npx cineshot pick studio --out "/path/to/cineshot-out/your-site-com-1a2b3c"
```

To get the served page back later:

```sh
npx cineshot open "/path/to/cineshot-out/your-site-com-1a2b3c"
```

## Full quality and `--fine`

| Quality | Made by | Frame | Drawn at | Motion blur |
|---|---|---|---|---|
| Draft | the first run | 960x540, 30 fps | 960x540 | none |
| Final | `pick <take>`, or Shoot it | 1920x1080, 60 fps | 1920x1080 | none |
| Fine | `pick <take> --fine`, or Shoot it with Fine ticked | 1920x1080, 60 fps | 3840x2160, then scaled down | each frame is two sub-frames blended |

`--fine` does not give a 4K file. It gives a 1920x1080 file whose frames were drawn with four times the pixels and twice the frames, so edges are cleaner and movement is smoother.

Measured on an Apple M1 (8 cores, 8 GB) with other work running, on a 7.2 second film:

- final: 111 seconds to shoot, about 15 seconds for each second of film
- fine: 608 seconds, about 84 seconds for each second of film

More numbers are in [Limits](limits.md#how-long-it-takes).

## Where the files go

Everything goes into `./cineshot-out/<name>/`, or the folder you give with `--out`. For a URL, `<name>` is the host and six characters that identify the address, such as `example-com-104f44`.

```text
cineshot-out/example-com-104f44/
  index.html                       the page to choose on
  job.json                         the plan the takes were shot from
  takes/
    studio.mp4  studio.jpg         a draft and its poster frame
    studio.json                    the cameras that take used
    studio.sheet.jpg               the contact sheet, after --stills
    studio.work/still-01-02-1.png  single stills: scene 01, shot 02, first moment
  example-com-104f44-studio.mp4    the chosen take at full quality, and its .jpg poster
  example-com-104f44-studio-fine.mp4   the same with --fine
```

Two things to know about that folder:

- **Shooting a take again deletes its old draft, poster and contact sheet first**, whether the new run is drafts or stills. A `--stills` run of `studio` therefore removes the `studio` draft.
- **Takes you did not shoot again stay on the page.** The page lists every take that still has a film or a sheet in `takes/`. To drop one, delete its files there.

## Aim it

These flags go with a URL:

| Flag | What it does |
|---|---|
| `--select <css>` | Film only this part of the page. The page is scrolled so it sits in the middle. |
| `--hide <css,css>` | Hide these elements: a promo banner, a chat bubble. Cookie banners and well-known chat widgets are handled without it. |
| `--size <WxH>` | The page's viewport, from 320x240 to 3840x2160. Default 1280x800. |
| `--tier <live or still>` | How the page is filmed. `live`: it performs on the film's clock. `still`: one sharp picture a shot, and only the camera moves. Left out (or `auto`), CineShot looks at the page for a second and decides. See [Limits](limits.md#the-two-ways-a-page-is-filmed). |

These go with any run:

| Flag | What it does |
|---|---|
| `--styles <a,b:2>` | Which takes to shoot. `style:2` is the same style from other camera positions. `--takes` is another name for it. |
| `--dark`, `--light` | Only takes on that stage. With no `--styles`: every style on that stage and a second seed of the first. |
| `--seeds <n>` | 1 to 9: that many seeds of every style in the list. |
| `--stills` | Contact sheets only. |
| `--jobs <n>` | 1 to 16: takes shot at once. Default 2. |
| `--out <dir>` | Where the takes go. |
| `--no-serve` | Write the page and stop. |
| `--serve` | Serve the page even when the output is not a terminal. |
| `--no-open` | Do not open the browser. |
| `--port <n>` | 1024 to 65535, or 0 for any free port (the default). |

The server is not started when the output is not a terminal, when `CI` is set, or with `--stills`. A script or a CI job therefore never waits on it.

## Change what the film shows

The automatic plan is a starting point. To change what is looked at, for how long, or what is pressed, write the plan to a file, edit it, and film the file:

```sh
npx cineshot plan https://your-site.com --out site.plan.json
npx cineshot site.plan.json --stills
```

[The plan format](plan-format.md) has every field and a worked example.

## All the commands

```text
cineshot <url | page.html | plan.json | plan.mjs> [options]   draft takes, then the page to choose on
cineshot open [dir] [--no-open] [--port n]          serve the page for takes shot earlier
cineshot pick <take> [--fine] [--out dir]           the chosen take at full quality
cineshot plan <url> [--out plan.json]               write the plan, to edit by hand
cineshot shoot <film.json> [--draft|--final|--fine] [--stills] [--out film.mp4]
cineshot styles [--json]                            list the styles
cineshot doctor                                     check Node, the browser and ffmpeg
cineshot install-browser                            download Chromium, for a machine with no Chrome or Edge
cineshot --help, cineshot --version
```

`pick` reads `job.json` in the folder given with `--out` (the current folder if you give none), so it shoots the plan the drafts came from.

Exit codes: 0 done, 1 something failed, 2 the command line was wrong, 130 stopped with Ctrl-C. Ctrl-C once stops cleanly and leaves no half-made files; twice leaves at once.

If a run fails, the message names the cause: `no such site: … does not resolve`, `nothing on the page matches #pricing`, `… answered with a Cloudflare challenge`. What to do about each is in [Limits](limits.md).
