# The look, in this engine's numbers

These are the values the cineshot package uses today, and where each one lives in its source (paths are inside the package, `packages/cineshot` in the repository), so you can tell a deliberate choice from a fault. You change them from a plan (`cam`, `dof`, `light` on a beat, or the plan's `tweak` hook), not by editing the package. Pixel values are for a 1920x1080 frame; the engine scales them with the frame's width. "UI px" means pixels of the flat page being filmed.

Read the table for the part you are tuning; you do not need all of it to shoot a film.

## Contents

1. How a frame is made
2. Cameras by scale (film camera, photographer's camera, reveal camera)
3. The move
4. Depth of field
5. Light on the dark stage
6. Light on the light stage
7. The stage and the grade
8. The closing card
9. Render settings by quality
10. The Chrome crispness trap
11. A second trap: software compositing

## 1. How a frame is made

1. `src/shoot.mjs` applies any action that is due, steps the filmed page's clock by one frame, and then runs the page's waiting `requestAnimationFrame` callbacks exactly once from its own queue. (The fake clock alone fired them on a fixed 16 ms grid, so a spring or a canvas loop moved by an uneven amount each frame.) `Math.random` in the filmed page is seeded, so a component that draws random numbers gives the same film every run.
2. It asks the camera page which part of the flat UI the frame can see (`__cine.visible`), and photographs that part with the Chrome DevTools Protocol, `Page.captureScreenshot` with `clip.scale` set to the shot's magnification. The UI is rasterised at close-up resolution; a 1x picture is never scaled up.
3. `src/browser/lens.js` draws that picture into a canvas lying on a plane the size of the UI, and sets the plane's 3D transform from the camera.
4. Full-frame layers above the plane add the blur (depth of field), the flag, the lens vignette and the exit veil. The light is a layer *on* the plane.
5. The camera page is photographed, again with `Page.captureScreenshot`, with `clip.scale` set to the quality's device scale (0.5, 1 or 2), so the frame is really drawn at 960x540, 1920x1080 or 3840x2160, and piped to ffmpeg.

The capture scale is the magnification times 0.55 for a draft, times 1.1 at final quality and times 2 at fine, never more than 8 and never less than 0.5. When one picture of everything the frame can see would be too large (more than 5, 14 or 30 million pixels at draft, final and fine), the engine takes two: the whole UI coarse, and the part round the look point fine, laid over it with a 20 UI px feather cut into the picture's own alpha. That is how the slab's edge is always the page's real edge and never a crop boundary, which matters on the light stage where nothing hides a seam.

## 2. Cameras by scale

The plane is transformed in this order: translate the look point to the origin, scale by the magnification, roll in its own surface, yaw, pitch, then perspective at distance `P`, then a roll of the whole camera (`camroll`), then placement at `anchor` (a share of the frame, `[0.5, 0.5]` is the centre).

### What a scale fixes (`SCALES` in `src/shoot.mjs`)

| Scale | Subject fills (share of frame width) | Magnification limits | Perspective `P` |
|---|---|---|---|
| `xmacro` | 0.92 | 3.2 to 7 | 1200 |
| `macro` | 0.66 | 2 to 4.6 | 1300 |
| `medium` | 0.46 | 1.2 to 2.8 | 1400 |
| `wide` | 0.90 | 0.5 to 1.4 (to 2.6 with `slab: false`) | 2000 |

Magnification is the smaller of "fill that share of the width" and "fill 62% of the height" (78% for a `wide`; `cam.fillH` sets another), then clamped to the limits. A small button at `xmacro` therefore stops at 7 times and does not fill the frame; a tall subject is limited by its height. With `slab: false` a `wide` is of the component alone, so it may magnify up to 2.6 instead of 1.4. Set `cam.mag` on a beat to fix it, or `cam.min` / `cam.max` to move a limit. (`resolveShot` in `src/shoot.mjs`.)

### The film camera (`FILM` and `filmCamera` in `src/direct.mjs`): takes `studio`, `void`, `blueprint`, `drafting`

Each value is drawn from the range by the take's seed. The sign of the roll flips at every cut, and the yaw takes the opposite sign to the roll.

| Scale | Pitch | Roll (in the plane) | Yaw | Drift (share of frame width) | Push |
|---|---|---|---|---|---|
| `xmacro` | 40 to 48 | 12 to 18 | 6 to 12 | 3 to 5% | 2 to 4% |
| `macro` | 34 to 42 | 10 to 16 | 5 to 10 | 4 to 7% | 2 to 4% |
| `medium` | 28 to 36 | 8 to 13 | 5 to 9 | 5 to 8% | 2 to 4% |
| `wide` | 9 to 12 | 0 | 1 to 3 | 0 to 1% | 4 to 6% |

- Close shots also turn 0.5 to 2.5 degrees of roll over the shot, and sit up to 5% of the frame off centre toward the side the roll leans.
- `void` and `blueprint` add 4 degrees of pitch to every shot except the wide (`steeper: 4`), so after its reveal `blueprint` is shot at `void`'s angles. `studio` and `drafting` use the plain ranges above.
- With `toward` on a beat, the drift points at that target and travels the scale's drift plus 2% of the frame width.
- The check on a still: text reads diagonally, and near text is clearly larger than far text. If the frame looks like a flat screenshot, raise the pitch first.

### The photographer's camera (`photoCamera`): takes `gallery`, `noir`

Built to sit almost still, for frames that also work as photographs.

| Setting | Close shots | Wide |
|---|---|---|
| Perspective `P` | 2.0 to 2.3 times the frame width (3840 to 4416 px) | the same |
| Pitch | 28 to 35 | 10 to 14 |
| Roll in the plane, yaw | 0 | 0 |
| Camera roll (`camroll`) | 6 to 10 degrees, sign flips at every cut | 2 degrees |
| Push | 4 to 7%, linear | the same |
| Drift | 1 to 2% of the frame width, linear | the same |
| Subject's place | 12 to 17% of the frame width off centre, away from the lean, and between 48 and 54% of the way down | centre |
| Subject fills | 0.6 (`xmacro`), 0.5 (`macro`), 0.42 (`medium`) | the scale's 0.9 |
| Depth of field | its own: an 18% band, 10 px near, 16 px far, an 18 px ceiling (unless the beat sets `dof`) | the wide scale's |

Two things follow from the code. Every scale is treated as one step wider for its light and its magnification limits (`xmacro` becomes `macro`, `macro` becomes `medium`), so these takes are calmer and show more; the focus of every shot that is not wide is the camera's own setting in the table, tighter than the wider scale's would be, because a long lens otherwise keeps everything at the subject's depth sharp. And because the plane is level and the whole camera is rolled, lines of equal depth run along the lines of text, so a whole word or line is sharp at once, where the film camera's band crosses the line. This camera ignores `toward`.

### Another seed (`studio:2`, `void:3`, and so on)

Seed 1 picks its first diagonal by chance, from the plan's name and the style. Every other seed draws its numbers from its own sequence and is also pushed away from seed 1 on purpose (the `alt` value in `direct` and `shotsFor`), so that it is another film and not the same one a few degrees off:

| | Even seeds (2, 4, …) | Odd seeds from 3 |
|---|---|---|
| First diagonal | The opposite of seed 1's | The same as seed 1's |
| Pitch | 5 degrees steeper (4 with the photographer's camera) | 5 degrees shallower (4) |
| Subject's fill (`cam.fillScale`) | 0.8 times the scale's: it stands back | 1.12 times: it comes closer |
| Look point (`anchor`) | Moved 7% of the frame width, against the sign of the shot's diagonal | The same |

The last three rows apply to every shot that is not wide and whose beat does not set `cam.mag`. A beat's own `cam.pitch`, `cam.fill` or `cam.anchor` switches off the matching change.

### The reveal camera (the first shot of `blueprint` and `drafting`)

Pitch 40, no roll, no yaw, `P` 1500, magnification between 0.6 and 3, a 3.5% push and a drift of 2% of the frame width down the page, all linear. A named subject (`reveal.on`, or the first wide beat's subject when there is no slab) fills 50% of the frame width and at most 60% of its height; the whole page fills 60% of the width and at most 75% of the height.

## 3. The move

- The default path is an arrival over the first third that hands off to a constant drift: `0.65u + 0.35(1 - (1 - u)^3)`. The camera is never at rest and is still moving at the cut. `cam.ease: "linear"` makes it constant throughout.
- The look point starts 40% of the drift behind the subject's centre and ends 60% past it, so the subject crosses the middle of the move.
- The magnification goes from its start to `start x (1 + push)`. Give `cam.mag: [from, to]` for a pull-out.
- A rack focus (`rack: { to, at, dur }`) slides the focal line on an ease-in-out over `dur` seconds (0.6 by default), starting `at` seconds into the shot.

## 4. Depth of field (`drawFocus` in `src/browser/lens.js`)

This is not a copy of the UI blurred by depth. It is eight full-frame layers of `backdrop-filter: blur()`, each masked by a linear gradient, stacked so that each adds what is missing to reach its level: 1, 2.2, 4, 6.5, 10, 15, 21 and 28 px. The gradient runs across the frame along the direction in which the tilted plane recedes, so lines of equal blur are parallel to the focal line, and blur grows **linearly** with distance from the edge of the sharp band on both sides.

| Scale | Sharp band (share of frame height) | Blur at the near reach | Blur at the far reach | Ceiling |
|---|---|---|---|---|
| `xmacro` | 7% | 13 px | 20 px | 24 px |
| `macro` | 12% | 9 px | 16 px | 20 px |
| `medium` | 22% | 6 px | 11 px | 14 px |
| `wide` | 60% | 2 px | 5 px | 6 px |
| reveal shot | 34% | 4 px | 9 px | 10 px |
| photographer's camera, any shot that is not wide | 18% | 10 px | 16 px | 18 px |

- The "reach" is the distance from the band's edge to where the frame's edge would be if the band were centred: half the frame height minus half the band. `near` and `far` are the blur at that distance; beyond it the blur keeps growing up to the ceiling.
- The ceiling is approximate: layers are switched off once the level below them has reached it, so the true maximum is the first level at or above the ceiling (24 gives 28 px).
- The focal line passes through the subject's centre, or through `focus` when a beat names another target.
- Because the blur is a backdrop filter over the whole frame, the ground and the slab's shadow blur with the UI, which is right: they are at the same depth as the slab's edge.
- A plane that is not tilted has no depth, and gets no blur.
- Unlike the source recipe, out-of-focus bright text on the dark stage is not dimmed. The pool does that work.
- A `near` or `far` of 0 means no blur at all on that side of the band.
- Override on a beat with `dof: { band, near, far, max }`. Widen the band only as far as the subject needs; a band wide enough to sharpen the frame has thrown the look away.

## 5. Light on the dark stage (`drawLight`, and `DARK_LIGHT` in `src/direct.mjs`)

The pool is a pair of radial gradients on a layer the size of the UI, lying on the plane, so the camera foreshortens it into an egg and the roll lays it along the diagonal. Every shot gets a different shape because every shot has a different camera. A screen-space circle would look like a hole cut in a black overlay.

| Scale | Spill radius along / across (share of frame width, on screen) | Core |
|---|---|---|
| `xmacro` | 0.58 / 0.34 | 0.42 of the spill |
| `macro` | 0.54 / 0.35 | 0.42 of the spill |
| `medium` | 0.66 / 0.44 | 0.42 of the spill |
| `wide` | 0.82 / 0.60 | none: the light opens up |
| reveal shot | 0.70 / 0.50 | none |

The pool must cover the control it lights, and an `xmacro` subject fills most of the frame, which is why its pool is not the smallest.

- The radii are divided by the magnification to get UI px, and the across radius is also divided by the cosine of the pitch (never less than 0.55), which undoes part of the foreshortening.
- **The spill** ends in black through seven stops: clear to 15%, then 6%, 22%, 50%, 82% and 100% black at 30, 50, 68, 85 and 100% of the radius. Fewer stops read as CSS.
- **The core** is offset toward an off-axis key by 2% of the frame width sideways (the side flips with the diagonal) and 1.5% up the plane, and darkens from clear at 45% to 22% at its edge. The two layers multiply, which gives a hot spot with a gentle shoulder.
- **The flag**: on every third close shot of the film camera (the second, fifth, eighth beat of a scene), one side of the frame is cut by a soft straight edge at 112 or 68 degrees, clear to 58% and 75% black 20% farther on. It is a fixed screen-space layer. The photographer's camera has no flags and pools 1.25 times as wide.
- **It trails**: the pool's centre is the mean of where the focus was over the last 0.4 seconds, so it arrives after a rack focus, like a follow-spot operator.
- **It opens**: `grow: 0.3` on a beat widens the pool by 30% over the shot, for content that grows.
- The lens vignette is separate and constant: clear to 50% of a 120% by 95% ellipse, 70% black at the edge.
- The slab has rounded corners (14 UI px) and nothing else: no edge highlight is added.
- Override on a beat with `light: { along, across, key, core, flag, grow }`, or `light: false`.

## 6. Light on the light stage

- **One soft key, no pool.** A single radial gradient on the plane darkens the slab by at most 12% (`strength`) through nine stops with a long shoulder: positions 0, 8, 20, 35, 50, 65, 80, 92, 100% carry 0, 4, 14, 30, 48, 66, 82, 94, 100% of that 12%.
- **Radii**: 0.68 along and 0.46 across, as shares of the frame width, at every scale (about 1.25 times the dark stage's macro pool).
- **No core, no flag, no black.** A flag passed to a light-stage shot is ignored.
- **The lens vignette** goes toward warm grey, never black: clear to 55%, then `rgb(120 115 108 / 0.14)` at the edge.
- **With `slab: false`** there is no key at all, because there is nothing for it to fall on: it would show as a grey box on the ground.

## 7. The stage and the grade

| | Light stage | Dark stage |
|---|---|---|
| Ground | A warm grey gradient: `#F0EEEA` at the centre (set a little above the middle), `#E9E6E1` at 55%, `#DFDCD6` at the edge | `#000` |
| Slab | The page at its `ui` size, corners 14 UI px, shadow `0 26px 40px rgb(0 0 0 / .18), 0 1px 6px rgb(0 0 0 / .10)` | The page, corners 14 UI px, no shadow |
| Measured mean brightness (stills of a small light component) | about 83% (212 of 255) | about 3% (8 of 255) |
| Grain (ffmpeg `noise` on luma, temporal) | strength 3 | strength 4 |

- The ground must be a little darker than a white page so the slab separates from it. Never white, never black. A plan can set another with `ground` (any CSS background). The exit veil at the end of the last UI shot does not follow it: on the light stage it always fades to `#E6E3DE`, so keep a custom ground close to that tone.
- The corner radius is cut into the picture's own pixels (see section 10). Set another with `radius` on the plan.
- Grain is added once, when the scenes are cut together, and is one step lighter on a draft. A plan can set `grain`.
- No colour correction is applied. The component's colours are the page's own; the film is tagged BT.709, limited range.
- Stills have no grain.

## 8. The closing card (`drawCard` in `src/browser/lens.js`, the last scene `direct.mjs` adds)

- **Leaving the last UI shot**: over its last 0.4 seconds the plane blurs from 0 to 12 px while a veil fades up, to black on the dark stage and to `#E6E3DE` on the light stage. Then a hard cut to the card.
- **The line**: `plan.line` (or the title, or the name), centred, 90 px, weight 500, tracking -0.02em, line height 1.1, in Geist or the plan's `font`. It fades up while un-blurring from 16 px over 0.8 seconds on an ease-out. White at 95% on the dark stage; `#1B1B18` on the light stage, or `plan.ink`.
- **The second line**: `plan.sub`, 30 px, weight 400, 28 px below. It starts 1.3 seconds in, takes 0.7 seconds, rises 8 px and stops at 55% opacity.
- **Length**: 3.2 seconds (`plan.endingLen`). `plan.ending: false` removes both the exit and the card.
- No glow, no sweep, no logo, no button, no sound.

## 9. Render settings by quality (`QUALITY` in `src/shoot.mjs`)

| | Draft (every first run) | Final (`cineshot pick <take>`) | Fine (`cineshot pick <take> --fine`) |
|---|---|---|---|
| Output | 960x540 | 1920x1080 | 1920x1080 |
| Camera frame drawn at | 960x540 (device scale 0.5) | 1920x1080 (1) | 3840x2160 (2), scaled down with Lanczos |
| Frame rate | 30 | 60 | 60 |
| Frames drawn a second | 30 | 60 | 120 |
| Motion blur | none | none | each frame is the mean of 2 sub-frames |
| UI capture scale | magnification x 0.55 | magnification x 1.1 | magnification x 2 |
| Frames handed to ffmpeg as | JPEG, quality 93 | PNG | PNG |
| Final H.264 factor (CRF) | 23 | 16 | 15 |
| Encoding | H.264 high profile, yuv420p, BT.709, AAC 192 kb/s stereo at 48 kHz, fast start | the same | the same |

- **Stills from `cineshot <plan> --stills` are drawn at draft quality**: 960x540 PNG, named `still-SS-NN-K.png` for scene `SS`, shot `NN` and the `K`th moment of that shot, counted from 1. For larger stills shoot the take's film file: `cineshot shoot <out>/takes/studio.json --stills --out <scratch>/check.mp4` gives 1920x1080, and with `--fine` 3840x2160.
- **Cuts fall on whole output frames.** Each shot's start and end are rounded to the nearest frame of the output rate, so a motion-blurred frame never mixes two shots.
- **More motion blur.** `cineshot shoot` takes `--mblur N` (1 to 16). With 2, both sub-frames are averaged (a full-frame, 360 degree shutter). With an even N of 4 or more, the first N/2 of N sub-frames are averaged, which is a 180 degree shutter with N/2 samples; `--mblur 8` takes about four times as long as `--fine`. `pick` does not pass this flag through, so shoot the take's film file directly:
  ```sh
  npx cineshot shoot <out>/takes/void.json --fine --mblur 8 --out <out>/void-fine-mblur.mp4
  ```
- **Fine is a real supersample.** Every frame is drawn at 3840x2160 and ffmpeg scales it to 1920x1080. With the two blended sub-frames that is four times the pixels and twice the frames of final. Measured on an Apple M1: about 15 seconds a second of film at final, about 84 at fine. The output file is still 1920x1080; there is no 4K file.
- Other `cineshot shoot` flags: `--scenes 1,3` shoots only those scenes of a film; `--jobs N` sets how many scenes are shot at once.
- Legibility: text in focus should be at least 24 px tall on screen at 1080p. Check it on the contact-sheet tile.

## 10. The Chrome crispness trap

**The rule: nothing between the picture and the plane's 3D transform may make Chrome draw the picture into an intermediate surface.** No clipping wrapper (`overflow: hidden`), no CSS `border-radius` on the canvas, and no `mask-image` on it: those are the three known to soften the close-up. Treat `filter` on the canvas, and anything at all on a wrapper, the same way. The one thing that is used on the canvases themselves is `opacity`: `src/browser/reveal.js` fades the UI in with it during the reveal shot, which is not a close-up, and clears it once the page is fully in.

**The reason.** The plane is a `div` the size of the flat UI (1280x720, say) that a 3D transform then magnifies up to seven times. The picture inside it is a canvas holding far more pixels than its CSS size, so that the magnified result is sharp. When any of the properties above applies, Chrome first flattens the canvas into a surface at the plane's own CSS scale, 1280x720, and only then magnifies that. The close-up is then a 1x bitmap scaled up six times: soft text, exactly the fault the capture pipeline exists to avoid. It shows only in close-ups, so a wide still looks fine and the film does not.

**What the engine does instead** (`put` in `src/browser/lens.js`):

- The slab's rounded corners are cut into the canvas's own alpha with `destination-in` and a round rect, only on the corners where the picture reaches the UI's real edge.
- The feather where the fine picture meets the coarse one is cut into the alpha with `destination-out` gradients, only on the sides that are not the UI's real edge.
- The plane itself carries the `border-radius` and the `box-shadow` (a shadow does not clip its children), and the light layer inherits the radius.
- The exit blur at the end of the last UI shot is a `filter` on the plane, on purpose: the frame is blurring out anyway.

If close-ups look soft after someone has edited the package, shoot one `xmacro` still, then look in `src/browser/lens.js` for a new wrapper, mask, radius or filter round the canvases before touching anything else.

## 11. A second trap: software compositing

A browser with no GPU (a CI runner, Playwright's headless shell) can composite in plain software, and that mode draws the tilted plane wrongly: on close shots the slab goes missing and rows come back mirrored, while the file's size and length look normal. `launch()` in `src/shoot.mjs` asks the browser how it composites and restarts one that says "software" with `--use-angle=swiftshader --enable-unsafe-swiftshader`, which draws through GL on the CPU: right, and several times slower. `npx cineshot doctor` says which the machine has. `CINESHOT_CHROME_ARGS` in the environment adds browser flags. If close stills show a missing slab or mirrored rows, this is the cause; say so and do not deliver the film.
