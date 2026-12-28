# GitHub workflow

CineShot has no hosted rendering. If you do not want to film on your own machine, film on a GitHub Actions runner in your own account. The repository has a workflow file for that: `templates/cineshot.yml`.

**Read this first.** Two things are not true yet:

- **The template itself has never run on GitHub.** Its script was run on a Mac against a local page and against a stand-in for `npx`; the file passes `actionlint`. The project's own smoke workflow, which has the same font, browser and flag steps, does run on `ubuntu-latest` and passes (first run 2026-12-28).
- **The package is not on npm.** The workflow installs `cineshot@latest` from npm, so it fails at its first step until the package is published.

## Why it runs in your account

- **The page stays yours.** A preview deployment, a staging site or a page behind your own network rules is loaded by a runner you control. No third party sees the address or the pictures.
- **Rendering is slow and costs compute.** One take at full quality draws 60 frames for each second of film in a browser. A hosted service would have to queue, limit or charge for that. A runner in your account uses your own minutes: free on public repositories, and from your plan's allowance on private ones.
- **Nothing to trust.** The workflow asks for `contents: read` and nothing else. It reads nothing from your repository and writes nothing to it. It needs no secrets.

## Set it up

1. Copy `templates/cineshot.yml` from the CineShot repository to `.github/workflows/cineshot.yml` in any repository of yours.
2. Commit and push it.

That is all. The workflow does not check out your repository; it only needs to live in one.

## Run it

In the browser: **Actions → CineShot → Run workflow**, fill in the URL, and run.

From the command line, with the GitHub CLI:

```sh
gh workflow run cineshot.yml -f url=https://example.com -f styles=studio,void
```

| Input | Required | Meaning |
|---|---|---|
| `url` | yes | The page to film. It must start with `http://` or `https://`, and the runner must be able to reach it: a `localhost` address will not work. |
| `select` | no | A CSS selector: film only this part of the page. |
| `styles` | no | The takes to shoot, such as `studio,void,gallery,studio:2`. Empty: the default set. |
| `hide` | no | CSS selectors to hide, separated by commas. |
| `final_take` | no | Shoot this one take at full quality instead of drafts, such as `void` or `studio:2`. |

## What the run does

1. Installs Node 22 and the package.
2. Installs fonts (`fonts-noto-core`, `fonts-noto-cjk`, `fonts-noto-color-emoji`, `fonts-liberation`). A runner has few fonts, and text in a script it has no font for is drawn as empty boxes.
3. Installs Playwright's Chromium and its system libraries, for when the runner has no Chrome.
4. Runs `cineshot doctor`.
5. Films. Without `final_take`, this is the same as running the CLI on your machine with `--no-serve --no-open --jobs 2`: draft takes and the page to choose on.
6. Writes a summary of the files with their sizes, and uploads the output folder as an artifact.

## Where the films are

At the bottom of the run's page, under **Artifacts**, there is one zip named `cineshot-<run number>`. Download it, unzip it, and open `index.html`. It holds:

- `index.html`: the takes side by side. Opened from disk, it plays the drafts and shows a command for the take you choose; it cannot start a shoot.
- `takes/`: the drafts (`.mp4`), their posters and the cameras each used.
- `job.json`: the plan the takes were shot from.

The artifact is kept for 7 days. Download what you want to keep.

Or fetch it with the GitHub CLI:

```sh
gh run download <run id> --dir cineshot-out
```

## The full-quality take

When you have chosen, run the workflow again with the same inputs and `final_take` set to the take's name. That run's artifact is named `cineshot-<run number>-final` and holds `<name>-<take>.mp4` at 1920x1080 and 60 fps.

Two things to know:

- **The page is planned again.** The second run does not have the first run's `job.json`. It looks at the page afresh, so the full-quality film matches the draft you chose only if the planner writes the same plan. On a page that changes between loads, it may not. To be certain, download the first run's artifact and run `npx cineshot pick <take> --out <the unzipped folder>` on your own machine.
- **`--fine` is not offered.** The template shoots at final quality only.

## How long it takes

A long time. A runner has no GPU, so Chrome draws through GL on the CPU, and the blur behind the camera's focus is the expensive part.

Measured on `ubuntu-latest` (4 cores, 16 GB) on 2026-12-28, filming the project's demo page:

| What | Time |
|---|---|
| Stills of one take (a contact sheet) | 26 to 28 seconds |
| One draft take, a 7.2 second film at 960x540 and 30 fps | 838 seconds: about 116 seconds for each second of film |

The same draft takes about 28 seconds on an Apple M1 with its GPU. So on a runner, stills are practical and films are not quick: one draft take of a 15 second film needs about half an hour, and the job's timeout is 60 minutes. Ask for one style at a time, or use the runner for stills and film on your own machine. A full-quality take has not been timed on a runner; expect it not to fit in one job.

## Why the workflow sets Chrome flags

A machine with no GPU can leave Chrome compositing in plain software. In that mode Chrome draws CineShot's tilted page wrongly: on close shots the slab goes missing and rows come back mirrored. The file still has the right size and length, so nothing else notices.

CineShot asks the browser how it composites when it starts. If the answer is plain software, it starts the browser again with `--use-angle=swiftshader --enable-unsafe-swiftshader`, which draws through GL on the CPU and gets the picture right. The workflow sets those two flags up front in `CINESHOT_CHROME_ARGS` to save the second start.

`--enable-unsafe-swiftshader` is named that by Chromium because the software GL path is not meant for untrusted pages. Here it runs on a throwaway runner that holds no secrets. Keep that in mind before copying the flags to a machine that matters.

This switch has only been exercised by forcing the flags on a Mac. It has not been seen to happen by itself on a machine without a GPU. Look at the close shots in your first artifact.

## Film every preview deployment

The template has a commented-out variant. Uncomment `deployment_status:` under `on:` and the `if:` line under `jobs.film`, and the workflow runs whenever your host (Vercel, Netlify, Cloudflare Pages, Render) reports a successful preview deployment, filming the address the host reported. For a host that does not report deployments, use `pull_request:` and set `PREVIEW_URL` from the pull request's number.

This variant is untested.

## What keeps the inputs safe

Every input reaches the script as an environment variable, never as text pasted into the shell, and is passed on as one quoted argument with the URL after `--`. A URL or selector that contains quotes, backticks or `$(…)` stays a string. This was checked by running the script with such inputs against a stand-in for `npx`: each arrived as one argument and nothing ran.

The actions are pinned to major versions (`actions/setup-node@v7`, `actions/upload-artifact@v7`). GitHub recommends pinning to a full commit SHA; change the two lines if your policy needs that. Pin the package too (`CINESHOT_PACKAGE: cineshot@0.1.0`) if you want the same film from the same inputs later.
