# Showcase

Twelve components filmed from a site's own source, and a reel cut out of them. This is cineshot's source mode:
a scene mounts the real component on a page of a fixed size, a plan says what happens and what to look at.

```sh
pnpm install                              # at the repository root
pnpm build                                # bundle every scene into dist/ (or: pnpm build mailbox --no-css)
pnpm film plans/mailbox.mjs --stills      # contact sheets of every take, in seconds
pnpm film plans/mailbox.mjs               # draft takes and a page to choose on, in cineshot-out/mailbox
pnpm films --quality draft mailbox        # shoot the chosen take and hand it to ../web/public/films
pnpm films                                # every film at 1920x1080, 60 fps (slow)
```

The components come from a Next.js portfolio that is not part of this repository. `CINESHOT_SITE` names its
folder; without it, `../next-portfolio` beside this repository is used. The site's own Tailwind writes the CSS
and its `node_modules` supply React, so install the site's dependencies first.

| Path | What it is |
|---|---|
| `site.mjs` | Where the site is, and the `serve` list every plan uses: `dist/`, then the site's `public/`. |
| `build.mjs` | esbuild + the site's Tailwind → `dist/<scene>.html`. |
| `scenes/<name>.jsx`, `.css` | One page a component. `.set` fills the page and centres its child. |
| `shims/` | Stand-ins for modules the stage cannot load, named for the module with `+` for `/`. |
| `stage.css` | The bare page every scene stands on. The fonts are the engine's, at `/fonts/…`. |
| `plans/<name>.mjs` | One plan a film. `plans/reel.mjs` cuts ten of them together with `from`. |
| `films.mjs` | Shoots the chosen take of each film and rewrites `../web/public/films/manifest.json`. |
