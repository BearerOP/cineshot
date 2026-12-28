# Styles

A style is a director. Every style films the same plan: the same things happen on the page, in the same order, for the same lengths of time. What changes is where the camera stands, which stage the page lies on, and how the film opens. A take is one style with one seed.

```sh
npx cineshot styles
```

```text
studio     light  High-key studio. A white slab on warm grey, low oblique close-ups, a thin band of focus, hard cuts.
void       dark   Black void. The dark theme under a pool of light that trails the subject, steeper angles, flags.
gallery    light  A photographer's camera: a long lens, a level plane, the frame rolled a few degrees, slow pushes.
noir       dark   The photographer's long lens on the black stage: calm, wide pools of light, one slow push a shot.
blueprint  dark   Opens on the wireframe drawing itself; its pieces rise as glass and land; then the film cuts in close.
drafting   light  The wireframe reveal on the light stage, then the studio cut.
```

`npx cineshot styles --json` prints the same list as JSON.

## The two stages

Each take uses one stage for the whole film.

- **Light stage.** The page is a white slab with rounded corners, lying on a warm light-grey ground. A wide soft shadow holds it off the ground. One soft light darkens the slab by at most 12% away from the subject. Nothing falls to black.
- **Dark stage.** The page lies in a black void, in its own dark theme, under a pool of light. The pool lies on the page, so the camera foreshortens it, and it follows the subject a moment late, like a follow spot.

## The two cameras

- **The film camera** (`studio`, `void`, `blueprint`, `drafting`). A short lens, low and close. Outside the wide shot the page is tilted back 28 to 48 degrees and rolled 8 to 18 degrees, so lines of text run diagonally and shrink into the distance. The diagonal flips at every cut. The band of focus crosses the subject.
- **The photographer's camera** (`gallery`, `noir`). A long lens and a level page, with the whole frame rolled 6 to 10 degrees. Every shot is one step wider, the subject sits 12 to 17% off centre, and the camera makes one slow push. A whole line of text is sharp at once. These are the calmer takes, and their frames work better as still images.

## The six styles

| Style | Stage | Camera | Use it for |
|---|---|---|---|
| `studio` | light | film | The default look. A light page, a product launch, anything where you want the close-ups to carry the film. |
| `void` | dark | film, 4 degrees steeper | A page with a real dark theme. More drama: most of the frame is black. Every third close shot has one side cut by a soft straight shadow. |
| `gallery` | light | photographer's | A dense page (a dashboard, a table, docs) where the film camera's close-ups show too little. Also the one to take stills from. |
| `noir` | dark | photographer's | The calm version of `void`: wider pools of light, one slow push a shot. |
| `blueprint` | dark | film, as `void` | A film that opens by showing the page being made. Adds a five second shot before everything else: [the wireframe reveal](how-it-works.md#the-wireframe-reveal). |
| `drafting` | light | film, as `studio` | The same reveal on the light stage. |

`blueprint` and `drafting` are five seconds longer than the other takes of the same plan.

## Seeds

`studio:2` is the `studio` director with another seed. Write a seed after a colon, from 1 up:

```sh
npx cineshot https://your-site.com --styles studio,studio:2,void:3
npx cineshot https://your-site.com --styles studio,void --seeds 3    # seeds 1 to 3 of both
```

A seed is not a small variation. A seed other than 1 is pushed away from seed 1 on purpose:

| | Even seeds (2, 4, …) | Odd seeds from 3 |
|---|---|---|
| First diagonal | the opposite of seed 1's | the same as seed 1's |
| Pitch | 5 degrees steeper (4 with the photographer's camera) | 5 degrees shallower (4) |
| Subject | stands back: fills 0.8 times as much | comes closer: fills 1.12 times as much |
| Place in frame | moved 7% of the frame width across | the same |

The same take is the same film on every run. The camera's numbers come from a small generator keyed on the plan's `key` (or its `name`), the style and the seed. Renaming a hand-written plan therefore gives every take new angles. A plan written from a URL carries a `key` made from the address, so its name can change freely.

## Which takes are shot when you name none

| Situation | Takes |
|---|---|
| Nothing said | `studio`, `void`, `gallery`, `blueprint`, `studio:2` |
| The planner found no dark theme on the page | `studio`, `gallery`, `drafting`, `studio:2` |
| `--light` | `studio`, `gallery`, `drafting`, `studio:2` |
| `--dark` | `void`, `noir`, `blueprint`, `void:2` |
| The plan file has `takes` | that list |

`--styles` always wins. `--dark` or `--light` together with `--styles` (or with a plan's own `takes`) keeps only the takes on that stage.

## Light pages and dark pages

A dark-stage take asks the page for its dark theme. A light-stage take asks for the light one. How it asks depends on the page:

- **A live page** (a URL) is asked through the browser's colour scheme only, the same signal as the system's dark mode (`prefers-color-scheme`). A site that follows it turns dark. A site that switches theme with a button or a class on `<html>` does not.
- **A stage of your own** (a plan whose scene is served from your folders) gets `?theme=dark` or `?theme=light` added to its address, as well as the colour scheme.

When CineShot plans a URL it loads the page in both colour schemes and compares their brightness. The result is written into the plan as `themes`:

- `["light", "dark"]`: the page darkens when asked. All styles suit it.
- `["light"]`: the page stays light. The default takes become the four light ones, and the run says so: `the page has no dark theme: light-stage takes only`. A white page under the dark stage's pool reads as a black overlay with a hole cut in it, which is why.
- `["dark"]`: the page is dark already. It keeps the usual five takes. A dark slab on the light stage is a good picture. On the `void` stage such a page can come out dim; look at the stills.

If a site has a dark theme that the colour scheme does not reach, write the plan to a file and add a `setup` step that switches it, then name the dark takes yourself. See [setup steps](plan-format.md#setup-steps).

Never force a theme the product does not have. The film's one job is to show the page as it really looks.

## Adding a style

A style is one entry in a table in the package's source. `CONTRIBUTING.md` at the root of the repository says how.
