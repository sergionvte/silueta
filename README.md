# Silueta

A web app for profile pictures: it cuts out the person (or pet, or object) and lets you add a background, frame, outline and shadow.

- **Automatic cut-out in the browser** with [@imgly/background-removal](https://github.com/imgly/background-removal-js), running in a Web Worker: your photo never leaves your device. Fast model (~40 MB) or high quality (~80 MB), downloaded the first time and then cached. PNGs that already have transparency are used as they are.
- **Clean edges** (on by default): after the cut-out, low-confidence parts such as an arm are firmed up, leftover background blobs are dropped, a guided filter snaps the soft edge to the photo's own edges (hair, shoulders), and edge pixels are keyed against the local background colour and colour-unmixed, so the original background no longer shows as a halo.
- **Touch-up by hand**: erase/restore brush (size, hardness, undo), soften the edge and shrink or grow the cut-out.
- **Background**: solid, linear, radial, conic, mesh, **23 Art designs from Tapiz** (silk, aurora, orbs, grainy, halo, holographic, liquid metal, topographic, brushstrokes…, rendered by Tapiz's own code in a Web Worker), 23 patterns (12 of them from [Tapiz](https://sergionvte.github.io/tapiz/)), Tapiz's 8 Material tiles (Truchet, Bauhaus, Pills, Blocks, Targets, Weave, Quilt, Fans) with up to 8 colours of your own, the original photo blurred, your own image or transparent; 28 palettes, grain.
- **Frame**: 8 shapes (circle, squircle, rounded, square, arch, hexagon, badge, organic), size, head popping out of the frame, solid / gradient / rainbow ring with a gap, and outside colour.
- **Subject**: size, rotation, mirror, two sticker-style outlines, shadow, glow, B&W, duotone, brightness, contrast and saturation.
- 17 quick styles previewed with your own photo, "Surprise me", avatar-size previews and a circle guide.
- Exports PNG or JPG at 512, 1024 or 2048 px (on phones it opens the share sheet).
- English by default, with a button to switch to Spanish.

Plain HTML, CSS and JavaScript, no build step. Code: `js/data.js` (catalogues and styles), `js/compose.js` (drawing), `js/cutout-worker.js` (cut-out), `js/art-worker.js` + `js/tapiz/` (Art backgrounds, a snapshot of Tapiz's renderer), `js/app.js` (interface), `js/i18n.js` (languages).

The cut-out library is licensed under AGPL-3.0; its source and this app's are public.
