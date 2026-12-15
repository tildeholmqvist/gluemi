# Gluemi – notes for Claude

Gluemi ("your life, edited.") is a digital scrapbook studio and Tilde Holmqvist's portfolio project. It was called Scraply until December 2026; the site lives at `https://tildeholmqvist.github.io/gluemi/` (repo `tildeholmqvist/gluemi`). Tilde owns the ideas and art direction; Claude writes the code. Talk to her in Swedish, keep the site itself in English.

## Stack
Plain HTML, CSS and JavaScript. No framework and no build step. Run it with VS Code Live Server and deploy it on GitHub Pages.
- `index.html`: the markup, plus hidden SVG filter defs (die-cut edge `#diecut`, duotone `#duo-*`)
- `style.css`: all styles. Theme colours are in `:root`, and the studio section uses dark variables.
- `app.js`: all logic, loaded with `defer`. Search for the section comments `/* ===== ... ===== */`.
- `privacy.html` uses `style.css`. `404.html` is self-contained (inline CSS, data-URI favicon), because GitHub Pages serves it at any missing path, where relative links break.
- `assets/`: favicon (SVG, 32 px PNG, 180 px apple-touch-icon), app icons (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, made from `tools/app-icon.html`) and `og-image.png` (1200×630). The sharing image is made from `tools/og-image.html`. Meta tags, Open Graph, Twitter and JSON-LD (`WebApplication`) are in the `<head>` of `index.html` and use absolute URLs under `https://tildeholmqvist.github.io/gluemi/`. Add new public pages to `sitemap.xml`.
- PWA: `manifest.webmanifest` (paths relative, so `./` = `/gluemi/` on GitHub Pages and `/` locally; PNG icons only, since Chrome failed to load the SVG one; `screenshots` from `tools/screenshots.mjs`, one `wide` 1280×800 and one phone 750×1334) and `sw.js` (service worker, no libraries). Linked from `index.html` and `privacy.html`; `404.html` adds its manifest link by script, because it is served at any path.
  - **Bump `CACHE_VERSION` in `sw.js` on every deploy** that changes a file in `FILES` (index.html, app.js, style.css, privacy.html, 404.html, the manifest, fonts, icons). The app shell is served cache-first, so without a bump visitors and installed apps keep the old version. CI fails a pull request that changes those files without changing `CACHE_VERSION`.
  - A new file the app needs offline goes in `FILES` (a new font in `assets/fonts` must; `tests/pwa.spec.js` checks it).
  - CDN files (Google Fonts, jsDelivr, cdnjs, img.ly, MediaPipe models) go in a separate cache, `gluemi-cdn-v1`, kept across versions: pinned URLs cache-first, the Google Fonts stylesheet stale-while-revalidate. Only CORS responses are cached (emoji `<img>` tags have `crossorigin` for this). A new CDN host goes in `CDN_HOSTS`. A request the worker can't answer offline must never become a network error: `offline(req)` answers with an empty stylesheet for Google Fonts and a 503 for everything else, and failed background refreshes are swallowed. `tests/pwa.spec.js` fails on any console error offline. Google Fonts `<link>`s need `crossorigin`, or the stylesheet is opaque and never cached.
  - app.js section `/* ===== OFFLINE & INSTALL (PWA) ===== */`: `regSW` runs after load and `soon`. A waiting worker shows the `#pwa` pill (`pill()`, `offerUpdate`), whose Refresh saves, sends `'skip-waiting'` and reloads on `controllerchange`. The footer `#install` button appears on `beforeinstallprompt` (and always on iOS, where it shows the Share → Add to Home Screen tip; the tip also shows once by itself when the studio wakes, `gluemi-ios-tip`).
  - Anything that needs a first download offline must say so (check `navigator.onLine===false` in the error message), like export, cut-out and emoji.
  - Tests run with `serviceWorkers: 'block'` (playwright.config.js); `tests/pwa.spec.js` turns them on.
- `package.json`, `playwright.config.js` and `tests/` exist only for the tests. The site itself still has no build step.

## Key concepts in app.js
- `FMT`: the formats (book, card, postcard, story) and their surfaces and pixel sizes
- `TPL`: the templates per format. Each item is shorthand:
  - `['s', stickerKey, x, y, rot, scale, texts?]`
  - `['t', style, text, colour, x, y, rot, scale]`
  - `['p', frame, w, h, x, y, rot, scale, fx]`
  - `['x', paperKey, w, h, x, y, rot, shape]`
- `STK` via `S_(key, category, tags, width, svg, opts)`: around 350 inline SVG stickers, grouped in blocks with a comment per theme. `CATS` lists the categories shown in the panel (including `quotes`, `zine` and `emoji`). `FLAT` lists stickers that have no die-cut edge by default.
  - The newer packs (love, party, quotes, zine) sit in one `{ … }` block, `/* ===== STICKER PACKS ===== */`, with local helpers: `TX` (one text slot), `F` (font attributes), `GOLD`/`SILV` (metal gradients), `HTD` (halftone dots), `LEOP`, `GING`, `DENIM`, `TWILL` (patterns), `BOW`, `PATCH` (embroidered patch), `BOOT`, `MGLASS`, `ZBURST`. Zine stickers are black and white halftone with one colour accent.
  - The same block also holds travel, Italy, New York, food and coffee (`coffee` category). More helpers there: `LG`/`CYL` (flat and cylinder gradients), `TPATH` (an editable slot on an arched path), `SLICE` (citrus slice), `LEMONB`, `ICED`/`ICE`/`LID` (iced drinks), `TIN`/`FISH` (fish tins), `TIK` (ticket), `BITS` (pearl sugar, seeds).
  - Landmarks live in `LM` as `[viewBox, prefix => body]`. `LMS(key, prefix)` makes the sticker, and `STAMPT` puts a landmark in a perforated stamp with editable city, country and value. A new city stamp is one line: `S_('stamp_x','travel',tags,100,STAMPT(idPrefix,'eiffel',paper,sky1,sky2,ink),{txt:['CITY','COUNTRY','1,00']})`.
  - Travel templates may default to the place their landmark shows (`PARIS` on the Eiffel stamp). Generic ones use `somewhere`, `BON VOYAGE` and the like.
  - SVG ids must be unique across all stickers, since several live SVGs can share one page. Prefix them with something from the key.
  - No brands, logos or known characters: make generic versions.
  - Stickers with text pass `svg` as a function and the default texts in `opts.txt`:
    ``S_('postmark','travel','tags',200,t=>sv('0 0 200 80',`…<text … data-s="0">${t[0]}</text><text … data-s="1">${t[1]}</text>`),{txt:['PAR AVION','01 JAN']})``
  - Every editable `<text>` needs `data-s="slot"`. Two `<text>` with the same slot (a shadow copy, twin corners) both show that text.
  - `t` arrives already escaped. Keep default texts generic: no names, places, dates or years. A template can set its own text instead.
  - A slot may default to `''` and draw something else when empty (`wax_seal` shows a heart, `stamp_love` a small heart). Give such slots a max width in `opts.room`, since there is no default width to fit to.
  - The item's own texts live in `it.tx` (array, `null` = default). Not `it.t`, which is the item type. Templates add them as a 7th element: `['s','wax_seal',x,y,rot,scale,['E&N']]`.
  - `stkSVG(key, tx)` renders a sticker: it escapes the texts and squeezes any text longer than the default to the default's width (`textLength` + `lengthAdjust`), measured once the web fonts have loaded. `STK[key].svg` is always the default markup.
  - Tapping a text sticker opens the inline editor (`openTed`) with one field per slot. An empty field means the default text. Panel thumbnails of text stickers get an "Aa" mark.
  - Exceptions without `data-s`: stickers that lay their text out themselves (`q_findthing` uses ransom letters via `RANSOM`, `q_goodthings` repeats it along a heart path, `q_lucky` repeats it as a pattern). They still have `opts.txt` and the editor, but no width fitting.
- Sticker panel: search matches the key, tags, category and default texts. Thumbnails not yet in the die-cut cache are drawn only when scrolled near (`stkIO`, IntersectionObserver on `.panes`).
- Die-cut cache: stickers with a die-cut edge are drawn once through the SVG filter into a PNG (`DC`, `dcStage`, `dcThumb`). Custom texts get their own cache entry. The cache embeds Google Fonts so text renders in the right typeface.
- `BG`: paper and backgrounds as `[name, cssBackground]`. In multi-layer backgrounds, put the colour in the last layer.
- `TSTY`: text styles, each with a matching CSS class. `rx`, `rm` and `rn` are cut-out letters rendered per letter in `inner()`. `foilc` ("Balloon sticker") is a light foil balloon with a dark outline from `--c`, a white die-cut edge and a soft shadow: use it for big headlines on busy backgrounds (stripes, checks), where plain `foil` gets lost.
  - Glitter (`glit`, `/* ===== GLITTER & SPECIAL COLOURS ===== */`) is an inline SVG from `glitHTML`, not CSS: html-to-image paints layered `background-clip:text` as a filled box. An invisible copy of the text (`.gll`) sizes the box; the SVG draws each line (baseline from `GL_LH`/`GL_BASE`, measured for Anton 220px) as a dark edge, a base gradient, a tile of flakes, a diagonal sheen and twinkling highlights (`.glh`, animated only in `#items`, off under reduced motion). The flake tiles are drawn once per colour on a canvas (`glitTex`) and used as data URLs, so the export matches the editor. Each SVG gets fresh ids (`glN`).
  - `GLIT` lists the glitter colours (gold, silver, rose gold, pink, red, holographic, black, blue). A glitter text keeps the key in `it.c` (`'gold'`); an old hex colour maps to the nearest (`glNear`, via `m`).
  - Special styles pick from their own colours, not flat ones: `SPECIAL[style]` = `[name, value]` (glitter, foil, balloon sticker, chrome, neon). `svar` remembers the last one per style, `curCol(st)` gives the colour for new text, and `fitCol(st, c)` fixes the colour when a text changes style. Chrome uses `--c` only for its own colours, so old chrome texts stay silver. A palette change leaves special styles alone.
  - Flat colours: the palette's colours, then `BASECOLS` (`[name, hex]`, the name is the swatch's label), a custom `<input type=color>` (`#tpick`: live while it moves, one undo step, saved when it closes) and up to 8 recent custom colours in localStorage (`gluemi-colours`, `RECENT`).
- `PALS`: colour palettes. `FRAMES` and `FX`: photo frames and effects.
  - Frames that need their own photo size are in `FSIZE` (`[w, h]` of the photo area). It is used when a frame is added and when a photo switches frames.
  - Frames with parts around the photo (digital camera, music player, gold locket, postcard back) build their markup in `FDECO[frame](it, ph)`, where `ph` is the ready photo area. `film3` repeats one photo in three cells (`.f3`).
  - Frames with text list their default texts in `FTX` (the music player: title and artist). Like text stickers, they keep the texts in `it.tx` and use the same inline editor (`slotsOf(it)`). Tapping the player text opens the editor. Tapping an empty photo opens the file picker.
  - Avoid CSS class names already used by the hero (`.mp` is a hero card, so the music player uses `.mpl`).
- Torn corners: paper items with `sh:'corner'` are a right triangle with a wavy torn edge (`cornerHTML`, `cornerClip`). The pattern layer sits inside a cream torn layer. `CORNERS` lists the patterns in the Paper panel. Clicking one places it in the next page corner in turn, and `r` (0/90/180/270) picks the corner. In templates: `['x','hearts',230,230,x,y,90,'corner']`.
- Emoji (`/* ===== EMOJI ===== */`): Twemoji SVGs (CC-BY 4.0, credited in the footer) from jsdelivr `@twemoji/svg@15.0.0`. `EMO` lists about 260 emojis in groups as `'char name words|…'`. The panel loads images only when the Emoji category is opened.
  - Picking an emoji fetches its SVG once (`loadEmo`), checks it, saves it in localStorage (`gluemi-emoji`) and registers it as an ordinary sticker `STK['emo_<code>']`. Edges, scaling, rotating and PNG/PDF export then work as for any sticker.
  - An `emo_` sticker missing from `STK` (for example from a shared link) shows a placeholder and is fetched again.
  - `emoCode` builds the file name: hex code points joined by `-`, with FE0F dropped outside ZWJ sequences.
- State: `DB` is saved in localStorage under `KEY`. Bump `KEY` when templates change so they reload.
  - Other saved things use `gluemi-*` keys (`gluemi-emoji`, `gluemi-colours`, `gluemi-ios-tip`). `migrateKeys()`, at the top of app.js, moves data saved under the old `scraply-*` keys once, before anything reads it: copied when the new key doesn't exist, the old key removed only once its data is safe. Keep it, and the `scraply-` cache cleanup in `sw.js`, for returning visitors. A new key gets the `gluemi-` prefix.
- Messages: `say(msg, kind)` writes the status line under the page and shows a toast (`#toast`) on phones, where that line is hidden. `kind` is `'error'` (always a toast, stays 7 s) or `'busy'` (stays until the next message). Never fail silently: catch the error, `console.error` it, and `say()` what the user can do about it.
- Dialogs: open and close them with `openModal(el)` and `closeModal(el)`, not `.hidden`. That moves focus into the dialog, traps Tab, closes on Esc and gives focus back.
- Tool tabs follow the ARIA tab pattern (roving `tabIndex`, arrow keys, Home/End). On phones, Esc closes the bottom sheet.
- CDN scripts load through `lib(src)` with Subresource Integrity from `SRI` (section `LIBS`). If you change a URL, update its hash: `curl -sL <url> | openssl dgst -sha384 -binary | openssl base64 -A`. Keep every CDN URL at an exact version, never `latest`. ES modules loaded with `import()` can't use SRI, so pin those.
- Hero: the GLUEMI cut-out letters (six `.L2`, the markup default `GlUEmI`) get a random mix on every load, case included: every letter can be upper- or lowercase (no letter is forced, so a lowercase l can look like an I in a sans typeface) (`HF` fonts, `HC` colour pairs). The mix is made by the inline `<script>` right after the hero in `index.html` (before app.js runs), which also defines `HF`, `HC`, `GF` and `GF_FAM`. app.js only adds click-to-recut.
- Start-up speed (PageSpeed: TBT < 200 ms, LCP < 2.5 s on mobile). Keep it that way:
  - Nothing below the fold runs at start. The studio is built on its first `render()` (`wake0`), which happens when `#studio` comes within 300 px of the viewport (`studioIO`, after `soon`) or something needs it (a format or template picked, a share link, undo). Don't call `render()` at top level.
  - `soon(fn)` holds work for below the fold until the first scroll, tap or key, or 3 s after load (`soonGo`). The format carousels and the Google Fonts stylesheet use it; a studio that wakes runs it at once.
  - Template minis never queue a die-cut rasterization (`dcMini`); they use a cached PNG if there is one, else the live filter. Rasterizing is one long `drawImage` per sticker, so it only happens for the studio's own page.
  - Typefaces: Instrument Sans, Instrument Serif and Courier Prime are self-hosted in `assets/fonts` (Instrument Sans and Instrument Serif are preloaded), and so are the hero letters' typefaces, cut down to `GLUEMIgluemi` (`hero-*.woff2`). Their `@font-face` rules are inline in `<head>`. Every other typeface comes from Google Fonts via `gfAll()` (`GF_DECO`) once the formats come near or the studio wakes. There is no preconnect in `<head>`; `gfAll()` adds one to fonts.gstatic.com just before it adds the stylesheet. A new self-hosted font also goes in `FILES` in `sw.js`. `GF_ALL` (all families) is what the die-cut cache reads to embed sticker fonts. A new Google font goes in `GF_FAMS`.
  - Measure before and after with Lighthouse (mobile) against `node tests/serve.js`, which gzips like GitHub Pages.
- Format previews ("What are you making?", `/* ===== FORMAT PREVIEWS ===== */`): each `.fm` card is an `<article>` with a carousel in `.vis` and a `.fm-open` button for the text, which opens the format as before. The carousel is a scroll-snap `.track` of `.slide` buttons (`data-fmt` and `data-ti`); clicking one calls `openTpl(f, ti)`, which opens the studio with that template through `applyTpl` (undo works).
  - At first only the current mini is rendered; its neighbours follow once someone reaches for the carousel (hover, focus, touch, `warm`). Minis more than 2 steps away are dropped. Nothing renders until the card is near the viewport (`nearIO`) and `soon` has run.
  - Desktop plays through the templates while a mouse hovers the preview (`canHoverMQ`), pauses over `.nav` arrows and `.dots`, and never plays with reduced motion (`stillMQ`). The current slide is the only Tab stop; arrow keys and Home/End move it.
  - On touch (`pointer:coarse`) there are no arrows and no auto-play, the dots are 44 px, and the cards go one per row so all dots fit.
- Templates panel in the studio (`PANE.tpl`, `#tpls`): one tile per template, a `miniHTML` of its first surface in `.tv` (`aria-hidden`, so the button is named by the template name below it). Minis are drawn only when a tile scrolls near (`tplIO`, root `.panes`), and `tplK` sets `--k` from the tile width (also on resize). Book spreads go one per row, the other formats two. The look is calm: the images lead, the name is a small muted Courier Prime label in capitals.
  - The template a page started from is kept as `tpl` on the format data (`P().tpl`) and on each surface (a book remembers it per spread); `tplOn()` reads it. That tile gets `aria-current="true"` and a thin ring in the studio accent `#ff8fa8`. Pages from share links have no `tpl`, so nothing is marked.
- Template layout: no text may sit half on and half off a paper below it, and headlines need clear contrast with what is behind them, also at mini size. `tests/templates.spec.js` checks the paper edges for every template surface.

## Working agreements
- Keep the look editorial and grown-up (aimed at women aged 25–35), not childish. Scrapbook means layered photos, torn paper and tape.
- Keep templates calm but layered, with at least one photo frame each.
- Test in the browser after changes, and check the console for errors.
- Run the Playwright tests before saying something is done: `npm test` (desktop and the Pixel 7 viewport). Node isn't installed on Tilde's Mac, so use a portable Node, for example in the scratchpad. Add a test when you add a feature, and a unit test when you add a pure function. Tests call app.js globals with `page.evaluate`. axe-core skips `#items` and the template minis (`.fm .mini`, `#tpls .mini`), because they are artwork, not UI.
- GitHub Actions (`.github/workflows/test.yml`) runs the tests on every push and pull request.
- Accessibility: every button needs a visible text or an `aria-label`. Keep text contrast AA, also in the dark studio (`--muted` is the lowest allowed). New animations must stop under `prefers-reduced-motion`.
- Keep the README's dependency table and the privacy page's list of CDNs up to date when a dependency changes.
- Export (html-to-image and jsPDF) and the AI cut-out (@imgly/background-removal, with a MediaPipe fallback) load from CDNs at runtime.

## Ideas for later
- PWA (manifest, service worker; the icons are already in `assets/`)
- Capacitor app for the App Store and Google Play
- Premium tier: Supabase for accounts and storage, Lemon Squeezy or Paddle for payments
