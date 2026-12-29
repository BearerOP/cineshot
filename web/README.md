# web

The CineShot site: home, gallery and docs. Next.js (App Router), exported as static files, plus one function: `../api/preview.mjs`.

```bash
pnpm --filter web dev      # http://localhost:3000
pnpm --filter web build    # writes web/out
```

- **Films**: `public/films/manifest.json` and the files it names. Replace them and build again; nothing about them is written in the code.
- **Docs**: the markdown in `../docs`, read when the site is built. The sidebar order is in `src/lib/docs.ts`.
- **The address field on the home page**: `../api/preview.mjs` reads the title, share picture and icon of the public page someone types. Vercel caches each answer for up to a day; nothing else is stored. Vercel runs it beside the static files. In development `src/app/api/preview/route.dev.ts` serves the same code, and `*.dev.ts` files are left out of a build. On a host without functions the rest of the page works, and the field says the site couldn't be read. Its tests are in `test/`.
- **Styles**: names and blurbs are copied from `packages/cineshot/src/direct.mjs` by `scripts/sync.mjs`, which runs before `dev` and `build`.
- **Search and shared links**: `src/lib/meta.ts` gives each page its title, description, address and card; the docs' descriptions are in `src/lib/docs.ts`. The card is `public/og.jpg`.
- **Light and dark**: the site is light until a visitor presses the button in the header; `src/lib/theme.ts` keeps the choice in their browser. The colours of both themes are at the top of `src/app/globals.css`, and the film set's are in `src/components/shoot/shoot.css`.
- **Type**: Geist and Geist Mono, with one word of each heading in Instrument Serif italic (`src/lib/accent.mjs` picks it). All three are served from `src/fonts`, with their licence in `OFL.txt`.
- **Addresses**: `src/lib/site.ts` holds the repository URL and the site URL. `NEXT_PUBLIC_SITE_URL` sets the site URL for a build; `NEXT_PUBLIC_BASE_PATH` serves the site under a folder (GitHub Pages).

On Vercel: the root directory is the repository, and `../vercel.json` sets the rest. Do not set it to `web`, or the function is left out.
