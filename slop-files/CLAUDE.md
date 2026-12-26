# The Slop Files

The Slop Files: leftover videos and music to reuse in other games, sorted into categories, all playable on the page.

- Videos: put them in `files/` as `slop-NNN.mp4` and add a `<section data-cat="video">`.
- Music: put it in `files/` as `slop-NNN.mp3` (same numbering) and add an `<li>` to the right `.group`; the player reads the list from the page. A new category is a `.group` with a `data-cat` plus a matching `data-show` button. An album is its own `<section data-music>` with one `.group` (Rumba Navideña is `rumba`, Kolyada Riot is `kolyada`); a section hides itself when none of its groups show.
- Volume: one setting for every song and video (`setVolume`), shown under the categories and in the player, kept in localStorage `slopfiles.volume`. iPhones ignore web volume, so there only mute shows. Check: `node tools/slop-files.test.mjs`.
- `node tools/slop-files-logo.cjs` draws the logo; `python tools/card-clips/slop-files.py` cuts the home page clip.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
