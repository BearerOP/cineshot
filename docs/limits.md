# Limits

What CineShot cannot do, what it does badly, and what has not been tested. Read this before promising anyone a film.

## What has been tested

- **One machine.** Everything was run on an Apple M1 (8 cores, 8 GB), macOS, Node 22, Chrome 159. The smoke workflow also passes on a Linux GitHub runner with no GPU, where a draft film is about 30 times slower (116 seconds for each second of film). Windows and Node 20 are untested.
- **GitHub Actions: never run.** See [GitHub workflow](github-workflow.md).
- **About 40 public pages as stills**, looked at one by one. Five draft films from public pages. No full-quality film of a public page.

## The two ways a page is filmed

A page given by URL is filmed in one of two ways. CineShot decides by looking at the page for a second; `--tier live` or `--tier still` decides for it.

| | Live | Still |
|---|---|---|
| The page | performs on the film's clock: hovers, presses and typing happen | does not move: each shot is one sharp picture |
| The camera, focus and light | move | move |
| The plan's actions | happen | are skipped |
| Chosen when | the page holds still while its clock is held | the page moves by itself, moves on a clock that cannot be held, or throws when stepped |

On the chooser page a take filmed as stills is marked "page held still". The run prints `as stills of the page` beside it.

Pages that came out as stills in testing: stripe.com, bbc.com, spiegel.de, ikea.com, bruno-simon.com and a three.js demo. Pages that came out live include linear.app, vercel.com, react.dev, wikipedia.org, framer.com, github.com/login, theguardian.com and excalidraw.com. Sites change; yours may differ.

Weak spots in the test:

- **Any motion at all sends a page to stills**, including a small ambient one. If the stills film is not what you want, try `--tier live`.
- **Motion slower than one second is missed.** A hero carousel that changes every five seconds is filmed live, and can change slide between two shots.

## Pages it cannot film

- **Pages behind a bot check.** CineShot uses an ordinary headless Chrome and says so in its user agent. It makes no attempt to look like a person. A site that turns automated browsers away ends the run with a message such as `tesla.com answered with an access-denied page from the site's edge (Akamai) (HTTP 403)` or `… answered with a Cloudflare challenge`. A challenge is given 5 seconds to clear by itself first. Detection was seen for real on one site (Akamai) and tested on made-up pages for Cloudflare; the checks for other vendors are written from their markup and unproven.
- **Pages that need a sign-in.** There is no way to give cookies or a session. You get the sign-in page. Film a local build or a preview deployment that needs none.
- **Sites that limit repeated loads.** A URL is loaded twice to plan it and once for every take. A site may answer the later loads with HTTP 429 or 503. CineShot waits and tries once more, then fails with a hint. Use `--jobs 1`, fewer styles, or write the plan to a file once and film the file.
- **Content inside an iframe or a closed shadow root.** The planner cannot name anything in there. For Storybook, give the story's own `iframe.html` address, not the manager's; otherwise the film is of Storybook's toolbar. (The `iframe.html` address was shot once, as contact sheets only.)
- **Native apps, desktop windows, anything that is not a web page.**
- **A PDF** is filmed as the browser's PDF viewer, with a warning.

## Things on the page it handles badly

- **Promo modals and announcement overlays.** Cookie banners and well-known chat widgets are dealt with. A site's own modal is not, and can end up as the subject of the film. Hide it with `--hide`.
- **Cookie banners, partly.** Pressing accept was seen to work on two sites. On a third the banner was hidden and not pressed. Accept buttons in languages other than English are untested.
- **Chat bubbles the site built itself** are not recognised.
- **Links do nothing.** A click on a link that leads to another page is stopped, including links handled by a client-side router. The link shows its pressed state and nothing else. A film cannot follow a user from one page to the next. To film a second page, give its address.
- **Forms do not submit.**
- **Pages that change between loads** (news front pages). Selectors found while planning may match nothing when filming. The beat falls back to the rectangle that was measured, and the close-up is weaker.
- **Long intros and loaders.** "Loaded" is a guess: at most 6 seconds for requests to stop and 3 for the picture to stop changing. A longer intro can be caught in the film.
- **Dark pages on the `void` stage come out dim.**
- **Sites whose dark theme is a button or a class.** Dark takes ask through the browser's colour scheme only. See [Styles](styles.md#light-pages-and-dark-pages).

## What the automatic plan gets wrong

- **The subject is a guess.** It was right on component demos and dashboards. On landing pages it usually picks the whole viewport.
- **It types into the first plain text field it finds**, including the username field of a real sign-in form. It types a placeholder name and submits nothing. Edit the plan if you do not want that.
- **It presses at most one thing**, and often nothing. The page's best moment is usually something the planner did not find. Write the plan to a file and add the action yourself: [the plan format](plan-format.md#a-worked-example).
- **What it pressed stays pressed** for the rest of the film.
- **Its selectors can be long and brittle** on pages with generated class names. They are checked on a second load, not across deploys.
- **A subject in a hidden or sticky bar** can give an empty shot. Look at the stills.
- **The full-quality take plans the page again** unless it is shot from the same folder as the drafts. `pick` and the chooser page use the folder's `job.json`, so they are safe. The GitHub workflow's second run is not.

## The picture

- **One flat plane.** There is no real depth. A modal does not stand above the page behind it. The blur depends only on how far up the frame a thing is.
- **No cursor.** The pointer is never drawn. A film cannot show where to click; a press reads only through the control's own pressed state.
- **16:9 only.** A plan can set another frame size, and nothing else has been shot or checked.
- **No 4K file.** `--fine` draws at 3840x2160 and delivers 1920x1080.
- **No title card at the start, no logo, no captions, no callouts.** The film ends on one line of type and a quieter second line.
- **Stills are 960x540** from a URL or a plan. They are for choosing, not for publishing. Larger ones need `cineshot shoot <take>.json --stills`.
- **Text smaller than about 24 px tall in the frame is hard to read at 1080p.**

## Sound

- **Only the Web Audio API is recorded.** Sound the page makes through an `AudioContext` lands in the film, in time.
- **`<audio>` and `<video>` elements and `new Audio()` are not recorded.** On a live page they are also paused.
- **Most films are silent.** Most pages make no sound. The file still has an audio track, with silence on it.
- **No music, narration or added effects.** Add them in an editor.
- **A scene joined part-way** (`from`) loses sound from an audio context the page made before the join.

## How long it takes

All on the one Apple M1, which was running other work at the time. Treat them as rough.

| What | Film | Time |
|---|---|---|
| Plan a local file | | 7 s |
| Plan a public page | | 50 to 75 s |
| Stills, 2 takes, a public page, planning included | | 20 to 65 s |
| Stills, 5 takes, example.com, `--jobs 1`, planning included | | 59 s |
| Stills, 2 takes, from a plan file | | 13 s |
| One draft take (960x540, 30 fps), demo page | 15.6 s | 59 s |
| One draft take, linear.app | 17.2 s | 83 s shooting, 115 s in all |
| Final (1920x1080, 60 fps), demo page | 7.2 s | 111 s |
| Final, demo page | 15.6 s | 289 s |
| Fine (drawn at 4K), demo page | 7.2 s | 608 s |

As rates: a draft takes 4 to 5 seconds for each second of film, final 15 to 19, fine about 84. Fine is about 5.5 times final.

Time grows with the film's length, not with how much happens in it. A still-tier film is faster than a live one, because the page is photographed once a shot and not once a frame.

On a machine with no GPU, expect several times longer. The only figure: stills that take 6 to 7 seconds on the M1's GPU took 45 to 50 seconds drawn on its CPU.

Progress is reported once for each quarter of a second of film, so a short full-quality shoot can sit at one figure for a while. The elapsed clock beside it shows it is alive.

## Known faults

- **The automatic move to CPU drawing on a machine with no GPU is unproven.** It was only exercised by forcing flags on a machine that has a GPU. If close shots show a missing slab or mirrored rows, that is this.
- **Two runs of one plan have differed slightly in file size.** The cause is unknown.
- **A looping animation's starting point is not controlled.** It keeps the phase it reached while the page loaded.
- **Opening the browser automatically** (`open`, `xdg-open`, `start`) was never exercised in testing; every test passed `--no-open`.
- **The Fine checkbox on the chooser page** was tested with a stand-in for the shoot. `pick --fine` from the command line was run for real.
- **Filming with Microsoft Edge** was never tried on a real Edge, only that it is looked for after Chrome. Playwright's Chromium was tried on macOS, with Chrome hidden from it.
- **`cineshot doctor`'s message for a missing ffmpeg** was never seen for real.
- **Safari and Firefox** were not tried for the chooser page.
