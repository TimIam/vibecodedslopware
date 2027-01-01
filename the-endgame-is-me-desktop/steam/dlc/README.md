# The Endgame is ME — Remastered

Storybook 3D and Classic 2D are free. The $2.99 Remastered DLC adds Moonrise, Sugarbell, Ashen Crown, Stormvale, Iron Choir, Dustwave and Realism.

- Base app 5629950
- DLC app and all-platform depot 5866470
- DLC store package 2016194

## How it works

- The base game contains both renderers, shared saves, all gameplay and the Graphics picker. New installations and upgrades open in Storybook by default. Subsequent launches remember the selected mode and available style.
- The DLC ZIP contains a single `dlc3d/` folder beside the executable or Mac app. It holds extra artwork only. On Steam the game checks both the art and Steam's installed DLC status. Missing DLC or a failed Steam check leaves Storybook and Classic playable.
- Use `--2d` or `--3d` to select a mode at launch. Use `--no-3d` to simulate a missing DLC depot. This flag now leaves Storybook available.
- Replace all four depots together. Prior releases kept the entire 3D game in the DLC depot.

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

- With --no-3d, check Storybook opens, Classic works, and all seven paid choices show Remastered DLC in the title and pause menus.
- With the DLC installed, open Graphics from the title and check all nine thumbnails (no Brasswick). Try every 3D style and a fur-only Cow Skin.
- Walk with WASD and cycle views using T and V. Check that the control guide changes with the view.
- Pause and switch to Classic, then switch back to 3D. Resume the same run and verify the next launch remembers the last mode.
- Check Steam achievements, cloud sync and DLC ownership in a Steam install. Offline Electron tests cannot validate the Steam license.
