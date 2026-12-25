# 36 Chambers

A 16-bit album game, a fan tribute to Enter the Wu-Tang (36 Chambers): 12 tracks of 3 rounds each.

- No lyrics, and every melody is original: only tempo, key and instrumentation are borrowed. The Clan appear only as nine masked swordsmen, with no likenesses. Credits say fan tribute, not affiliated.
- The engine was copied from `3030/`, not shared, so a change here does not reach the other album games.
- `js/stage.js` runs a track's three chambers back to back; `make(ctx)` plays one chamber, and a failed one retries alone.
- `fighter(spec, pose, k)` in `js/art.js` draws the sprites from joint poses. Story and running order are in `js/story.js`, songs in `js/songs.js`.
- Hooks: `__wu` (manual, step, tap, bot, save). URLs: `?stage=id&round=n`, `?cine=id`, `?seq=n`, `?menu=tracks`. `tools/album.js` plays the whole album by bot.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
