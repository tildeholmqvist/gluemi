# Gluemi

**Live: [tildeholmqvist.github.io/gluemi](https://tildeholmqvist.github.io/gluemi/)**

*your life, edited.*

> Gluemi was called **Scraply** until December 2026. Work saved in your browser under the old name moves over by itself the first time you open Gluemi.

A digital scrapbook studio. Pick a format, start from a template and make it yours with your own photos, die-cut stickers, patterned papers and editorial type.

[![Tests](https://github.com/tildeholmqvist/gluemi/actions/workflows/test.yml/badge.svg)](https://github.com/tildeholmqvist/gluemi/actions/workflows/test.yml)

## Features
- **Four formats:** book (with as many spreads as you like), folded card (front + inside), postcard (front + back) and 9:16 story
- **Templates:** 34 starting points, from birthday invites and foil-balloon stories to love letters, summer trips, save the date and a year in review, plus calm tonal ones built around one or two colours (cobalt notes, pink & cocoa, sage & cream, a red photo diary)
- **Photos:** 23 shapes and frames (starburst, blob, arch, polaroid, cobalt border, film strip, photobooth strips for 3 or 4 photos, digital camera, music player, gold locket and more) and 9 effects (duotone, halftone, riso grain, B&W)
- **AI cut-out:** remove the background from a photo in the browser, so it gets a die-cut edge
- **Stickers:** about 350 hand-drawn SVG stickers in 14 collections, many with editable text, plus about 260 emoji and your own PNG uploads
- **Edges:** die-cut white outline or flat, per sticker or globally
- **Papers and palettes:** 80+ papers and backgrounds (denim, glitter, toile, tartan, cork, crumpled paper, airmail borders, blue grid paper, polka dots, grainy tonal papers…), torn corner pieces and 18 colour palettes
- **Text:** 26 styles, editable right on the page, including textured magazine cut-out letters, foil balloon letters, keycaps, neon and label maker
- **Editing:** drag, rotate, resize, snap guides, arrow-key nudging, undo, pinch and rotate on touch
- **Export:** PNG, PDF and all book spreads as one PDF
- **Share link:** the layout, text and stickers are packed into the URL
- **Projects and backups:** several projects per format, each with a name you can change; save one (“Save project file”) or back up everything as a `.gluemi` file with the photos inside, and open it again in Gluemi on any device (on iPhone through Save to Files)
- **Installable app that works offline:** add Gluemi to your home screen or dock; after the first visit it opens without internet
- **Private by design:** no accounts, no cookies, no analytics. Work stays in your browser ([privacy](https://tildeholmqvist.github.io/gluemi/privacy.html))

## Screenshots
<!-- Add the images to /screenshots with these file names, or change the paths below. -->

| The cover | The studio |
| --- | --- |
| ![The Gluemi homepage with the cut-out GLUEMI masthead](screenshots/hero.png) | ![The studio with a book spread and the tool panel](screenshots/studio.png) |

| A finished spread | On mobile |
| --- | --- |
| ![A finished scrapbook spread with photos, stickers and torn paper](screenshots/spread.png) | ![The studio on a phone, with the tab bar at the bottom](screenshots/mobile.png) |

## Install the app
Gluemi is a Progressive Web App: it can be installed like an app, opens in its own window and works offline after the first visit.

- **iPhone and iPad (Safari):** tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** tap **Install app** in the page footer, or **⋮ → Install app**.
- **Mac, Windows, Linux (Chrome or Edge):** click **Install app** in the page footer, or the install icon at the end of the address bar.
- **Mac (Safari 17+):** **File → Add to Dock**.

Offline, everything you have already used keeps working: the studio, your pages, templates, stickers, and the typefaces, emoji, export tools and cut-out model once they have been loaded. Things that need a first download (the AI cut-out, an emoji you haven't used) say so and work again when you are back online. When a new version is out, a small note offers **Refresh**.

## How it is built
Plain HTML, CSS and JavaScript. No framework and no build step: the files in the repository are exactly what GitHub Pages serves.

| File | What it holds |
| --- | --- |
| `index.html` | The page: hero, format picker, studio, dialogs, meta tags, and the hidden SVG filters (die-cut edge, duotone) |
| `style.css` | All styles. Theme colours are CSS variables in `:root`; the studio uses darker ones |
| `app.js` | All logic, in sections marked `/* ===== … ===== */`: formats and templates, stickers, papers, rendering, editing, export, share links, cut-out |
| `privacy.html` | The privacy page |
| `404.html` | The "page not found" page. Self-contained, because GitHub Pages serves it at any missing path |
| `manifest.webmanifest` | The app manifest: name, colours and icons, so Gluemi can be installed |
| `sw.js` | The service worker: keeps the app on the device so it opens offline, and caches CDN files after their first use. **Bump `CACHE_VERSION` in it on every deploy** |
| `assets/` | Favicons, app icons (192, 512 and a maskable 512), self-hosted fonts and the social sharing image (`og-image.png`, 1200×630) |
| `tools/app-icon.html` | The source of the app icons. Open it with `?size=512` (add `&mask=1` for the maskable one) and screenshot the square |
| `tools/screenshots.mjs` | Makes the install-dialog screenshots in `assets/screenshots/` (1280×800 desktop, 750×1334 phone). Run `node tools/screenshots.mjs` while `npm start` is running |
| `tools/og-image.html` | The source of the sharing image. Open it in Chrome at 1200×630 and screenshot it to make a new one |
| `sitemap.xml`, `robots.txt` | For search engines |
| `tests/` | Playwright tests, and `serve.js`, a small static server the tests use |

How the studio works, in short:
- Every page is a list of items (photo, sticker, text, paper) with a position, rotation and scale. `inner()` turns an item into HTML.
- Stickers are inline SVG. Die-cut edges come from an SVG filter, and each sticker is drawn once into a PNG cache so the page stays fast.
- Templates are short arrays, expanded by `mkItem()`.
- Work is saved in `localStorage`. Share links compress the project into the part of the URL after `#`, which never reaches a server.

## Dependencies
Nothing is installed to run the site. A few libraries load from public CDNs, at pinned versions, and only when they are needed:

| Library | Version | Used for | Loaded from | Integrity |
| --- | --- | --- | --- | --- |
| [html-to-image](https://github.com/bubkoo/html-to-image) | 1.11.11 | PNG export | jsDelivr | SRI (sha384) |
| [jsPDF](https://github.com/parallax/jsPDF) | 2.5.1 | PDF export | cdnjs | SRI (sha384) |
| [@imgly/background-removal](https://github.com/imgly/background-removal-js) | 1.4.5 | AI cut-out | jsDelivr (+ model from img.ly) | Pinned version* |
| [@mediapipe/tasks-vision](https://ai.google.dev/edge/mediapipe) | 0.10.14 | Backup cut-out | jsDelivr (+ model v1 from Google Cloud Storage) | Pinned version* |
| [Twemoji](https://github.com/jdecked/twemoji) (`@twemoji/svg`) | 15.0.0 | Emoji stickers (graphics CC-BY 4.0) | jsDelivr | Pinned version; each SVG is checked before use* |
| [Google Fonts](https://fonts.google.com) | – | The decorative typefaces (SIL Open Font License), requested after the first view | Google Fonts | Not possible* |
| Self-hosted fonts | – | Instrument Sans, Instrument Serif and Courier Prime, and the hero letters' typefaces cut down to G L U E M I (SIL Open Font License) | This site (`assets/fonts`) | Same origin |

Once a CDN file has been used, the service worker keeps a copy on the device, so it also works offline. Files at a pinned version are served from that copy; the Google Fonts stylesheet is refreshed in the background.

\* Subresource Integrity only works for files that never change. The cut-out libraries load as ES modules with `import()`, which has no integrity option, and they fetch further files of their own. Google Fonts sends different CSS to different browsers. For these, the version is pinned instead.

To update html-to-image or jsPDF: change the URL in `app.js` (section `LIBS`), then compute the new hash and put it in `SRI`:
```sh
curl -sL <url> | openssl dgst -sha384 -binary | openssl base64 -A
```

For development only (not part of the site): [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core) for the tests, listed in `package.json`.

## Run locally
Either:
- open the folder in VS Code and start `index.html` with the **Live Server** extension, or
- with Node.js 20 or newer: `npm install`, then `npm start`, and open http://127.0.0.1:4173/

## Tests
The tests use [Playwright](https://playwright.dev) and run in Chromium twice: at desktop size and on a phone-sized viewport (Pixel 7).

```sh
npm install                          # once
npx playwright install chromium      # once: downloads the test browser
npm test                             # all tests, desktop + mobile
npm run test:desktop                 # or only one of them
npm run test:mobile
npm run report                       # open the HTML report of the last run
```

What they cover:
- **Smoke** (`tests/smoke.spec.js`): the page loads without console errors; every format and surface opens; a sticker and an emoji can be added and survive a reload; export gives a real PNG and PDF; friendly messages when the export library can't load, a file isn't an image, storage is full or a share link is broken; meta tags, icons, sitemap, privacy and 404 pages.
- **Unit** (`tests/unit.spec.js`): pure functions in `app.js`: share link pack/unpack, the clip-path generators (torn, wavy, corners, burst, blob, heart), `mkItem`, `esc`, `emoCode`, that every template only uses things that exist, and that sticker SVG ids never clash.
- **Template previews** (`tests/previews.spec.js`): the front-page carousels: captions, lazy rendering, hover auto-play that pauses over the controls, arrows, dots and arrow keys, no auto-play on touch or with reduced motion, a real touch swipe, 44px dots, and that a click opens exactly that template.
- **Tonal templates** (`tests/tonal.spec.js`): each format has its tonal template, built from things that exist and with a photo frame; the new papers, photobooth frames, keycaps and crayon/note stickers are in the panels; keycaps give one key per letter; the templates use binder clips and a border in their own colour; a photobooth strip fills one cell at a time, keeps a photo when it changes frame, and only accepts image cells from files and links.
- **Name** (`tests/brand.spec.js`): the hero spells GLUEMI and every letter can come out in either case, the self-hosted hero typefaces have every glyph of `GLUEMIgluemi`, and data saved under the old Scraply keys moves to the new ones without overwriting anything.
- **App and offline** (`tests/pwa.spec.js`): the manifest and its icons, that `sw.js` precaches files that exist (every font included), that it registers only after load, that the page, the studio and the 404 page open offline after the first visit, the "New version available" note, the install button and the one-time iOS tip, and the offline messages.
- **Start-up** (`tests/startup.spec.js`): the studio is only built when needed, nothing is rasterized at start, and the hero uses only self-hosted typefaces.
- **Accessibility** (`tests/a11y.spec.js`): axe-core (WCAG 2.1 A/AA) on the page, every tool panel, the export dialog, privacy and 404; keyboard use of dialogs and tabs; visible focus; the skip link; reduced motion.

The tests need an internet connection, because export and emoji load from CDNs.

### Continuous integration
`.github/workflows/test.yml` runs all tests on GitHub Actions on every push and pull request. A red ✗ next to a commit means a test failed: open the run and download the `playwright-report` artifact to see what happened, with screenshots and a trace.

## Deploy and roll back
The site is deployed by GitHub Pages from the `main` branch. Every push to `main` goes live within a minute or two.

**Before every deploy, bump `CACHE_VERSION` in `sw.js`** (for example `'v3'` → `'v4'`). Installed apps and returning visitors run from the copy on their device; a changed `sw.js` is how their browser learns there is a new version, and then they see **New version available – Refresh**. Without the bump they keep the old version. On pull requests, CI fails if the app's files changed but `CACHE_VERSION` did not.

If a deploy breaks something, undo the commit that caused it. `git revert` makes a new commit that reverses it, so the history stays intact and nothing is lost:

```sh
git log --oneline              # find the bad commit, for example a1b2c3d
git revert a1b2c3d             # creates a commit that undoes it
git push                       # GitHub Pages deploys the fixed version
```

A revert is a deploy too: bump `CACHE_VERSION` to a new value in the same push (never back to an old one).

To undo several commits, revert them newest first, or revert a range: `git revert --no-edit OLDEST^..NEWEST`. Check the result locally with `npm test` before pushing. Avoid `git reset --hard` plus a force push on `main`: it rewrites history that GitHub Pages and anyone else may already have.

Your visitors' saved work is in their own browsers, so a revert never touches it. One thing to know: if the reverted change bumped `KEY` in `app.js` (the storage key), the revert changes the key back.

## How I built it
Gluemi is my idea, and I did the concept, art direction and design: the editorial look, the formats, the templates and how the studio should feel to use. I built it with AI as my pair programmer. I described what I wanted, reviewed and tested every change in the browser, and steered the result until it matched my vision. Claude wrote the code.
