# The Endgame is Me: desktop builds

Electron builds of the game for Steam, itch.io and Epic. `README.md` here has the steps.

- `stage.mjs` copies the game in, swaps the website parts for offline ones, and stops if the page changed in a way it doesn't expect.
- The workflow `.github/workflows/endgame-desktop.yml` makes the Windows, Mac and Linux zips.
- To update Steam, follow the `endgame-steam-release` skill (`.claude/skills/`): small update zips, upload, verify.
- `HELD` in `stage.mjs` lists looks the stores do not sell yet (Brasswick).
- Check Steam's newest build before making another, so an older one never replaces it. Making a build live is Tim's step.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
