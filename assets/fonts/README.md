# Self-hosted fonts

All fonts here are under the SIL Open Font License 1.1 and come from Google Fonts (woff2, as Google serves them to Chrome).

- `instrumentsans-*`, `instrumentserif-*`, `courierprime-*`: Instrument Sans, Instrument Serif and Courier Prime, latin and latin-ext subsets. The page's own typefaces.
- `hero-*`: the hero letters' typefaces (Shrikhand, Bagel Fat One, Bodoni Moda, Anton, Archivo Black, Playfair Display, Bebas Neue, Abril Fatface, DM Serif Display), cut down to the glyphs `GLUEMIgluemi` with Google Fonts' `text=` option.

Their `@font-face` rules are inline in the `<head>` of `index.html`. Every other typeface loads from Google Fonts after the first view (`gfAll` in `app.js`).
To refresh them, request the same families from `https://fonts.googleapis.com/css2?…` with a current Chrome user agent and download the `src` URLs.
