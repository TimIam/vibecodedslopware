# Voyager Golden Record Simulator (download page)

Tim's request: "a simulator that takes the golden record and the parts included on Voyager and lets the player try to construct the machine our scientists intended an alien to build to decode it."

This folder is only the page. The game is an Unreal Engine 5.9 project kept outside this repository, with its own `CLAUDE.md`, tests and packaging.

- `play.mp4` and `cards/voyager-golden-record.*` are real frames from the game, written by its `Tools/reel.py`. There is no driver in `tools/card-clips/`, because the game does not run in a browser.
- The zip is too big for git (GitHub stops at 100 MB a file), so it is a GitHub release of this repository, tag `voyager-golden-record-<version>`. To release: package and check it in the game's project, make the release, then fix the version, size and link on the page.
- Keep "What's real" true. The page and the in-game ledger must say the same things.
- Nothing from the real record may be added: most of it is under copyright.
- Keep the Unreal Engine notice in the footer; Epic's licence asks for it.
