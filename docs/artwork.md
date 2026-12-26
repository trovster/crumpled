# Crumpled artwork

The yellow crash-test symbol lives in `brand/mark.svg`. The cut lettering is made from the local Anton face with a fixed pattern of chips and fractures. The app, splash screen and iOS launch images share the background colour #131618.

Run `npm run artwork` from the game directory with Node 24+, ImageMagick, Blender 5, Python 3 and Pillow. This writes the four opaque PNG icons, transparent WebP wordmark, 1200 × 630 JPEG and 42 startup images. The icons, wordmark and JPEG are tracked. Startup images are generated as part of deployment.

- `scripts/icons.mjs` rasterises the mark and makes the wordmark.
- `scripts/artwork.mjs` exports the game's starting scene to a temporary directory. It instantiates the same Datsun, road, forest and camera as the game. It passes the geometry to Blender, then adds the wordmark and tagline.
- `scripts/render.py` renders that geometry with Cycles on the CPU. Lighting and materials differ from WebGL. No external scene, car file or network request is needed.
- `scripts/startup-images.py` centres the wordmark at the same size as the HTML splash. Running the script directly prints the device tags for the head of `index.html`.
