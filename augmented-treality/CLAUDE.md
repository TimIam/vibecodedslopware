# Augmented Treality

Augmented Treality, a Christmas tree builder that stands the tree in your room through the phone camera (three.js 0.185.1 from jsDelivr, no build, no assets).

- The design is plain JSON (`js/design.js`: defaults, themes, auto-decorate, saves in `localStorage` key `augtree.v1`, share links packed as integers and deflated into `#d=`); ornaments are stored against the tree's outline (height fraction, angle, depth) so they stay on the branches when the tree changes.
- `js/tree.js` grows the tree (whorls of branches plus an outer shell of double-faced alpha-cut spray cards and a needle-textured core; `SPECIES` is the seven kinds), `js/textures.js` paints every texture on a canvas, `js/decor.js` is lights (helix with equal wire spacing, 100 bulbs per foot, `TWINKLE_GLSL` modes), garland drapes, ornaments, toppers, skirts, stands and presents, `js/build.js` rebuilds only what changed.
- `js/export.js` flattens a clean copy to one mesh per material and writes GLB and USDZ (meters, Y up).
- `js/ar.js` puts it in the room: WebXR `immersive-ar` with hit-testing on Android Chrome, AR Quick Look on iPhone Safari (the USDZ is built ahead of time so the tap opens it), the native plugin in the apps, a QR code everywhere else.
- `tools/shot.mjs` takes headless screenshots and runs checks, `tools/icons.mjs` renders the icons and splash screens for the site and both apps, `tools/xrtest.mjs` plays the WebXR session in Meta's IWER emulator standing in a scanned living room (hit-test, place, buttons, exit) and `tools/qltest.mjs` poses as iPhone Safari and checks the tap hands Quick Look a USDZ.
- Both print PASS or FAIL (IWER is a devDependency of `augmented-treality-app/`).
- On localhost `window.__at` drives it (`design`, `change`, `tab`, `tap(x, y)`, `toGLB`, `toUSDZ`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
