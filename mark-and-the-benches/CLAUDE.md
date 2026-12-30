# Mark and the Benches

An animated picture book, about 2 minutes 20 seconds, that explains benchmarks for AI models. Tim asked for a cartoony children's story about Mark, who likes benches and is always on or around one. Tim called this version perfect, and chose captions with no narration.

Everything is in `index.html`: canvas drawing, no images, no libraries.

- **Story:** the `S` list. Each page has `d` (length in seconds), `say` (captions and when they appear), `cue` (sounds) and `f(t)` (the picture at second `t`).
- **Pictures depend only on `t`:** keep no state inside `f`, or Back, Next and page turns break.
- **Characters:** `mark()`, `bot()` with the `BOT` table, `duck()`. `bench()` draws the back and returns a function that draws the seat, so call that too: `bench(...)()`.
- **Sound:** made in code, off until the reader turns it on, because browsers block it before a click.
- **Facts the story teaches:** same questions for everyone, different benches for different skills, leaked answers, benches that get too easy, and scores not telling you everything. Keep these true when editing.

Check: run the site, then on localhost `__mark.at(page, second)` stops on any picture. Look at the last page after changing fonts: "bench" and "mark" are measured so they join into one word.
