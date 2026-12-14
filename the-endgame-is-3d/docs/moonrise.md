# Moonrise

Open **Graphics** on the web title or pause menu to choose Classic, Storybook, Moonrise or Ashen Crown. The Steam add-on cycles through the three 3D options with **Style**. A fresh 3D game starts in Ashen Crown. An existing preference in `bosshours.style3d` takes precedence. Both web games share the same save slot.

The [style module](../js/style3d.js) supplies the current palette key and notifies shared materials when it changes. Geometry with colours baked into its vertices is cached separately for each style. The 2D modules still own the simulation, controls, saves and audio.

## Playing locally

Run `npm run dev` in the `site` directory, then open [The Endgame is 3D](http://localhost:3131/the-endgame-is-3d/). The page needs the site root because it imports the original game's modules.

## Art and rendering

- [Cover illustration](../moonrise.webp) and [lettering](../crest.svg) appear on the sound gate and title. The four sections of the lettering land on the title's existing sound cues. The illustration fades into the live attract sequence after the menu appears.
- [Woodcut materials](../js/woodcut.js) set the scenery colours before batching. The character shader adds fine cuts in screen space. The ground shader anchors its linework to world coordinates. The per-map files in `js/levels3d` set the terrain colours, light and mist.
- [The Clearing](../js/levels3d/clearing.js) draws the gold path, stone circles and fireflies from the map's existing landmarks. The default coat is vermilion. A chosen coat still takes precedence.
- [The HUD](../js/hud.js) draws at display resolution up to 1920 × 1080, using the original 320 × 180 coordinate system. The Hoard and the HUD share the same ability artwork.

## Illustration prompt

The built-in image generation tool produced the cover, which was packaged as WebP for the game.

> Create a polished original full-bleed widescreen 16:9 painted background for a dark fantasy game's main menu. Absolutely no text, no logos, no symbols or interface, no border. Intentional asymmetric book cover composition. LEFT 48 percent is quiet very dark midnight indigo negative space, a shadowy pine forest with only a few tiny floating gold embers and restrained texture, for the title and menu to be added separately. On the RIGHT half only, the majestic massive boss, a uniquely endearing fierce mythic woodland beast, like an enormous shaggy red bear-bison with a long blunt bear snout and black nose, layered tufts of vermilion fur carved like curling autumn leaves, two huge ivory bull horns sweeping out and up, glowing golden eyes, small lower fangs and a little green sprout of two leaves on its back. Quadruped, huge clawed paws. Three-quarter view facing left, head lowered with a powerfully confident, grumpy expression, standing on a rocky ridge above tiny pines. Its face is centered at 71% across, 43% down. On the right behind the beast's horns a huge perfectly round pale butter-gold full moon, distant layers of misty cyan-blue jagged peaks and evergreen woods, windswept streaks of cloud. Near the beast's feet a few minuscule silhouetted cloaked adventurers looking up, one holds a tiny glowing lantern. Beautiful artisan Japanese woodblock print meets bold contemporary graphic novel cover, flowing graphic shapes, intricate directional scratchboard hatching, dry ink, visible printed grain, flat spot colors of blue-black, peacock teal, fiery cinnabar, parchment gold. Luminous moon rim lighting the fur. Strong silhouettes, carefully controlled detail. All the action and lights concentrated to the RIGHT. No lettering.
