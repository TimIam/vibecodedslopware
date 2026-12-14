# The Remastered DLC (the 3D game) on Steam

The Endgame is ME - Remastered is the $2.99 3D add-on for The Endgame is ME.

- Base app 5629950
- DLC app and all-platform depot 5866470
- DLC store package 2016194

## How it works

- `stage.mjs` stages the 3D game in `the-endgame-is-me-desktop/dlc3d/` (the same files for every OS). It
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
- `DLC3D_APP` in `app/main.cjs` is the DLC's app id. Once set, the app also asks Steam whether
  the DLC is owned (`isDlcInstalled`) when Steam launched the game, so a copied folder is not enough.
- The Steam launcher exposes Graphics only when the DLC is available. Its chooser thumbnails and CSS live in the DLC depot. The browser version loads its own copies.

## Release

The [Steamworks app](https://partner.steamgames.com/apps/landing/5866470) uses a depot managed by the base game. Keep the DLC ID in app/main.cjs and steam/config.json in sync. The three launcher depots and the 3D depot must come from the same revision. The 3D game imports the current movement, hop, save and menu code from Classic.

Use the Endgame desktop builds workflow on the endgame-desktop branch. Check the Windows signing step and the macOS universal signing and verification steps. Use [Web Uploads](https://partner.steamgames.com/apps/depotuploads/5629950) on the base app or steam/upload.sh.

| ZIP | Depot |
| --- | --- |
| endgame-windows.zip | 5629951 |
| endgame-mac.zip | 5629952 |
| endgame-linux.zip | 5629953 |
| endgame-dlc3d.zip | 5866470 |

Check all four manifests before making the build live. A build with only the DLC manifest cannot update the launchers. Confirm a Steam install with Remastered enabled and disabled and check the store review status before releasing the DLC.

## Store assets

Run the site dev server on port 3160. Install the desktop dependencies and make playwright-core available to the 3D tools. Run this from the repository root with Chrome installed.

    node the-endgame-is-me-desktop/steam/dlc/art.mjs --port 3160

Use --software on a machine without accelerated graphics. Use --only shots or --only capsules to regenerate one group. Output goes into the ignored steam/dlc/out folder.

The seven 1920×1080 gameplay shots show all seven styles across the three camera views. The capture tool stages fights and restores health between frames. The header, small, main and vertical capsules use the Stormvale cover, the game logo and the Remastered subtitle.

## Release smoke test

- With --no-3d, start and pause Classic. The paid graphics menu should stay hidden.
- With the DLC installed, open Graphics from the title and check all eight thumbnails. Try every 3D style and a fur-only Cow Skin.
- Walk with WASD, hop with Shift, and cycle views using T and V. Check that the control guide changes with the view.
- Pause and switch to Classic, then switch back to 3D. Resume the same run and verify the next launch remembers the last mode.
- Check Steam achievements, cloud sync and DLC ownership in a Steam install. Offline Electron tests cannot validate the Steam license.
