<p align="center"><img src="icon.svg" width="96" alt="Silueta icon"></p>

<h1 align="center">Silueta</h1>

<p align="center">Profile pictures with the background you want.</p>

<p align="center"><a href="https://sergionvte.github.io/silueta/"><b>Open Silueta</b></a> · English · <a href="README.es.md">Español</a></p>

<p align="center"><img src="cover.webp" width="760" alt="A silhouette with a white outline over a Bauhaus background"></p>

Silueta is a web app that cuts out a person, pet or object from a photo and adds a background, frame, outline and shadow. **Your photo never leaves your device.** There’s nothing to install. It’s in English, with a button to switch to Spanish.

## How to use it

1. Upload a photo. The background is removed automatically.
2. Pick one of the 17 quick styles, shown with your own photo, or press **Surprise me**.
3. Adjust whatever you want and save it.

The first time, it downloads the cut-out model: about 40 MB for the fast one or 80 MB for high quality. After that it stays in your browser.

## What it does

| Section | Options |
|---|---|
| **Photo** | Automatic cut-out with edge cleaning, brush to erase or restore, softer edges, and shrink or grow the cut-out |
| **Background** | Solid, 4 kinds of gradient, 23 art designs and 8 tile designs from [Tapiz](https://github.com/sergionvte/tapiz), 23 patterns, your blurred photo, another image or transparent. 29 palettes and grain |
| **Frame** | 8 shapes, a solid, gradient or rainbow ring, and the option to let the head pop out |
| **Subject** | Size, rotation, mirror, two sticker-style outlines, shadow, glow, black and white, duotone, brightness, contrast and saturation |
| **Save** | PNG or JPG at 512, 1024 or 2048 px. On phones it opens the share sheet |

The preview also shows how it looks at avatar size. Images that already have transparency are used as they are.

## Privacy

The photo is processed in your browser and isn’t uploaded anywhere. To work, the page downloads the cut-out library and its model, and the typefaces from Google Fonts. Your style is remembered in the browser; the photo isn’t.

## Known limitations

- The first cut-out needs an internet connection.
- It takes longer on older phones. The fast model helps.
- Fine hair or a background similar to the subject may need a touch-up with the brush.

## Development

Plain HTML, CSS and JavaScript, with no build step. It has to be served, because it uses Web Workers:

```bash
python3 -m http.server 8766
```

Then open <http://localhost:8766>.

| File | What it does |
|---|---|
| `js/data.js` | Catalogs, default values and quick styles |
| `js/cutout-worker.js` | Cut-out, off the main thread |
| `js/compose.js` | Edge cleaning and drawing |
| `js/art-worker.js`, `js/tapiz/` | Art backgrounds, with a copy of Tapiz’s renderer |
| `js/app.js` | Interface, brush and export |
| `js/i18n.js` | English and Spanish |

When you change a JS or CSS file, raise the `?v=` number in `index.html`; the workers have their own in `js/app.js` and `js/art-worker.js`. Every push to `main` is published with GitHub Pages.

## Credits and license

The cut-out uses [@imgly/background-removal](https://github.com/imgly/background-removal-js), licensed under AGPL-3.0. Its source and this app’s are public. No license has been chosen yet for Silueta’s own code.

---

One of [my tools](https://github.com/sergionvte/tools).
