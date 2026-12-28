---
name: cineshot
description: Film a web page or UI component like a product film with the cineshot CLI. The real page performs in headless Chrome; a low, oblique close-up camera with a thin band of focus looks across it on a light studio stage or in a black void; several styles shoot the same performance as takes, and the user chooses one on a chooser page. Use when asked for a cinematic film, product film, demo video, launch clip, hero shot, teaser, promo or reveal clip of a UI, a component, a page, a site or a preview deployment; for "film this component", "film this page", "make a cinematic of X", "make a video of the new feature"; for a wireframe reveal ("show it being drawn"); when the user wants several takes to choose from; or to re-shoot, re-time or re-angle a film cineshot made. Not for a plain screen recording with a visible cursor, a tutorial with captions, or footage of anything that is not a web page.
---

# CineShot

You are the director and the director of photography, not the motion designer. The page already moves; your job is what the camera looks at, for how long, what happens while it looks, and which takes the user gets to choose from.

The tool is the `cineshot` CLI. Everything renders on the user's machine. Nothing is uploaded.

```sh
npx cineshot doctor        # Node, a browser (Chrome or Playwright's Chromium), ffmpeg
```

If `npx cineshot` cannot be used (no network, or the user works from a clone), ask the user where their clone of the cineshot repository is, and run `node <clone>/packages/cineshot/src/cli.mjs` in place of `npx cineshot`. The arguments are the same.

Read these when you reach the step that needs them:

- [references/plan-format.md](references/plan-format.md): every plan, scene, action and beat field, a worked example, and what each error means.
- [references/look.md](references/look.md): the numbers behind the look: cameras, depth of field, light, grade, closing card, render settings.
- [references/reveal.md](references/reveal.md): the wireframe reveal that opens the `blueprint` and `drafting` takes.

## The taste

The page lies on a stage like a slab, tilted away from the camera. The camera is low and close and looks *along* the interface, not at it, so lines of text run diagonally across the frame and shrink into the distance. Only a thin band is sharp: one control, one line, one icon. Everything nearer and farther melts. The camera never stops drifting and never moves fast. The interface acts on its own: a button presses, a card opens, and no pointer is ever seen. Cuts are hard and land on the action. The only colour is the page's own. The film ends on one line of type and a quieter line under it.

## How it works, in four lines

1. **The stage**: the real page, flat, in headless Chrome, on a clock cineshot owns. Timers, animation frames and CSS animations advance only when a frame is stepped. Actions happen at set times.
2. **The camera**: each frame, the visible part of the page is photographed at the magnification the shot needs and laid on a tilted plane in a second page, with blur, light and a ground. That page is photographed into ffmpeg.
3. **The plan**: what happens (`actions`) and what to look at (`beats`). No camera angles.
4. **The styles**: each turns the same beats into its own cameras on its own stage. One plan, several takes.

Never screen-record anything and never deliver footage captured in real time.

## The loop

### 1. Decide what is being filmed

| The user has | Film it as |
|---|---|
| A public page, or a preview deployment | Its URL |
| An app in their repository | Start their dev server (or use one that is running) and film `localhost:<port>/<path>`. Add `--select <css>` to film one component on the page. |
| A Storybook story | The story's own `iframe.html?id=…` address, never the manager's |
| A static `.html` file | Its path |
| A component with no page of its own | Write a small static page that mounts it, and a plan with `serve` (see "A stage of your own" in the plan format) |

Then find the story before the shots. Open the component's source, or the page, and write down:

- **The flow**: the two to five things that happen, in order.
- **The payoff**: the one moment where the UI visibly does its thing. The film exists to reach that frame, and the wide shot is saved for it.
- **The selectors** for each subject: an id, a stable class, an `aria-label`, or `text=Some words`.
- **One line of copy** for the closing card (the product's or component's name) and a quieter second line (a URL, or five words at most).
- **Whether it has a real dark theme.** If not, shoot light takes only. Never fake a dark theme and never invert colours.

Cannot be filmed: pages behind a sign-in or a bot check, a journey across several pages (links that leave the page do nothing), anything that is not a web page. Say so instead of working round it.

### 2. Stills first

```sh
npx cineshot <url> --stills --out <dir>
```

Use an `--out` folder you can find again; `cineshot-out/` in the project is the default, so make sure it is ignored by git. This takes seconds a take. It prints one line a take and any note about the page, and writes:

- `<dir>/takes/<take>.sheet.jpg`: a contact sheet, one picture from every shot (take names with a seed use a dash: `studio-2`)
- `<dir>/takes/<take>.work/still-SS-NN-K.png`: the single stills, 960x540
- `<dir>/job.json`: the plan it wrote
- `<dir>/index.html`: the page to choose on

**Open every sheet with your image-reading tool and run the checklist below on each frame.** Do not shoot a film to find out something a still would have told you.

Read the run's notes too:

- `the page has no dark theme: light-stage takes only`: expected for a light-only page.
- `as stills of the page`, or `filmed as stills (…)`: the page moves by itself or cannot be stepped, so each shot is one picture and only the camera moves. The plan's actions are skipped. Tell the user. `--tier live` forces a live film if they want to try.
- `nothing on the page at "…"`: a target was missing and a fallback was filmed. Look at that still.
- `pressed "accept all" on the page's consent banner`: fine; say it in the report.
- `… answered with a Cloudflare challenge`, `HTTP 403`, `HTTP 429`: the site turns automated browsers away or limits loads. Do not try to get round it. Film a local build or a preview.

Useful flags with a URL: `--select <css>` (film this part), `--hide <css,css>` (a promo modal, a custom chat bubble), `--size 1280x800`, `--styles studio,gallery`, `--dark` or `--light`, `--jobs 1` on a busy machine.

### 3. Edit the plan

The automatic plan is a first cut. It finds a subject, hovers what reacts, and presses at most one safe control. It usually misses the payoff. When the stills do not tell the story from step 1, write the plan to a file and edit it:

```sh
npx cineshot plan <url> --select "<css>" --out <name>.plan.json
npx cineshot <name>.plan.json --stills --out <dir>
```

With a plan file, `--select`, `--hide`, `--size` and `--tier` are errors: set `select`, `hide`, `ui` and `still` in the plan.

A plan's shape:

```json
{
  "name": "release-notes",
  "line": "Release notes", "sub": "your-site.com",
  "live": true,
  "ui": { "w": 1280, "h": 800 },
  "scene": {
    "url": "http://localhost:3000/releases",
    "actions": [
      { "at": 0.4, "do": "move", "to": "#publish", "dur": 0.6 },
      { "at": 1.6, "do": "click", "to": "#publish" },
      { "at": 9.0, "do": "leave" }
    ],
    "beats": [
      { "len": 3.4, "on": "#publish", "scale": "xmacro", "still": 0.8 },
      { "len": 2.6, "on": "#chip", "scale": "macro" },
      { "len": 3.0, "on": "#card", "scale": "medium", "toward": "#publish" },
      { "len": 3.4, "on": "#card", "scale": "wide" }
    ]
  }
}
```

You write *what happens* and *what to look at*. You do not write camera angles. Override a camera (`cam`, `dof`, `light` on a beat) only to fix a frame you have seen fail on a still.

Time the actions against the beats by adding up the beat lengths. Keep the plan's `key` if it has one: the cameras are seeded from it, so the angles stay the same while you edit. Adding or removing a beat re-rolls the cameras of the beats after it.

Shoot stills again after every edit, and read them again, until every frame passes.

### 4. Shoot several takes as drafts and hand over the chooser

```sh
npx cineshot <name>.plan.json --out <dir> --no-serve
npx cineshot <name>.plan.json --out <dir> --no-serve --styles studio,void:2,gallery
npx cineshot <name>.plan.json --out <dir> --no-serve --seeds 3
```

The default takes are `studio`, `void`, `gallery`, `blueprint`, `studio:2` (for a light-only page: `studio`, `gallery`, `drafting`, `studio:2`). Each becomes a 960x540, 30 fps draft in `<dir>/takes/`, at roughly 4 to 5 seconds of shooting for each second of film. Run them in the background if your tools allow it.

Pass `--no-serve` when you run it: from an agent's shell the chooser's server would not start anyway, and the flag makes that plain. Then give the user one command to run in their own terminal:

```sh
npx cineshot open "<absolute path of dir>"
```

That serves the chooser on `127.0.0.1` and opens it. Every take is a card that plays on hover. **Choose this take**, then **Shoot it**, shoots the full-quality film from the page, with a Fine checkbox for the 4K supersample.

**Never hand over just one output.** Camera style is a matter of taste that only the user can settle. Say which take you would pick and why.

Things to know about the output folder:

- Shooting a take again deletes its old draft, poster and contact sheet first, on a drafts run and on a `--stills` run alike. So after the last round of stills, shoot the drafts again before handing over.
- Takes from earlier runs stay on the page until their files are deleted from `<dir>/takes`. Delete only files in the folder you are working in.
- A take that fails shows a "This take failed to shoot" card. A film with a failed scene is never written.

### 5. Shoot the pick

Wait for the user's choice unless they told you to go ahead. If they chose on the served page and pressed Shoot it, the film is already made. Otherwise:

```sh
npx cineshot pick void --out <dir>            # 1920x1080, 60 fps  → <dir>/<name>-void.mp4
npx cineshot pick void --out <dir> --fine     # drawn at 3840x2160, scaled down, with motion blur → <dir>/<name>-void-fine.mp4
```

`pick` shoots the plan saved in `<dir>/job.json`, so it matches the drafts. Final quality takes about 15 to 19 seconds for each second of film on an Apple M1, and `--fine` about 5 times that. Run it in the background and tell the user how long to expect. The output of `--fine` is still 1920x1080.

### 6. Verify the file, then report honestly

Look at frames from the encoded film, not only at stills. With any ffmpeg:

```sh
ffmpeg -y -loglevel error -ss 3.6 -i <dir>/<name>-void.mp4 -frames:v 1 -update 1 <scratch>/frame.png
```

Report the film's absolute path, its resolution, frame rate, length and size (the last line the shoot prints), which takes exist, which frames you looked at, whether the page was filmed live or as stills, and anything that is not right. A film you rendered and did not look at is "not verified"; say so in those words.

## Shot grammar

| Scale | The subject | Use for |
|---|---|---|
| `xmacro` | One control fills the frame (3.2 to 7 times its real size) | A button, a tab, a badge: punctuation |
| `macro` | 2 to 4.6 times | An icon, a few rows, a line being typed |
| `medium` | 1.2 to 2.8 times | The component at work while something longer happens |
| `wide` | The whole subject, near frontal (0.5 to 1.4 times) | The payoff, once |

- **Close-ups dominate.** If a frame has no blur in it, the shot is too wide.
- **Hold the wide for the payoff.** One wide a scene, usually last.
- **Length follows the action.** Something watched (typing, opening, a hold) runs 4 to 9 seconds. Punctuation (a press, a tab) runs 2 to 3.5. Alternate long and short.
- **Cut on the action.** Cut in with the subject already in frame; let the action start 0.3 to 0.8 seconds later; hold the result for half a second to a second. In practice: put the `click` 0.6 to 0.9 seconds into the beat that watches it, and its `move` half a second before that.
- **One idea a shot.**
- **Neighbouring shots differ** in scale or in the direction of the diagonal. The styles flip the diagonal at every cut; do not undo that with `cam.roll`.
- **If a still looks flat, raise `cam.pitch`** before anything else. A flat, frontal close-up is a screenshot.
- **`toward`** on a beat drifts the camera toward where the next thing will happen. **`rack`** slides the focus inside a shot, from a control to its result.
- **A heading inside a full-width block**: give the beat `frame: [w, h]`, the size of the words, so the camera frames them and not the block.

## The styles

| Take | Stage | Camera |
|---|---|---|
| `studio` | Light | The film camera: short lens, low and oblique, the diagonal flips at every cut |
| `void` | Dark | The same camera 4 degrees steeper, with a flag on every third close shot |
| `gallery` | Light | A photographer's camera: long lens, level plane, the frame rolled 6 to 10 degrees, one slow push; each scale one step wider |
| `noir` | Dark | The photographer's camera under wider pools of light |
| `blueprint` | Dark | Opens on the wireframe reveal, then the film camera as `void` |
| `drafting` | Light | Opens on the wireframe reveal, then the film camera as `studio` |

`studio:2`, `void:3` and so on are the same style with another seed, pushed to differ visibly: an even seed starts on the opposite diagonal, stands back and is steeper; an odd seed from 3 comes closer and is shallower.

A dark-stage take asks a live page for its dark theme through the browser's colour scheme only. A site that switches theme with a class needs a `setup` step in the plan that sets it (`{ "do": "eval", "js": "document.documentElement.classList.add('dark')" }`), or light takes only.

`gallery` suits dense pages (dashboards, tables, docs), where the film camera's close-ups show too little.

## Motion inside the shot

- **No cursor, ever.** An unseen pointer moves (`move`, `hover`, `click`, `hold`, `down`/`up`), so hover states and presses happen and none of it is drawn. If a click must read, frame the control at `xmacro`: it reads through the control's own pressed state.
- **Use the page's own motion.** Add no entrance animations and no effects.
- **Typing** runs at 12.5 characters a second (`cps`), which is reading speed. Type neutral words. Never type real names, emails or secrets, and never into a real sign-in form.
- **Scrolling** (`scroll`) belongs in medium and wide shots.
- **On a live page, links that leave the page do nothing and forms do not submit.** Plan presses on tabs, toggles, menus and buttons that change the page in place.
- **Sound is the page's own**, and only what it plays through the Web Audio API. No music is added. Most films are silent; say so in the report.

## The reveal takes

`blueprint` and `drafting` open with one extra five second shot: the page's wireframe draws itself, a few pieces rise as glass and land, and the film cuts into its first close-up. The plan's actions all move later by that length. Tune it with `reveal` on the scene (`{ "on", "fill", "pieces", "len" }`), or leave it out with `"reveal": false`.

The reveal draws the page as it stands at time zero, so something that only appears through an action is missing from it. Look at the first five tiles of a reveal take's sheet before offering it: [references/reveal.md](references/reveal.md).

## Checklist for every still

- Exactly one sharp subject, and the eye lands on it in under half a second.
- The sharp band is thin, with blur both nearer and farther, except in the wide shot.
- The plane reads as tilted: text runs diagonally and shrinks into the distance.
- Text in focus is legible on the contact-sheet tile.
- Neighbouring shots differ in scale or in the direction of the diagonal.
- The subject is in the frame, and the action the shot watches has visibly happened (set `still: 0.8`, or `stills: [0.2, 0.9]`, on the beat to check both ends).
- The frozen moment reads as a moment (a button down, a card half open), not as a glitch.
- No cookie banner, chat bubble or promo modal in frame. Hide what is left with `hide`.
- No shot is empty or shows only a blank part of the page.
- **Light stage**: the slab reads as an object, with an edge or its shadow visible in most shots; the frame is high key, not grey.
- **Dark stage**: much of the frame is black; the subject is inside the pool of light; the page's dark theme is really on. A white page in a black void means it is not: drop the dark takes.
- **Close shots**: the slab is there and no rows are mirrored or repeated. If they are, the browser is compositing in software; run `npx cineshot doctor` and see the last section of [references/look.md](references/look.md).
- **Closing card**: the line is the product's or component's name, spelled as the site spells it; the second line is quieter and short.
- **The file**: the resolution, frame rate and length printed match what was asked; the first and last frames are what you expect.

## Don't

- **Don't deliver one film.** Several takes and the chooser are the product.
- **Don't draw a cursor**, a click ripple, captions, callout arrows or labels, and don't add them in post.
- **Don't restyle, recolour or re-theme the page** to look cinematic.
- **Don't force a dark take onto a light-only page.**
- **Don't keep everything sharp.** `dof: false` is for diagnosing a frame, not for a film.
- **Don't add music**, a logo animation or a call-to-action. The film ends on one line and a quieter second line; there is no logo card. Say so if one is asked for.
- **Don't try to get past a bot check, a sign-in or a rate limit.**
- **Don't put a person's name, email or any private detail into a page you film** or into the plan's typed text.
- **Don't edit the cineshot package** to change a film. Everything a film needs is a plan field.

## What it cannot do

Say these plainly when they bear on the request.

- **No 4K file.** `--fine` draws at 3840x2160 and delivers 1920x1080. Drafts are 960x540.
- **One frame shape**: 16:9.
- **Stills are for choosing**, at 960x540. For a larger still, `npx cineshot shoot <dir>/takes/<take>.json --stills --out <scratch>/still.mp4` gives 1920x1080 PNGs; prefer the `gallery` or `noir` take, whose frames are composed to sit still.
- **Pages that move by themselves** (video backgrounds, carousels, WebGL) are filmed as stills under a moving camera.
- **Only Web Audio is recorded.** `<audio>` and `<video>` sound is not.
- **A `text=` target must lie within one text node.**
- **On a stage of your own, a beat's `on` must exist at its cut**, or the scene fails with `nothing to film at …`.
- **Content inside an iframe** cannot be targeted. Film the frame's own address.
- **A machine with no GPU** draws on the CPU. It works and is far slower: about 116 seconds for each second of a draft on a GitHub runner. Prefer stills there.
- **It is slow.** Tell the user the expected time before a full-quality shoot.

## Credits

The look and the reveal are adapted from two MIT-licensed skills: cinematic-shot by Yiwei Ho and ui-wireframe-reveal by Will Phan. See NOTICE.md in the cineshot package.
