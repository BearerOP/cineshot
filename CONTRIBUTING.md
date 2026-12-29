# Contributing

## Layout

A pnpm workspace. Node 22, ES modules, no build step for the package.

| Path | What it is |
|---|---|
| `packages/cineshot/src/cli.mjs` | The `cineshot` command: arguments, progress, exit codes |
| `packages/cineshot/src/takes.mjs` | Several takes of one plan, the chosen one at full quality, the page to choose on |
| `packages/cineshot/src/serve.mjs` | The local server behind that page |
| `packages/cineshot/src/direct.mjs` | The styles: plan in, film (cameras for one take) out |
| `packages/cineshot/src/shoot.mjs` | Shoots one film: the stage, the clock, the captures, ffmpeg |
| `packages/cineshot/src/url/load.mjs` | Loading a page we did not write: consent, hides, bot checks |
| `packages/cineshot/src/url/scan.mjs`, `autoplan.mjs` | Looking at a page and writing its plan |
| `packages/cineshot/src/browser/` | What runs in the compositor page: `lens.js` (camera, blur, light), `reveal.js` and `reveal-scan.js` (the wireframe reveal), `comp.html` |
| `packages/cineshot/assets/fonts` | Fonts the compositor serves |
| `packages/cineshot/test/` | Unit tests, the demo page and the smoke script |
| `packages/cineshot/skill/` | The Claude Code skill |
| `templates/cineshot.yml` | The GitHub Actions workflow people copy |
| `.github/workflows/smoke.yml` | This repository's own CI |
| `docs/` | The documentation. `web/` renders these files, so a change here changes the site |
| `web/` | The site (Next.js, static export). Films in `web/public/films` |
| `api/preview.mjs` | The site's one server function: reads the title and share picture of the page typed on the home page |
| `showcase/` | Components filmed from a site's source, with their plans. Needs that site's folder; see `showcase/README.md` |

## Set up

```sh
pnpm install
pnpm cineshot doctor
```

`pnpm cineshot <args>` runs the CLI from source. Chrome must be installed, or run `pnpm --filter cineshot exec playwright-core install chromium`.

## Tests

```sh
pnpm test
```

This runs every `packages/*/test/*.test.mjs` with Node's test runner. It needs Node 21 or newer for the glob. On an Apple M1: 43 tests, about 75 seconds. Several start a browser. None use the network: pages are served by `test/url-fixtures.mjs` on `127.0.0.1`.

| File | Covers |
|---|---|
| `cli-args.test.mjs` | Argument parsing and its error messages |
| `cli-serve.test.mjs` | The chooser's server: what it refuses, what it serves, a shoot started from the page |
| `url-load.test.mjs` | `loadPage`: consent, lazy images, videos, errors, bot checks |
| `url-shoot.test.mjs` | Live scenes: missing targets, the still tier, scrolled pages, capture sizes |
| `autoplan-plan.test.mjs` | The planner: a press that is kept, a form that is never submitted, dark detection |

One file: `node --test packages/cineshot/test/cli-args.test.mjs`.

## The smoke script

Films the demo page end to end through the CLI and checks what came out.

```sh
node packages/cineshot/test/smoke.mjs --out /tmp/cineshot-smoke
```

It runs three steps and exits non-zero if any fails:

1. Stills of `test/demo/index.html` from its address alone, one run for each style in `--styles` (default `studio,void`).
2. One draft of a hand-written 7.2 second plan in which the button is pressed. It checks the size, the length, h264 video, aac audio and the poster.
3. The render check: the same stills from the browser as it starts and from one forced to draw through GL on the CPU. They must match (SSIM 0.985 or better). This is what catches Chrome's software compositor drawing the tilted plane wrongly.

Flags: `--out <dir>`, `--styles a,b`, `--take <take>`, `--stills-only`, `--no-render-check`. On an Apple M1 the whole script takes about a minute and a half.

It writes `<out>/smoke.json`, and the films and sheets beside it. **Open a contact sheet and look at it.** The script checks that files exist and have the right shape; it cannot see a bad picture, apart from the one fault step 3 looks for.

## Before you send a change

- `pnpm test` passes.
- The smoke script passes, and you looked at a sheet.
- If you touched `shoot.mjs`, `direct.mjs` or anything in `browser/`: shoot stills of the demo page in every style and look at all six sheets.
  ```sh
  pnpm cineshot packages/cineshot/test/demo/index.html --stills --styles studio,void,gallery,noir,blueprint,drafting --out /tmp/cineshot-check
  ```
- If you touched `url/`: shoot stills of two or three real pages of different kinds, and say which in the pull request.
- If you changed a flag, a plan field or a message: update `docs/`, the usage text in `cli.mjs`, `packages/cineshot/README.md` and `packages/cineshot/skill/`. Then `pnpm --filter web build`.
- Say what you verified and what you did not.

Keep scratch output out of the repository. `cineshot-out`, `*.work`, `dist` and `out` are ignored by git.

## Code style

Match the file you are in: compact, few abstractions, long lines are fine. Comments say why, not what. No new dependency without a reason given in the pull request; the package has two (`playwright-core`, `ffmpeg-static`).

Keep every exported name and signature working. Add, do not rename.

Two rules that are easy to break:

- **Nothing between the picture canvases and the plane's 3D transform** in `browser/lens.js`: no clipping wrapper, no `border-radius`, `mask-image` or `filter` on the canvases. Chrome then redraws them at the plane's coarse scale and every close-up goes soft. See "The Chrome sharpness trap" in `docs/how-it-works.md`.
- **No randomness and no real clock in a style.** Draw every number from the seeded generator passed in, or a take stops being the same film on every run.

## Adding a style

A style is one entry in `STYLES` in `packages/cineshot/src/direct.mjs`:

```js
dusk: {
  label: "Dusk",                      // the card's title on the page to choose on
  blurb: "One sentence a person reads when choosing.",
  stage: "dark",                      // "light" or "dark"
  camera: "film",                     // "film" (filmCamera) or "photo" (photoCamera)
  steeper: 6,                         // optional: degrees added to every close shot's pitch
  reveal: true,                       // optional: open on the wireframe reveal
},
```

The name must be lower-case letters only: the chooser's server refuses anything else.

That is enough for `--styles dusk`, `cineshot styles`, `--dark` and the site's list of styles, which `web/scripts/sync.mjs` copies from `STYLES` at build time.

For a camera that is neither of the two:

1. Write a function beside `filmCamera` and `photoCamera` that returns the same `cam` fields: `pitch`, `roll`, `yaw`, `camroll`, `P`, `push`, `turn`, `drift` (or `toward` and `travel`), `anchor`, `fill`, `ease`. `pitch` and `anchor` must be there, because another seed shifts them.
2. Choose it in `shotsFor`, which today only tests `style.camera === "photo"`.
3. Draw every random number from the generator `r` passed in, never from `Math.random()`.

Then:

1. Shoot stills of it, seeds 1 to 3, on the demo page and on two real pages. Look at every sheet against the checklist in `packages/cineshot/skill/SKILL.md`.
   ```sh
   pnpm cineshot packages/cineshot/test/demo/index.html --stills --styles dusk --seeds 3 --out /tmp/dusk
   ```
2. Shoot one draft and watch it: a camera that looks right in stills can move wrongly.
3. Decide whether it joins the default takes (`DEFAULT_TAKES` in `takes.mjs`). Most styles should not: five drafts is already a few minutes.
4. Add it to `docs/styles.md`, the two READMEs and the skill's table.
5. For the site's gallery to show it, a film of it must be in `web/public/films/manifest.json`; `showcase/films.mjs` writes those.

A seed needs no code. `dusk:2` works as soon as the style exists.

## Docs

`docs/*.md` are read by the site at build time. Start each file with a `# Title`. Link between them as `styles.md` or `styles.md#seeds`; the site rewrites those. Every statement should be something you ran or read in the code. Say what is unverified.

```sh
pnpm --filter web build      # writes web/out; the docs are at web/out/docs/<name>/index.html
```
