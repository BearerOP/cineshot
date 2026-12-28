# The wireframe reveal

The `blueprint` take (dark stage) and the `drafting` take (light stage) open on one extra shot: the component's wireframe draws itself, a few of its pieces rise out of the drawing as glass and land, and the film cuts into its first close-up, where the real component performs. The shot shows a thing being made and then the thing itself, so it has to end on the real UI, and every rule below follows from that.

The reveal is two files in the package's `src/browser`: `reveal-scan.js` reads the shapes from the filmed page, and `reveal.js` draws them in the camera page and raises the glass. `src/direct.mjs` adds the shot. Paths below are inside the cineshot package; you tune the reveal from a plan, not by editing them. Four limits to know before offering a reveal take:

- **It draws the page as it stands when the reveal shot starts** (time 0 of the scene, after `setup` and `settle`). The scan runs once. A component that only appears through an action (a card that opens on hover, a toast that arrives on a press) is missing from its own reveal: the drawing shows the page without it. Use `setup` to put the component on the page first, or leave the reveal takes out for that plan.
- **A thin solid control is drawn as one solid bar until it rises.** A filled element 12 px or less across and at least four times as long (a slider's track, a slim progress bar, a rule) is drawn as a filled bar, with no outline and no parts inside it. It gets its real look only when it rises as glass or when the page comes in.
- **A rotated element is drawn as an upright box**, because the scan reads bounding boxes.
- **On a live page (a URL) the reveal frames the first screen**, or the part named with `select`, not the whole document. Its stills have been looked at on a few public pages; no film of it has been made from one. Check it with extra care.

Shoot the stills of a reveal take and look at the first five tiles before you offer it (section 7).

## Contents

1. How the shot is put together
2. The three beats
3. What is drawn
4. Which pieces become glass
5. The glass, as built
6. Tuning from a plan
7. Checking it on stills
8. Faults and their causes
9. Files

## 1. How the shot is put together

`src/direct.mjs` adds the reveal as the first shot of the first scene when the director has `reveal: true` and the scene does not say `reveal: false`:

- **Length**: 5 seconds, or `reveal.len`.
- **Every action in the plan is moved later by that length**, and the plan's beats follow the reveal unchanged, so the performance is exactly what the other takes show. The component's own idle motion does run during the reveal, because the page's clock is running.
- **Subject**: `reveal.on` if the plan gives one. With no `on` and a slab, the subject is the whole page (`"body"`) on a stage of your own; on a live page it is `select` if the plan has one, else the first screen (a rectangle the size of `ui`). With no `on` and `slab: false`, the subject is the `on` of the scene's first `wide` beat that names a selector, because with no page under it the component is the thing drawn; if there is no such beat the camera frames the page and the scan finds the root itself (section 3).
- **Camera**: tipped straight back, pitch 40, no roll and no yaw, perspective 1500 px, magnification between 0.6 and 3, a 3.5% push and a slow slide of 2% of the frame width down the page, at constant speed. A named subject fills half the frame's width (`reveal.fill`) and at most 60% of its height; the whole page fills 60% of the width and at most 75% of the height. No roll, because a drawing that is also rolled reads as noise; the tilt alone gives the depth.
- **Focus**: a deep band, 34% of the frame height, with 4 px of blur at the near reach, 9 px at the far reach and a ceiling of 10 px. The near and far ends of the drawing must still read.
- **Light**: on the dark stage a wide pool with no core (0.70 by 0.50 of the frame width); on the light stage the ordinary soft key.
- **Timings handed to the drawing**: `draw` is 50% of the length and `lift` is 36% of it.
- **Stills**: `--stills` takes five pictures of this shot, at 25, 49, 62, 80 and 98% of its length: the drawing under way, the drawing complete, the glass in the air, the glass landing as the page comes in, the settled UI.

`src/shoot.mjs` then does two things for the shot. On its first frame it runs the function in `reveal-scan.js` inside the filmed page, with the shot's `reveal` object as its options (`root` and `pieces` are the two it reads), and hands the result to `window.__reveal.build(geometry)` in the camera page. On every frame of the scene it calls `window.__reveal.at(state)` after `window.__cine.frame(state)`. During the reveal shot `state.reveal` is `{ t, len, draw, lift, pieces, root }`: `t` is seconds into the shot, `draw` and `lift` are the lengths of the first two beats in seconds. On every later frame `state.reveal` is absent, and `at` hides everything it made and puts the plane back as it found it.

### How `src/browser/reveal.js` draws

- **The drawing is one canvas the size of the frame**, placed directly after the plane and under the lens's blur layers, so the depth of field falls on it too. It is not an element lying on the plane. Every point of every mark is put through the frame's own camera matrix (`window.__m.full`, which `lens.js` sets each frame) and stroked in the frame's pixels, so a line keeps its width on screen however far back the camera tips. The canvas has the frame's device pixels, so at fine quality it is drawn at 3840x2160 like the rest of the frame.
- **Each glass face is its own canvas element**, at most seven. Its transform is the camera's matrix moved to the piece's place and height, so a piece that has landed lies exactly on the UI's own picture of it. Faces later in reading order are later in the document and paint over the ones behind.
- **Walls, shadows and marks** are drawn on the drawing canvas with the same projection.
- **The UI is only ever faded with `opacity`**, set on its two picture canvases, on the light layer, and as the alpha of the plane's shadow. No clip, mask, filter or wrapper is put on the pictures (see the crispness trap in [look.md](look.md)). When the page is fully in, the opacity is cleared.
- **It keeps no time.** Every frame is drawn from `state.reveal.t` alone, so a still at any moment is exact.

## 2. The three beats

For the default five seconds:

| Shot time | Share | Beat |
|---|---|---|
| 0 to 2.5 s | 50% (`draw`) | **The wireframe draws itself.** The outline of the UI, its words as dashes, its parts as fine outlines, its illustrations as their own strokes, and the marks round it. The UI and its slab are not in the picture. |
| 2.5 to 4.3 s | 36% (`lift`) | **The pieces rise as glass and land.** The parts a person would press or read first lift out of the drawing, hover, and come down one after another. Over the last 40% of this beat (from 3.58 s) the finished UI fades in under them and the drawing fades out. |
| 4.3 to 5.0 s | 14% | **It holds.** The glass that has landed melts away in 0.16 seconds and the real UI is left, whole and sharp. Then a hard cut to the first close-up. |

The source skill this is adapted from gives the third beat three seconds of the finished UI "alive". Here the rest of the film is that beat: the cut goes straight into the real component performing, so the hold is short on purpose. Do not lengthen the reveal to hold on the finished UI; lengthen the first beat of the plan instead.

Inside the first beat (shares of `draw`):

- Dotted floor lines run out of frame along the UI's four edges over the first 42%.
- The UI's own outline draws from 2% to 52%, and a very faint body fills it from 30%.
- The parts start in reading order (82% down the UI, 18% across) between 10% and 70%. An outline takes 24% to draw (30% for a part larger than 8% of the UI), and a word or bar sweeps in from the left over 18%.
- The marks come in between 4% and 96%: corner ticks, then the width, the height, the counts, and the call-outs for the pieces.

Inside the second beat (seconds, for a `lift` long enough to hold them):

- The pieces set off one after another in reading order, 0.05 to 0.12 seconds apart (0.27 seconds shared among them, within those limits).
- A piece fades in over 0.18 seconds on the dark stage and 0.3 seconds on the light stage, rises in 0.3 seconds, hovers, and comes down in 0.46 seconds.
- The landings are the same distance apart as the starts, in the same order, and the last piece is down 0.22 seconds before the beat ends, so no piece hovers over its own copy in a page that is fully in.
- A `lift` too short for all of that (less than about 1.3 to 1.6 seconds, by the number of pieces) is played faster, not cut. `draw` is never shorter than 0.2 seconds and `lift` never shorter than 0.4.

Order rules that the timings above keep, whatever the length:

- The drawing always starts the shot. Nothing of the finished UI shows before the last 40% of the lift.
- The finished UI never starts to come in before the last glass piece has set off and risen. A piece that sets off over a page that is already there is seen twice, once as glass and once underneath.
- Pieces land in reading order, farthest from the camera first, one step apart. From a tipped-back camera a hovering piece is drawn farther up the frame than where it lies, over the piece behind it; a piece landing long before the one hovering over it would have its words cut off.

## 3. What is drawn

`reveal-scan.js` walks everything that shows in the filmed page and returns this geometry, in UI px:

```js
{ ui: { w, h }, dark, bare, name,
  root:   { x, y, w, h, r, page },        // page: true when the root is the whole page (the slab)
  items:  [ { k: "box",  x, y, w, h, r },
            { k: "dash", x, y, w, h },     // y is the middle of the line, h the stroke's thickness
            { k: "bar",  x, y, w, h },
            { k: "ring", cx, cy, r },
            { k: "path", pts: [x, y, …], closed } ],
  pieces: [ { x, y, w, h, r, bg, under, border, borderWidth, color, tag, text } ],   // colours are [r, g, b, a] or null
  counts: { parts, words, pieces } }
```

| Kind | Read from | Drawn as |
|---|---|---|
| `root` | `reveal.on` (passed to the scan as `root`); or the whole page; or, on a page with `data-bare` (a stage of your own built for `slab: false`) and no `on`, the component itself, found by stepping down from `.set` through wrappers that have one visible child and draw nothing | The outline the drawing is built round, with the element's own corner radius (borrowed from the one child that fills it when a wrapper has none; the slab's radius when the root is the page) |
| `box` | An element with a border, a fill unlike what it lies on, a shadow or an outline; also a picture that is not a small square | Its rounded outline |
| `dash` | A word (one dash a word for up to 14 words in a text node, one a line for longer text); a field's value or placeholder | A solid dash at the middle of the line, 0.18 of the type's size thick |
| `bar` | A long thin filled element (12 px or less across, at least four times as long), or an element with a border on one side only | A solid bar: a rule, a divider, a progress track |
| `ring` | A small, roughly square icon or picture (72 px or less) | A circle |
| `path` | The strokes of an SVG larger than 44 px, up to 90 shapes, sampled along their length | The illustration's own lines, so a drawing reads as itself |

`dark` is whether `<html>` has the `dark` class (on a live page, which wears no such class, the shoot sets it from the take's stage), `bare` whether there is no slab, `name` is the page's title (24 characters at most), and `counts` feeds the marks.

Rules that the scan enforces:

- Hidden things are not drawn: `display: none`, `visibility: hidden`, or an opacity under 8% along the way.
- Things clipped by an `overflow` are cut where the clip cuts them.
- Overlays are not parts: an element or picture that covers the whole page, one more than 1.15 times the root's area, and an element blurred by 6 px or more (a glow) are left out.
- At most 400 marks are kept, the largest first. More than that makes mud. (The limit is `opts.cap` in the scan; no plan field sets it.)
- Shadow roots are walked.

How `reveal.js` draws it:

- **The drawing is fine.** The UI's outline is a 1.15 px line (with one soft 3.2 px stroke at 7% under it), the parts inside are 0.66 px, and the marks round it are 1 px, all measured on a 1920 px frame.
- **Its colour comes from the stage**: white over the dark stage, a blue-black ink (`rgb(26 30 42)`) over the light stage, at 36 to 92% opacity by kind (the floor lines faintest, the UI's outline strongest). No accent colour and no glow.
- **It is projected by the camera.** Every mark foreshortens with the plane and blurs with depth as the UI will.
- **The marks round it** sit 26 px off the UI on screen, in Geist Mono, lying on the floor: corner ticks; a rule along the top with the page's name and the root's width; a rule down the left with `HEIGHT` and its height; off the top right corner `PARTS × n`, `WORDS n  GLASS n` and, when the root has one, `RADIUS n`; and down the right side one call-out a piece (`BUTTON 120 × 40`, `FIELD`, `LINK`, `SWITCH`, `FIGURE` and so on, or `PART`), skipped when it would overprint the one above. Every figure is read from the scan.
- **The real UI is not in the picture while the drawing draws.** It arrives over the end of the second beat.

## 4. Which pieces become glass

The scan picks them, so the same component gives the same reveal every time:

- **By default**: buttons, links, fields, `select`s, `summary`s, switches, tabs, checkboxes, radios, sliders, menu items, options, editable regions, and anything whose class name says avatar, chip, badge, toggle, switch or pill. If that finds fewer than three, the pictures are added (`svg`, `img`, `canvas`, `video`); if there are still fewer than three, so are the rounded things that paint a fill, border or shadow of their own.
- **Each must be** at least 24 px each way, on screen, visible, and no larger than a sixth of the root's area. A piece larger than that is not a piece, it is the UI.
- **Outermost only.** A field rises with the button inside it; the button is not a piece of its own. Of things stacked on one spot (rings round a medal), the largest is kept.
- **At most seven**, the largest, in reading order: rows first, then left to right.
- For each piece the scan records its box and radius, its own fill (the middle colour of a gradient), the colour it lies on, its border and border width, its text colour, its tag or role, and its first 48 characters of text.

Name the pieces yourself with `reveal.pieces` (a selector or a list of selectors) when the default picks the wrong things, for example a decorative badge instead of the main button. Two or three pieces are usually stronger than seven.

## 5. The glass, as built

These came from director's notes on real takes in the source skill; this is how `src/browser/reveal.js` meets them.

- **The glass is dense, in the piece's own colour.** A face is filled with the piece's own fill (or, when it has none, the colour it lies on), and the UI's own picture of the piece is drawn on top of that, so a blue button rises as the blue button. The face is 93% opaque in the air and fully opaque once it lies on the page.
- **A piece has a body.** Its wall hangs from the face down to the plane, up to 14 UI px for a piece 48 px high or less and 18 UI px for a larger one. The wall takes its tone from what the face shows along its near edge: 13% lighter for a near-black piece, 13% deeper for a light one, 26% deeper for anything between. Only the walls that face the camera are drawn, and a thin line of light runs along the foot of the nearest one.
- **In the air** every piece hovers 50 UI px above the plane, all at the same height. The face carries a faint sheen (10% white at its far edge, 5% black at its near edge) and a fine edge line (10% black on a light piece, 16% white on a dark one); both are gone by the time it lies on the page.
- **A picture with no body of its own** (no fill, no border, a radius under 4 px) rises as a tile with rounded corners, 12% of its smaller side and at most 18 px.
- **The shadow under a piece is soft, close and faint**: the piece's own outline on the plane, dropped at most 8 UI px toward the camera and blurred 3 to 12 px, at up to 50% black on the dark stage and 20% on the light.
- **The piece melts into the page after it lands.** The landed glass and the real UI differ by a fraction of a pixel, so the glass stays over the page until the page is fully in and then fades in 0.16 seconds, which hides the flicker of text that a hard swap shows.
- **Nothing is added that the component does not have**: no device frame, no reflections of a room, no coloured rim light.

## 6. Tuning from a plan

```json
"scene": {
  "reveal": {
    "on": "#card",
    "fill": 0.42,
    "pieces": ["#publish"],
    "len": 6
  }
}
```

`on` is what the outline is drawn round and what the camera frames. `fill` is the share of the frame width that subject fills (0.5 by default, 0.6 for the whole page). `pieces` names the parts that rise as glass. `len` is the shot's length in seconds; the plan's actions move later by this much.

- `reveal: false` on the scene leaves the reveal out of that plan. `blueprint` is then a dark-stage take with the film camera at `void`'s steeper angles (it has the same extra 4 degrees of pitch) but its own seed, so its own cameras, and `drafting` is a light-stage take with `studio`'s camera and its own seed.
- With no `on` and a slab, the camera frames the whole page and the root is the page. With no `on` and `slab: false`, see "Subject" in section 1.
- The split between the beats is fixed in `src/direct.mjs` (`draw` is 50% of the length, `lift` 36%, and the hold is what is left). To change it for one plan, the plan must be a `.mjs` module: edit the first shot's `reveal.draw` and `reveal.lift` (seconds) in its `tweak(film)` hook.
- Only the first scene of a reel gets a reveal.
- A scene that sets `from` (see [plan-format.md](plan-format.md)) and has a reveal is drawn as the page stands `len` seconds before the point it joins at, not as it stands at the join.

## 7. Checking it on stills

```sh
npx cineshot <url or plan> --stills --styles blueprint,drafting --out <dir>
```

Read `<dir>/takes/blueprint.sheet.jpg` and `drafting.sheet.jpg`. The first five tiles are the reveal:

1. **25%**: the drawing under way. Lines are fine; nothing of the real UI shows; the outline is not cut by the frame.
2. **49%**: the drawing complete, with its marks. Words are dashes, parts are outlines, the illustration is recognisably itself. It is not a mess: if it is, name a smaller `on` or the component has too much on it for a reveal.
3. **62%**: glass in the air. Each piece is its own colour and has a wall; none is a white slab; the page is not in yet.
4. **80%**: landing. The pieces are down or nearly down and the page is a little over halfway in. No piece shows twice.
5. **98%**: the real UI, whole, sharp, complete in frame, with no glass and no drawing left.

Then the cut: the sixth tile is the first close-up and must be the same UI in the same state. In a still the scan is run at the first still's moment, and in a film at the shot's first frame; if the component moves while idle, check the film's own first frames as well.

Scale the look checks in the main skill to this shot: one thing to look at in each beat, a tilted plane, and on the dark stage a frame that is mostly black.

## 8. Faults and their causes

| Looks like | Likely cause | Fix |
|---|---|---|
| The plain UI from a tipped-back camera, no drawing | The scan returned nothing or threw (a page error in the log), or `src/browser/comp.html` no longer loads `src/browser/reveal.js` | Read the log for `page error` or `compositor error`; check `src/browser/comp.html` |
| The component is missing from the drawing | It is not on the page at the scene's time 0: an action brings it in | Put it on the page in `setup`, or drop the reveal takes for this plan |
| A control is one solid bar in the drawing | It is 12 px or less across and filled, so the scan reads it as a bar | Nothing in a plan changes this; name it in `reveal.pieces` so it at least rises as itself |
| A white slab under a light piece | The piece has no fill of its own and the colour under it was read as white | Name a better piece with `reveal.pieces` (the element that carries the fill) |
| A piece appears in four or five frames | A very short `reveal.len` makes the lift play faster | A longer `reveal.len` |
| A one-frame flicker of text as the glass goes | The landed glass and the page differ by a fraction of a pixel | The melt (0.16 s) is there to hide it; check that `reveal.len` leaves a hold after the lift |
| A piece shown twice | The component moved between the scan and the lift, so the glass is where the piece was | Hold the component still during the reveal (start its first action later), or name pieces that do not move |
| The wrong things rise | The default picked decoration | `reveal.pieces` |
| The drawing is mud | Too many marks | A smaller `reveal.on`, or fewer pieces of content in the scene |
| A rotated element is drawn as an upright box | The scan reads bounding boxes | Keep leans small; do not make a rotated element a piece |
| Close-ups after the reveal are soft | Something put a clip, mask, filter or wrapper on the UI's pictures | See the crispness trap in [look.md](look.md); `src/browser/reveal.js` uses `opacity` only |

## 9. Files

| File | What it is |
|---|---|
| `src/browser/reveal-scan.js` | One arrow function, evaluated in the filmed page. It must stay a single function expression: `src/shoot.mjs` strips full-line comments and a trailing semicolon and wraps the rest in a call. It only reads the page. |
| `src/browser/reveal.js` | Loaded by `src/browser/comp.html` after `src/browser/lens.js`. It defines `window.__reveal` with `build(geometry)` (called once, with the scan's result) and `at(state)` (called every frame of the scene, after `__cine.frame`). It keeps no time of its own: every frame is drawn from `state.reveal.t`. |
| `src/direct.mjs` | Adds the reveal shot (search for `style.reveal`) and sets its subject, camera, focus, light, timings and still moments. |
| `src/shoot.mjs` | Runs the scan on the shot's first frame and passes `state.reveal` on each frame. |
