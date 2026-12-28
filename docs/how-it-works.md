# How it works

CineShot does not record a screen. It draws every frame of the film by itself, one at a time, for an exact moment. This page says how, and where the method is weak.

## Two pages, two passes

Each scene uses two pages in headless Chrome.

1. **The stage.** Your page, flat, at its own size (1280x800 unless you say otherwise). It is never tilted, scaled or restyled, so it behaves exactly as it does in a browser.
2. **The compositor.** A page of CineShot's own, the size of the film's frame (1920x1080). It holds a plane, a camera, the blur, the light and the ground.

For every frame:

1. Any action that is due happens on the stage: the pointer moves, a button is pressed, a key is typed.
2. The stage's clock is stepped forward by one frame.
3. The compositor works out which part of the flat page the camera can see for this frame.
4. That part of the stage is photographed through the Chrome DevTools Protocol, at the magnification the shot needs. A close-up at 5 times is photographed at 5 times, with real pixels; a 1x screenshot is never scaled up.
5. The picture is drawn onto the plane in the compositor. The plane is set in 3D from the camera's numbers. The blur and the light are laid over it.
6. The compositor is photographed, and that picture is piped to ffmpeg as one frame of video.

Scenes are encoded one by one, then joined, given film grain and sound, and written as H.264 with AAC audio.

When one picture of everything the camera can see would be too large (more than 5, 14 or 30 million pixels at draft, final and fine quality), two are taken: the whole page coarse, and the part round the subject fine, laid over it with a soft 20 px edge.

## The fake clock

A film at 60 frames a second needs a frame every 16.7 ms of the page's time. Drawing one takes far longer than that. So the stage does not run in real time. After it has loaded, its clock is frozen, and from then on time moves only when CineShot steps it:

- **Timers and dates** (`setTimeout`, `setInterval`, `Date`, `performance.now`) run on Playwright's fake clock.
- **Animation frames.** `requestAnimationFrame` is replaced. Callbacks wait in a queue and run exactly once for each stepped frame.
- **CSS animations, transitions and the Web Animations API.** Every animation on the page is paused, and its `currentTime` is moved forward by the frame's length at each step.
- **Random numbers.** `Math.random` in the page is seeded.

The result: every frame is a function of its time alone. No frame is dropped however slow the machine is, a still at any moment is exact, and a slow machine makes the same film as a fast one, only later.

What the clock does not reach:

- **Video, GIFs, and embedded frames from other sites** play on the browser's own time. A page that has them moving cannot be held.
- **Animations driven by scrolling** have no time to set, and are left to follow the page.
- **A looping CSS animation that was already running** when the clock froze keeps the phase it had reached during loading, which is real time. Its starting point can differ by a few frames between runs.

Two draft runs of the same plan have been seen to differ in file size by about 0.6% (382,466 and 384,651 bytes). Nobody has looked into why. So "the same film on every run" is the design, and has not been confirmed to the byte.

## The camera

The plane is the size of the flat page. The camera's numbers place it: a look point on the page, a magnification, a pitch (tilt back), a roll in its own surface, a yaw, a perspective distance, and where on the frame the look point sits. Each shot is one slow move: a drift of a few percent of the frame width, a push of 2 to 4 percent, a degree or two of turn. The camera arrives over the first third of the shot and then keeps drifting at a constant speed. It is still moving at the cut.

A plan gives beats: what to look at, for how long, at which of four scales. A style turns each beat into those camera numbers, drawn from ranges by a seeded generator. That is why one plan gives several different films, and why the same take is the same film each time. The ranges are in [Styles](styles.md).

### Depth of field

The blur is not computed from depth for each pixel. It is eight full-frame layers, each a `backdrop-filter: blur()` masked by a linear gradient, at 1, 2.2, 4, 6.5, 10, 15, 21 and 28 px. The gradients run along the direction in which the tilted plane recedes. So there is a sharp band across the frame through the subject, and blur grows steadily with distance from the band on both sides: nearer than the subject, and farther.

| Scale | Sharp band (share of frame height) | Blur near | Blur far |
|---|---|---|---|
| `xmacro` | 7% | 13 px | 20 px |
| `macro` | 12% | 9 px | 16 px |
| `medium` | 22% | 6 px | 11 px |
| `wide` | 60% | 2 px | 5 px |

This is cheap and looks right for a flat page, because on a tilted plane depth really does change linearly up the frame. It is wrong for anything else. There is one plane; a modal does not float above the page behind it, and nothing can be in front of anything.

A plane that is not tilted has no depth and gets no blur.

### Light

On the dark stage the light is a pair of radial gradients drawn on the plane, so the camera foreshortens it with the page. It follows the average of where the focus was over the last 0.4 seconds, which makes it trail a change of focus. On the light stage one soft gradient darkens the slab by at most 12%.

No colour correction is applied. The page's colours are its own.

## The Chrome sharpness trap

This is the one piece of the compositor that is easy to break.

The plane is a `div` the size of the flat page, say 1280x800 in CSS px. A 3D transform magnifies it up to 7 times. The picture on it is a `<canvas>` that holds far more pixels than its CSS size, so that the magnified result is sharp.

Chrome will keep those pixels only if it can draw the canvas straight through the 3D transform. If anything between the canvas and the transform needs an intermediate surface, Chrome first flattens the canvas into a bitmap at the plane's CSS size, 1280x800, and then magnifies that. The close-up becomes a 1x screenshot scaled up 6 times: soft text. A wide shot still looks fine, so the fault shows only in close-ups.

Three things are known to cause it: a wrapper with `overflow: hidden`, a CSS `border-radius` on the canvas, and a `mask-image` on the canvas. A `filter` on the canvas should be treated the same way.

So the compositor does these by hand:

- **Rounded corners** are cut into the canvas's own pixels, with a round rectangle and `destination-in`, only at corners where the picture reaches the page's real edge.
- **The soft edge** between the fine picture and the coarse one is cut into the fine picture's alpha with gradients.
- **The slab's radius and shadow** are on the plane itself. A `box-shadow` does not clip its children.
- **Opacity** is the one property set on the canvases, during the wireframe reveal, which is not a close-up.

If close-ups ever look soft after a change, look for a new wrapper, mask, radius or filter round the canvases in `packages/cineshot/src/browser/lens.js` before anything else.

A second trap is in the browser, not the code. Chrome with no GPU can composite in plain software, and that mode draws the tilted plane wrongly: the slab goes missing and rows come back mirrored. CineShot asks the browser how it composites and, if needed, restarts it drawing through GL on the CPU. `cineshot doctor` says which you have. See [GitHub workflow](github-workflow.md#why-the-workflow-sets-chrome-flags).

## Live pages and still pages

A page you give by URL is a page CineShot did not write. Three things are different for it.

**Loading.** CineShot does not wait for the network to go idle, because pages with analytics never do. It waits for the page's `load` event (15 seconds at most), for requests to go quiet, and for fonts. It scrolls down and back once so lazy pictures load. It presses the accept button of a consent banner if it finds one, and hides a banner that will not close. It hides well-known chat widgets and whatever you name with `--hide`. It pauses every video on an early frame. Then it waits for the picture to stop changing, 3 seconds at most. This takes 3 to 20 seconds a page.

**It is fenced in.** Clicks on links that lead to another page are stopped. Forms do not submit. Popups are closed. A navigation that still gets out is answered with "no content", which keeps the page.

**It is tested before filming.** With the clock frozen, CineShot takes two small pictures 300 ms apart, then steps one second of the page's time and takes a third.

- If the first two differ by more than 0.1% of their pixels, something moves on a clock that cannot be held: a video, a GIF, an embedded frame.
- If stepping throws an error in the page, it cannot be stepped.
- If the third differs from the second, the page moves by itself with nothing asked of it: a carousel, a WebGL scene.

In any of those cases the scene is filmed as **stills**: one sharp picture for each shot, covering everything the camera sees across that shot, at the closest magnification the shot reaches. The camera, the focus and the light still move. The page does not, and the plan's actions are skipped. The run says so:

```text
scene 1: filmed as stills (it moves by itself, with nothing asked of it): one sharp picture a shot, only the camera moves; 3 actions skipped
```

Otherwise the page is filmed **live**: it performs on the film's clock, as a stage of your own does.

The reason for the rule is honesty about the method. A page whose pixels change by themselves gives a different film on each run, and a page that cannot be stepped can tear between frames. A still page under a moving camera is a weaker film and a correct one. `--tier live` or `--tier still` overrides the test.

## The automatic plan

`cineshot <url>` writes a plan before it films. `cineshot plan <url>` writes the same plan to a file.

1. **The subject.** `--select` if given. Otherwise the most card-like region near the top of the page, or the viewport if nothing stands out.
2. **What is there.** Controls, headings, repeated cards, forms, pictures, the opening lines of text. Things in the navigation and footer count for less.
3. **What reacts.** The six likeliest controls are really hovered, and a picture of each is compared before and after.
4. **One press at most.** Tried on up to two candidates, switches and tabs first. Never a link, a form's submit button, or a control whose label reads like delete, buy, sign in or send. The press is kept only if the address did not change, something visibly changed, and the page was not rearranged.
5. **Typing.** Only into a plain text, search, email or URL field, with neutral words such as `hello@example.com` or `Alex Morgan`. Nothing is submitted.
6. **Three to five beats, 10 to 14 seconds.** A close opener on the control that reacted (or the headline), a medium shot of a group, another detail, and a wide shot of the subject.
7. **A second load, in the dark colour scheme.** Every selector must match exactly one element again. One that does not is replaced by the rectangle that was measured. The brightness of the two loads says whether the page has a dark theme.

If any step after loading fails, the plan falls back to three plain beats on what the viewport shows.

Planning loads the page twice. Each take then loads it again. Planning has taken 7 seconds for a local file and 50 to 75 seconds for a public page on a busy machine.

## The wireframe reveal

The `blueprint` and `drafting` styles add one shot before the film, five seconds long, from a camera tipped straight back at 40 degrees.

| Time | What happens |
|---|---|
| 0 to 2.5 s | **The wireframe draws itself.** The page's outline, its words as dashes, its parts as fine outlines, its icons as circles, its larger SVG drawings as their own strokes, with measurements round the edge. |
| 2.5 to 4.3 s | **Pieces rise as glass and land.** Up to seven parts that a person would press or read first lift 50 px off the drawing, each in its own colour with a wall under it, and come down in reading order. The real page fades in under them over the last 40% of this beat. |
| 4.3 to 5.0 s | **It holds.** The glass melts into the real page. Hard cut to the first close-up. |

How it is made: a script runs once in the stage and reads the bounding boxes, radii, colours and text positions of everything visible. The compositor draws those shapes on a canvas the size of the frame, putting every point through the same camera matrix as the plane, so the lines stay fine however the camera is tipped. Each glass piece is its own small canvas.

Every action in the plan is moved later by the length of the reveal, so the performance is the same as in the other takes.

What it gets wrong:

- **It draws the page as it stands at time zero.** Something that only appears after an action is missing from the drawing.
- **A rotated element is drawn as an upright box**, because only bounding boxes are read.
- **A thin filled control** (12 px or less across) is drawn as one solid bar.
- **On a live page** the reveal frames the first screen, or the part named with `--select`. Its stills were looked at on three public pages and no film of it was made from one; it is the least-tested part of URL mode.

Tune it from a plan file with `"reveal": { "on": "#card", "fill": 0.42, "pieces": ["#publish"], "len": 6 }` on the scene, or leave it out with `"reveal": false`.

## Sound

The stage's `AudioContext` is replaced by an offline one on the film's clock. Whatever the page plays through the Web Audio API is rendered at the end of the scene and mixed into the film at 48 kHz stereo. Nothing else is recorded and nothing is added: no music, and the closing card is silent. See [Limits](limits.md#sound).

## The three qualities

| | Draft | Final | Fine |
|---|---|---|---|
| File | 960x540, 30 fps | 1920x1080, 60 fps | 1920x1080, 60 fps |
| Frames drawn at | 960x540 | 1920x1080 | 3840x2160, scaled down |
| Frames drawn a second | 30 | 60 | 120, blended in pairs |
| Page photographed at | magnification x 0.55 | x 1.1 | x 2 |
| H.264 quality (CRF) | 23 | 16 | 15 |

Fine was checked by instrumenting the frames handed to ffmpeg: 3840x2160, 120 a second, and a 1920x1080 file at 60 fps out.
