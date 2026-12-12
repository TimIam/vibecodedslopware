# Ashen Crown

Open **Graphics** on the web title or pause menu to choose Classic, Storybook, Moonrise or Ashen Crown. The Steam add-on cycles through the three 3D options with **Style**. A fresh 3D game starts in Ashen Crown. An existing preference in `bosshours.style3d` takes precedence. Both web games share the same save slot.

## Artwork

The [asset folder](../assets/ashen/) contains a second set of 47 GLBs. The new skull, sweeping ridged horns, articulated iron mantle, armor, shrine arches, obelisks, twisted trees, spires and braziers use procedural geometry. Other pieces adapt the existing shapes with new proportions, materials and vertex shading. The models share their original attachment points, skin rigs, clip names and animation tracks. This keeps the boss's appearance options, hero actions and destruction stages compatible.

The title uses original illustrated cover art and [vector lettering](../assets/ashen/seal.svg). The 4 × 4 skill atlas serves both the Hoard and the HUD. The cover, atlas, iron and paving textures were generated for this style with ImageGen and encoded as WebP. The [shaders](../js/ash3d.js) anchor worn iron to bind-space positions and stone to world positions. The health reservoir tracks HP, and a blue arc shows the ward.

## Rebuilding models

Run `node tools/forge.mjs` from `the-endgame-is-3d` after regenerating the source GLBs. The builder uses the local Three.js distribution and the list in `assets/manifest.json`. It writes only the corresponding GLBs inside `assets/ashen/`. Regenerate the manifest first with `node tools/manifest.mjs` if the source file list changes.

The loader keeps separate model libraries for Ashen Crown and the two original styles. A switch warms the target library for already loaded levels and leaves the current scene in place if a download fails. A successful switch invalidates renderer views and reuses the same game state.

The desktop staging script includes the whole asset tree. The Steam archive needs the enclosing `dlc3d/` directory. The base application still supplies shared game logic and fonts.
