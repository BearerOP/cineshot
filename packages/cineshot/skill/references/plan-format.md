# The plan format

A plan says what happens on the page and what to look at. It does not say where the camera stands: each style decides that for itself, differently for each take. One plan gives every take.

You rarely write a plan from nothing. Let CineShot write one from the page, then edit it:

```sh
npx cineshot plan https://your-site.com --out site.plan.json
npx cineshot site.plan.json --stills
```

A plan is a `.json` file, or a `.mjs` module whose default export is the plan. A module can also carry two functions (see [the hooks](#the-hooks)). The `job.json` that every output folder holds is accepted as a plan too.

The flags `--select`, `--hide`, `--size` and `--tier` only go with a URL. With a plan file they are an error, because the plan says those things itself (`select`, `hide`, `ui`, `still`).

## A worked example

The cineshot repository has a small demo page, `packages/cineshot/test/demo/index.html`: a heading, a card with three rows, a chip that says Draft, and a Publish button. Pressing the button turns it green and the chip to Live.

```sh
npx cineshot plan packages/cineshot/test/demo/index.html --out demo.plan.json
```

This is what it wrote (7 seconds on an Apple M1), with the `auto` block left out:

```json
{
  "name": "demo-40bea7",
  "key": "40bea7280f",
  "title": "Release notes · CineShot demo",
  "line": "CineShot demo",
  "sub": "",
  "live": true,
  "select": null,
  "hide": [],
  "ui": { "w": 1280, "h": 800 },
  "themes": ["light", "dark"],
  "scene": {
    "url": "file:///…/packages/cineshot/test/demo/index.html",
    "beats": [
      { "len": 3.4, "on": "#publish", "at": { "x": 765, "y": 526, "w": 132, "h": 44 }, "scale": "xmacro", "still": 0.8 },
      { "len": 3.2, "on": "#card", "at": { "x": 360, "y": 313, "w": 560, "h": 278 }, "scale": "medium" },
      { "len": 3.6, "on": "#card", "at": { "x": 360, "y": 313, "w": 560, "h": 278 }, "scale": "wide" }
    ],
    "actions": [
      { "at": 0.4, "do": "move", "to": "#publish", "dur": 0.6 },
      { "at": 6.6, "do": "leave" }
    ]
  }
}
```

The planner found the card, found that the button reacts to a hover, and wrote three beats: the button very close, the card, the card wide. It hovers the button and does not press it. In this run it tried no press at all (`auto.pressed` was empty).

The film is better if the button is pressed and the camera then looks at what changed. Four edits:

1. Add a `click` 1.6 seconds in, while the first beat is still on the button.
2. Add a beat on the chip, to see it say Live.
3. Make the medium beat drift toward the button.
4. Give the closing card its own two lines.

```json
{
  "name": "release-notes",
  "key": "40bea7280f",
  "title": "Release notes · CineShot demo",
  "line": "Release notes",
  "sub": "version 2.4",
  "live": true,
  "ui": { "w": 1280, "h": 800 },
  "themes": ["light", "dark"],
  "scene": {
    "url": "file:///…/packages/cineshot/test/demo/index.html",
    "beats": [
      { "len": 3.4, "on": "#publish", "scale": "xmacro", "still": 0.8 },
      { "len": 2.6, "on": "#chip", "scale": "macro" },
      { "len": 3.0, "on": "#card", "scale": "medium", "toward": "#publish" },
      { "len": 3.4, "on": "#card", "scale": "wide" }
    ],
    "actions": [
      { "at": 0.4, "do": "move", "to": "#publish", "dur": 0.6 },
      { "at": 1.6, "do": "click", "to": "#publish" },
      { "at": 9.0, "do": "leave" }
    ]
  }
}
```

The beats add up to 12.4 seconds. The closing card adds 3.2, so each take is a 15.6 second film.

```sh
npx cineshot release-notes.plan.json --stills --styles studio,void --jobs 1
```

```text
✓ studio         15.6s film, 7s to shoot
✓ void           15.6s film, 6s to shoot

2/2 takes  →  …/cineshot-out/release-notes/index.html
```

The `studio` contact sheet shows, in order: the green button reading "Published", filling the frame on a diagonal; the chip reading "Live" with the rows blurring away behind it; the card from further back; the whole page near frontal; the closing card with "Release notes" and "version 2.4". The `void` sheet shows the same five moments in the page's dark theme. One draft of `studio` then took 59 seconds to shoot, and `cineshot pick studio` wrote a 5.5 MB film at 1920x1080 and 60 fps in 4 minutes 51 seconds, on the same machine with other work running.

## Plan fields

| Field | Default | Meaning |
|---|---|---|
| `name` | required | The output folder (`cineshot-out/<name>`) and part of every file name. |
| `key` | `name` | What the cameras are seeded from. A plan written from a URL carries one, made from the address, so you can rename the plan and keep the same angles. Without `key`, renaming a plan gives every take new angles. |
| `title` | `name` | The heading of the page to choose on. |
| `line` | `title`, then `name` | The closing card's line. |
| `sub` | empty | The quieter line under it. |
| `scene` or `scenes` | one is required | One scene, or a list of scenes for a reel. |
| `live` | `false` | `true`: the scene's page is one you did not write for the film. It is loaded with care, cannot navigate away, and a missing target is a warning and not a failure. See [live scenes](#live-scenes). |
| `select` | none | Live only. A CSS selector: the part of the page to film. The page is scrolled to put it in the middle, and it is the fallback subject. |
| `hide` | none | Live only. A list of CSS selectors to hide. |
| `still` | decided by a look | Live only. `true`: film the page as still pictures. `false`: film it live whatever it does. This is what `--tier` sets. |
| `dsf` | 2 live, 1 otherwise | The filmed page's device pixel ratio. 2 makes a live page pick its sharper images. |
| `ui` | `{ "w": 1280, "h": 800 }` | The filmed page's viewport in px. It is also the size of the slab. |
| `slab` | `true` | `false`: no page under the component; it floats on the ground. The page's background becomes transparent. For a stage of your own, `&bare` is added to its address. |
| `radius` | `14` | The slab's corner radius in UI px. |
| `takes` | `studio`, `void`, `gallery`, `blueprint`, `studio:2`; the four light ones for a `themes: ["light"]` plan | The takes shot when `--styles` is not given. |
| `themes` | none | `["light"]`, `["dark"]` or both: what the planner found. Only `["light"]` changes anything: the default takes become the light ones. |
| `ending` | `true` | `false`: no blur out of the last shot and no closing card. |
| `endingLen` | `3.2` | Seconds the closing card holds. |
| `grain` | 3 light, 4 dark | Strength of the film grain. |
| `ink` | `#1B1B18` | The closing card's type colour on the light stage. |
| `font` | Geist | The closing card's font family, as CSS. Only Geist and Geist Mono are loaded by the camera page. |
| `ground` | warm grey (light), black (dark) | The stage's ground, as a CSS background, for every take on both stages. |
| `poster` | the middle of the first scene | Seconds into the film at which the poster frame is taken. |
| `frame` | `{ "w": 1920, "h": 1080 }` | The film's frame. Only 16:9 has been shot; the contact sheets assume it. |
| `serve` | none | Folders whose files the stage can load from `/…`: paths relative to the plan file, or absolute. See [a stage of your own](#a-stage-of-your-own). |
| `auto` | | Written by the planner: what it found, hovered and pressed. Nothing reads it. Delete it freely. |

`select`, `hide`, `still`, `dsf`, `ui`, `slab` and `radius` can also be set on a scene, where they override the plan's.

## Scene fields

| Field | Default | Meaning |
|---|---|---|
| `url` | required | A full `http(s)://` or `file://` address, or a path such as `"/mailbox.html"` served from the plan's `serve` folders. |
| `beats` | required | What to look at, in order. Their lengths add up to the scene's length. |
| `actions` | none | What happens, timed in seconds from the start of the scene. |
| `setup` | none | Steps run before the clock is frozen. They are not filmed. |
| `settle` | `300` | Milliseconds to wait after loading and setup, before the clock is frozen. Use about 900 for an entrance animation you do not want in the film. |
| `from` | none | Seconds. Join the performance that far in. See [joining part-way](#joining-a-performance-part-way). |
| `reveal` | on, in the first scene of `blueprint` and `drafting` | `{ "on", "fill", "pieces", "len" }` to tune the wireframe reveal, or `false` to leave it out. See [reveal.md](reveal.md). |

Time in a scene starts at zero when the clock is frozen. Each scene of a reel has its own clock.

## Targets

Beats and actions point at things on the page. A target is one of:

- **A CSS selector**: `"#publish"`, `".card button"`. The first match is used. On a live page, the first match that has a size.
- **A run of text**: `"text=Sign in"`. The words must lie within one text node. A phrase with a `<b>` in the middle is not found.
- **A point**: `[640, 300]`, in px of the filmed page's viewport.
- **A rectangle**: `{ "x": 360, "y": 313, "w": 560, "h": 278 }`, in the same px.

## Setup steps

| Step | Fields | What it does |
|---|---|---|
| `click` | `to` (a CSS selector) | Calls the element's own `click()`. |
| `type` | `to` (a CSS selector), `text` | Fills the field at once. |
| `eval` | `js` | Runs script in the page. |
| `wait` | `ms` | Waits. |

```json
"setup": [
  { "do": "eval", "js": "document.documentElement.classList.add('dark')" },
  { "do": "click", "to": "[data-tab='usage']" },
  { "do": "wait", "ms": 400 }
]
```

A setup `type` names its field with `to`. An action `type` names it with `into`. Any other step is an error. On a live page, a step that cannot be done is a warning and the film goes on.

## Actions

Every action has `at` (seconds from the start of the scene) and `do`. No pointer is ever drawn. The pointer below is real to the page and invisible in the film, so hover states and presses happen and nothing points at them.

| `do` | Fields (default) | What it does |
|---|---|---|
| `move` | `to`, `dur` (0.5), `offset` | The unseen pointer glides to the target, easing in and out. The target is measured again every frame, so it follows something that moves. |
| `hover` | `to`, `dur` (0), `offset` | The same, at once. |
| `leave` | | The pointer leaves the page. |
| `click` | `to`, `offset` | Moves to the target, presses, releases 90 ms later. Without `to`, presses where the pointer is. |
| `hold` | `to`, `dur` (1), `offset` | Presses, stays down for `dur` seconds, releases. |
| `down`, `up` | `to`, `offset` | Half a press each, for a drag: `down`, one or more `move`s, `up`. |
| `type` | `text`, `into`, `cps` (12.5) | Types one key at a time into the focused field, focusing `into` (a CSS selector) first if given. 12.5 characters a second is reading speed. |
| `key` | `key` | One key press: `Enter`, `Escape`, `ArrowRight`. |
| `scroll` | `by`, `dur` (1), `in` | Scrolls the element `in` (a CSS selector), or the page, by `by` px, easing in and out. |
| `eval` | `js` | Runs script in the page, for a state no gesture reaches. |

`offset` is `[dx, dy]` in px from the target's centre.

Presses are real mouse events at the pointer's position, so whatever is on top at that point receives them. Give the pointer a `move` half a second before a `click`: the hover state arrives first, as it does under a hand.

A button still held when the scene ends is released there. An action timed after the end of the scene never happens, and the run says so: `the action at 12s (click) never happened: the scene is 11.0s long`. The film is still made.

## Beats

A beat is one shot: one subject, one length, one scale.

| Field | Default | Meaning |
|---|---|---|
| `len` | required | Seconds. Something watched (typing, opening, a hold): 4 to 9. Punctuation (a press, a tab): 2 to 3.5. |
| `on` | the whole document | The subject, in focus: any [target](#targets). Measured once, at the cut. On a live page, give one: the whole document of a long page is not a useful subject. |
| `scale` | `macro` | `xmacro`, `macro`, `medium` or `wide`. See below. |
| `toward` | none | A target the camera drifts toward: where the next thing will happen. The film camera only; `gallery` and `noir` ignore it. |
| `offset` | `[0, 0]` | Px added to the subject's centre. |
| `frame` | the subject's own box | `[w, h]` in px: the part of the subject worth framing, round its centre and the offset. Use it when the element is much larger than what you want to see, such as a heading's words inside a full-width block. |
| `at` | none | A rectangle. Used only on a live page, when `on` is a selector that matches nothing at the cut: this rectangle is filmed instead. The planner writes the one it measured. |
| `scroll` | `true` | Live pages only. When the subject is out of view at the cut, the page is scrolled to bring it to the middle. `false` turns that off. |
| `track` | `false` | `true` measures the subject every frame and moves the camera with it. |
| `focus` | the subject | Another target for the line of sharp focus. |
| `rack` | none | `{ "to", "at", "dur" }`: slide the focus to `to`, starting `at` seconds into the shot, over `dur` (0.6) seconds. |
| `grow` | none | The light opens by this share over the shot: `0.3` for content that streams in. |
| `cam` | the style's | Overrides for this beat's camera. See below. |
| `dof` | the scale's | `{ "band", "near", "far", "max" }` or `false`. `band` is the sharp share of the frame height; the others are blur in px. |
| `light` | the style's | `{ "along", "across", "key", "core", "flag", "grow", "strength" }` or `false`. |
| `still` or `stills` | `0.5` | Where `--stills` takes its picture, as a share of the shot's length. A list (`[0.2, 0.9]`) takes several. If a beat has both, `stills` wins. |

### Scales

| Scale | The subject | Use for |
|---|---|---|
| `xmacro` | One control fills the frame, at 3.2 to 7 times its real size | A button, a tab, a badge |
| `macro` | 2 to 4.6 times | An icon, a few rows, a line being typed |
| `medium` | 1.2 to 2.8 times | The component at work while something longer happens |
| `wide` | The whole subject, near frontal, at 0.5 to 1.4 times | The result, once, usually last |

The subject fills a share of the frame's width (0.92, 0.66, 0.46 and 0.9 for the four scales) or 62% of its height (78% for a wide), whichever is smaller, within the limits above. A small button at `xmacro` therefore stops at 7 times and does not fill the frame.

### `cam`

Set these only to fix a frame you have seen fail on a still.

`mag` (a number, or `[from, to]`), `fill` and `fillH` (shares of the frame the subject fills), `min` and `max` (limits on the magnification), `pitch`, `roll`, `yaw`, `camroll` (degrees), `P` (perspective distance in px), `anchor: [x, y]` (where the subject sits, as shares of the frame), `drift: [dx, dy]` (shares of the frame width over the shot), `push` (share), `turn` (degrees of roll over the shot), `toward` and `travel`, and `ease: "linear"`.

If a still looks flat, raise `cam.pitch` first. The values each style would otherwise choose are in [look.md](look.md).

### Things the field names do not tell you

- **Cameras come from a seeded sequence.** Adding or removing a beat, or changing one to or from `wide`, changes the cameras of every later beat in that take. Changing `len`, `on` or the actions does not. Pin a camera you like with `cam`.
- **Cuts are snapped to whole frames**, so a length such as 2.45 s moves by at most half a frame.
- **The diagonal flips at every cut**, across scenes too.
- **`gallery` and `noir` shoot each beat one scale wider** and put the subject 12 to 17% off centre.
- **A `cam.fill` on a beat overrides `gallery` and `noir`'s own fill**, so that beat is closer than those styles intend. Prefer `frame`, which every style frames in its own way.
- **A `dof` side of 0** (`"near": 0`) means no blur on that side of the band.

## Live scenes

With `"live": true` the page is one that was not built for the film: a site, a deployed preview, a page on `localhost`.

- **Loading.** The page is opened, given time to settle, and scrolled down and back once so lazy pictures load. A consent banner's accept button is pressed. Well-known chat widgets and your `hide` selectors are hidden. Videos are paused on an early frame.
- **Theme.** The dark-stage takes ask for the dark colour scheme. Nothing is added to the address.
- **It cannot leave.** A click on a link that leads to another page does nothing. Forms do not submit. `window.open` opens nothing. Links that point into the same page (`#pricing`) work.
- **Missing targets are warnings.** A beat whose subject is not there falls back to its `at` rectangle, then to `select`, then to the viewport. An action whose target is not there is skipped. Each is said once: `scene 1: nothing on the page at "#x" (the shot's subject)`.
- **It may be filmed as stills.** If the page moves by itself or cannot be stepped, each shot is one sharp picture and only the camera moves. Actions are skipped.

Without `live`, a scene is a stage of your own, and the rules are strict: a subject that is missing at its cut fails the scene with `nothing to film at ".x"`, and a film with a failed scene is not made.

## A stage of your own

For a component that is not on a public page, serve a page of your own. `serve` lists folders; the scene's `url` is a path inside them. This plan films the demo page copied to `stage/index.html` beside the plan file:

```json
{
  "name": "own-stage",
  "line": "Release notes",
  "sub": "your-site.com",
  "serve": ["./stage"],
  "ui": { "w": 1280, "h": 720 },
  "scene": {
    "url": "/index.html",
    "settle": 900,
    "actions": [
      { "at": 0.6, "do": "move", "to": "#publish", "dur": 0.5 },
      { "at": 1.5, "do": "click", "to": "#publish" }
    ],
    "beats": [
      { "len": 2.4, "on": "#publish", "scale": "xmacro", "still": 0.9 },
      { "len": 2.6, "on": "#chip", "scale": "macro" },
      { "len": 2.8, "on": "#card", "scale": "wide" }
    ]
  }
}
```

- The page is requested as `/index.html?theme=light` or `?theme=dark` (and `&bare` with `"slab": false`). The browser's colour scheme is set to match. Your page decides what to do with either.
- The page is waited for until the network is idle, so it must not poll for ever.
- The package's own fonts are served at `/fonts/geist.woff2`, `/fonts/geist-mono.woff2` and `/fonts/jakarta.woff2`.
- The repository's `showcase/` folder is a full example: twelve React components bundled with esbuild into one page each, and a plan for each.

## Joining a performance part-way

With `"from": 5.0`, the scene's first frame is five seconds into the performance. Everything before still happens, unfilmed and silent. Action times stay as written for the whole performance; list only the beats from that moment on. Actions timed after the last beat are left out without a warning.

This is how a reel takes one beat from each of several longer plans without re-timing them. `showcase/plans/reel.mjs` in the repository does it for ten components. Two costs: the unfilmed part still takes time to shoot, and sound from an audio context the page created before the join is not recorded.

## A reel

`scenes` is a list. Each scene is one page with its own clock, and the film hard-cuts between them.

- Scenes are shot side by side and cut together afterwards. One scene cannot depend on what another did.
- The closing card comes once, after the last scene. The wireframe reveal opens the first scene only.
- A dark take needs every page in the reel to have a real dark theme.
- One failed scene fails the film: `not cut: a scene failed`.
- Give a component three to four seconds: one or two shots. Do not give every component a wide.

## The hooks

A plan written as a `.mjs` module can carry two functions. A JSON plan cannot.

```js
export default {
  name: "own-stage",
  // …
  // Change a scene for one style. Return the changed scene, or nothing to keep it.
  variant(scene, { style, dark, seed }) {
    if (style === "gallery") return { ...scene, beats: scene.beats.filter((b) => b.scale !== "xmacro") };
  },
  // Edit the finished film (what takes/<take>.json holds). Return it, or nothing to keep it.
  tweak(film, { style, dark, seed }) {
    if (!dark) film.ground = "#E8E4DC";          // a ground for the light stage only
    return film;
  },
};
```

`style` is the style's name, `dark` is true on the dark stage, `seed` is the seed as text. Keep both pure: no randomness and no clock, or a take stops being the same on every run.

When takes are shot from a module, `job.json` holds the module's path and not a copy of the plan. `pick` and `open` then need the module to still be there.

## Shooting one film file

Each take leaves `takes/<take>.json`: the plan with that take's cameras filled in. `cineshot shoot` films one of those directly, which reaches a few settings the other commands do not:

```sh
npx cineshot shoot cineshot-out/release-notes/takes/studio.json --stills --out /tmp/check.mp4
npx cineshot shoot cineshot-out/release-notes/takes/studio.json --fine --mblur 8 --out film.mp4
```

| Flag | Meaning |
|---|---|
| `--draft`, `--final`, `--fine` | The quality. Default `--final`. |
| `--stills` | A contact sheet at that quality: 1920x1080 stills at final, 3840x2160 at fine. (`--stills` on a URL or a plan makes 960x540 stills.) |
| `--scenes 1,3` | Only those scenes. |
| `--mblur <n>` | 1 to 16 sub-frames for every frame. With 2, both are blended. With an even n from 4, the first half are blended, which is a half-open shutter. Time to shoot grows with n. |
| `--jobs <n>` | Scenes shot at once. |
| `--out <file.mp4>` | Where the film goes. |

Given a plan and not a film, `shoot` films it as `studio`, or as the first take in `--styles`.

## Errors and what they mean

| Message | Cause | What to do |
|---|---|---|
| `nothing to film at ".x" (the shot's subject)` | On a stage of your own, nothing matches `on` at the cut, or it has no size. | Check the selector. If the element appears later, start the beat later or film its container. |
| `nothing to press at ".x" (3.5s)` | The action's target is not there at that time. | Move the action, or find why the earlier action did not produce the target. |
| `scene 1: nothing on the page at ".x" (…)` | The same on a live page, as a warning. The film is made with a fallback. | Look at the still for that beat. Fix the selector, or give the beat an `at` rectangle. |
| `not cut: a scene failed` | A scene threw; its own line is above. No film is written. | Fix that scene. |
| `the action at 12s (click) never happened: the scene is 11.0s long` | An action is timed past the end of the beats. | Move the action or lengthen a beat. |
| `Unknown action: x`, `Unknown setup step: x` | A `do` that is not in the tables. | Check the tables. |
| `No such style: x` | A take names a style that does not exist. | `npx cineshot styles`. |
| `x is not a plan: a plan has a "scene" (or "scenes") with "url" and "beats"` | The JSON file is something else. | Write one with `cineshot plan <url>`. |
| `x is a film (its scenes have shots, not beats)` | A `takes/<take>.json` was given where a plan was expected. | `cineshot shoot x`. |
| `--select goes with a URL. A plan file says it itself` | A URL-only flag was given with a plan file. | Set `select`, `hide`, `ui` or `still` in the plan. |
| `scene 1: filmed as stills (…)` | Not an error: the live page would not perform on the film's clock. | `"still": false` to force it live, if the stills are not what you want. |
| The film is silent | The page plays no sound through the Web Audio API. | Nothing to fix.. Sound from `<audio>` and `<video>` elements is not recorded. |
