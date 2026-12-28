# Notice

CineShot's look and its wireframe reveal are adapted from two public skills, both under the MIT License. A skill here means a set of written instructions for a coding agent. Their taste and their hard-won rules were kept. The engine that carries them out (`packages/cineshot/src`) is this project's own code, and the instructions were rewritten for it in `docs/` and in `packages/cineshot/skill/`.

CineShot itself is under the MIT License; see `LICENSE`.

## cinematic-shot

- Skill: `cinematic-shot` (`skills/cinematic-shot`: `SKILL.md`, `references/look.md`, `references/shot-list-example.md`)
- Author: Yiwei Ho
- Source: the `1weiho/cinematic-shot` repository (installed with `npx skills add 1weiho/cinematic-shot`)
- Licence: MIT

> Copyright (c) 2026 Yiwei Ho

What CineShot took from it: the look (a low, oblique close-up camera, a thin band of focus, a slow motivated drift, hard cuts on the action, no cursor, no music), the two stages (a black void and a high-key studio), the shot scales and their camera, depth-of-field and light values, the closing line of type, and the checklist for judging stills. In this project that is the `studio`, `void`, `gallery` and `noir` styles (`src/direct.mjs`), the compositor (`src/browser/lens.js`), and the skill's `references/look.md`.

## ui-wireframe-reveal

- Skill: `ui-wireframe-reveal` (`skills/ui-wireframe-reveal`: `SKILL.md`, `references/tuning.md`, `references/rebuilding-a-ui.md`)
- Author: Will Phan
- Source: the `willdphan/willphan-skills` repository (installed with `npx skills add willdphan/willphan-skills`)
- Licence: MIT

> Copyright (c) 2026 Will Phan

What CineShot took from it: the reveal's beats (the wireframe draws itself, pieces rise as glass and land, the finished UI holds), what the wireframe draws (words as dashes, parts as outlines, icons as their own paths), which pieces become glass, the glass rules, the order rules between the beats, and the habit of showing stills before any render. In this project that is the `blueprint` and `drafting` styles (`src/browser/reveal-scan.js`, `src/browser/reveal.js`), and the skill's `references/reveal.md`.

## The MIT License

Both skills are distributed under these terms, each with its own copyright line above:

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
