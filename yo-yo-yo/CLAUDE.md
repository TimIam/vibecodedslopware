# Yo, Yo-Yo! Hanging by a Thread

Built output only. This game is an entry for a game jam (January 2027) and its source is in a separate private repository, `yo-yo-yo`. Don't edit the files here: change the source there, run its checks, then `npm run build` and `npm run site -- <this folder>`, which rewrites this folder and keeps this file.

- Never copy game code from this repository into that one: the jam only allows work started on January 1, 2027.
- Keep the "early build" wording on the card until Tim says it is finished.
- The card clip is `tools/card-clips/yo-yo-yo.mjs`, an autopilot on the game's `?shot` hook (`window.__yo`).
- Check: `python3 tests/browser.py <url>` from the source repository plays a hosted copy.
