# The Remastered DLC (the 3D game) on Steam

The 3D game (`../../../the-endgame-is-3d/`) sold as a DLC of The Endgame is ME (app 5629950). Tim's calls
(2026-12-08): the name is **Remastered**, the price is **$3** (Steam's tier is $2.99).

## How it works

- `stage.mjs` stages the 3D game in `the-endgame-is-me-desktop/dlc3d/` (about 21 MB, the same files for every OS). It
  is **not** packed into the app. CI zips it as the fourth artifact, `endgame-dlc3d` (the zip holds the `dlc3d` folder
  itself).
- That zip goes in the DLC's own Steam depot. Steam installs a DLC depot into the game's folder only for people who
  own the DLC, so owners get `dlc3d/` beside the executable (on a Mac, beside the `.app`).
- `app/main.cjs` looks for that folder at start. When it is there, the title menu shows **Remastered** (in the 2D
  game) or **Classic** (in the 3D game), and the game opens in whichever was played last (`window.json`, `mode`).
  `--2d` / `--3d` on the command line pick one for that launch; `--no-3d` hides the add-on.
- Both games are served from `app://game/`, so they share one save, the achievements and the cloud save file. The 3D
  game still imports the rules from the base game (`/the-endgame-is-me/js/...` is served from `app/game/js/`), so the
  DLC holds no rules of its own and always plays the same game as the build beside it. Ship the DLC depot in the same
  build as the base game.
- `DLC3D_APP` in `app/main.cjs` is the DLC's app id (0 until it exists). Once set, the app also asks Steam whether
  the DLC is owned (`isDlcInstalled`) when Steam launched the game, so a copied folder is not enough.
- The website knows nothing of this: the menu item is hidden unless `window.slopDesktop.has3d` is true.

## One-off, in Steamworks (Tim)

Steps as Steamworks documents them (partner.steamgames.com/doc/store/application/dlc):

1. On the base app's page: **All Associated Packages, DLC, Demos And Tools** > **Add New DLC**. Name it
   `The Endgame is ME - Remastered`. Note the DLC's app id.
2. DLC depots are made from the **base app**: SteamPipe > Depots > add a depot, leave the OS empty (all platforms),
   and choose the Remastered DLC from the dropdown for that depot. Note the depot id (Steam says a DLC's depot uses
   the DLC's app id). Publish.
3. Tell me both ids (or put them in `steam/config.json` under `dlc3d`, and the app id in `DLC3D_APP` in
   `app/main.cjs`).
4. Check the DLC's store package holds the depot (and the Developer Comp package, so you can test it).
5. Store page for the DLC: text and pictures below. Price **$2.99**. Then submit the DLC's store page for review.
6. The DLC cannot go on sale before the base game is released.

Each release: the CI run now has four zips. Upload `endgame-dlc3d.zip` to the DLC depot along with the three game
zips (SteamPipe > Web Uploads lists every depot of the app; `steam/upload.sh` adds the DLC depot by itself once its
id is in `config.json`), then set the build live as usual.

## Store page text

**Name:** The Endgame is ME - Remastered

**Short description (under 300 characters):**
The whole of The Endgame is ME, rebuilt in 3D. Every level, every raid, every ability and every boss look, as
hand-made storybook models. Same rules, same save: switch between Classic and Remastered from the title screen
whenever you like.

**About this content:**
You are still the boss. You are still pacing between a rock and another rock. The heroes still keep interrupting.
Now all of it is in 3D.

Remastered is the complete game with new art and nothing else changed:

- All seven levels and the secret one, from the Clearing to the Castle, rebuilt as 3D scenes you can knock down,
  set on fire and shove into the moat.
- Every hero class, the quiet man and his horse, the king, the villagers, the cows.
- Your boss in 3D with every Phenotype part: all the heads, horns, backs, tails and leg counts, in your colours.
- All ten abilities and their upgrades, with new effects.
- The Hoard, the Humanstiary, the ending and New Game+.

The rules are the same game, not a copy of it: the numbers, the raids, the barks, the music and the achievements are
shared with the original. So is your save. Pick **Remastered** or **Classic** on the title screen and carry on from
where you were, in either.

Requires the base game, The Endgame is ME.

**System requirements note:** needs a graphics card or integrated graphics with WebGL 2. Classic runs on anything.

Keep the wording to "storybook 3D". Do not name Miyazaki, Ghibli or any film in the store text.

## Pictures

`node the-endgame-is-me-desktop/steam/dlc/art.mjs` (with the dev server running; see the top of the file) writes
`out/` here (not committed):

- seven 1920x1080 screenshots, one per level, drawn on this PC's real GPU at high quality with the site bar removed;
- `header_capsule.png` 920x430, `small_capsule.png` 462x174, `main_capsule.png` 1232x706,
  `vertical_capsule.png` 748x896: the castle fight with the game's stone logo and REMASTERED. Check the sizes
  against what the DLC's Graphical Assets page asks for when you upload; Steam changes them now and then.

The staged fights keep the boss at full health between frames, because nobody is playing it while the picture is set
up.

## Tested, and not

Tested from source on Windows with a throwaway profile (playwright driving Electron): the menu item appears only
with the folder present, switching works both ways, a game played in Remastered shows as Continue in Classic, the
choice is remembered on relaunch, `--no-3d` hides it, and paths outside the two game folders return 404. A local
`build:win` packs none of the add-on into `app.asar`.

Not tested: the packaged app finding `dlc3d/` beside the executable (Smart App Control blocks the unsigned exe on
this PC), the Mac and Linux layouts, the Steam ownership check (no DLC id yet), a controller in the 3D game, and a
Steam Deck.
