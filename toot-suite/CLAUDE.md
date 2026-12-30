# Toot Suite

A paper-theatre side scroller cut out of the 1928 film *Steamboat Willie*. Tim asked for the film's exact graphics, game noises chopped from its own soundtrack, and a paper cutout who looks like a sheet of paper being flipped over when he turns.

**Rights, don't loosen these.** Only the 1928 film is used: black and white, no gloves, no red shorts, nothing from later cartoons. Keep "Mickey" and "Disney" out of the title, logo and card, keep the "not affiliated" line on the page, and don't use the film's title cards. The film is still protected in some other countries. Never commit the film itself, only the cutouts and sounds.

- Controls Tim asked for: ↓ lies flat (goats, potatoes and Pete's arm and boot pass over; in the air he drifts down), Shift turns the stage. It is a tap, not a hold (Tim, 30 December 2026): Willie turns edge-on first, then the whole stage swings a quarter turn so he faces you again, and the next tap turns both back. Falling things slip past while he is turned. Turned, → walks into the picture and ← out of it, which is how you climb the steps in Act Three (↑ and ↓ work there too). Lying down while turned gives up the sideways dodge. Neither one replaces the other as a dodge, and `hurt()` holds the rule.
- The controls stay on screen while you play: a key strip on computers, six buttons on touch screens, and hints that name whichever is in use (`{jump}`, `{toot}`, `{down}`, `{side}` in `acts.js`). Upright phones get the stage on top and the buttons underneath.
- `js/acts.js`: the four acts as data. Act Three has `lanes` (decks at different depths and heights) and `stairs`; `l` on anything is its deck. `js/game.js`: `FEEL` at the top holds the run, jump, flip and toot numbers; the captain is in `captain()`. `js/paper.js`: the card material. Backs are blank, except for Willie, Minnie, Pete and anything still standing up, which carry the drawing on both sides so they can turn round. A tooted cutout gets its blank back.
- The turn: `turn()` sets `P.turned`, `tick()` moves `P.view` from 0 to 1 and swings the camera and lamp by `yaw()`; the timing is `turnWait` and `turnTime` in `FEEL`. `endCloth()` is the picture at the far end, seen only while turned. `P.dir` is his way along the stage and `P.face` his way into it.
- `js/sound.js`: every sound and loop is a slice of `snd/film.mp3`, listed in `film.json`. Collecting notes plays "Turkey in the Straw" (traditional) one note at a time, tuned to each loop's measured `key`.
- Falling and being hit cost a life; whistle posts are checkpoints and give one back. The score is potatoes to peel, and fewer is better.
- `art/cast.webp` and `cast.json` are the cutouts. In `cast.json` the fifth number is where the feet are, so poses turn about the same point.

Checks (run from the repo root, needs `playwright-core`; each finishes in under a minute and they can run side by side):

- `node toot-suite/tools/check.mjs bot` plays each act to the end.
- `node toot-suite/tools/check.mjs keys` uses real key presses, touch, losing and retrying, and measures speed.
- `node toot-suite/tools/check.mjs phone` checks layout and fingers at five phone and tablet sizes. Run it after any change to `style.css`.
- `node toot-suite/tools/check.mjs shots <folder>` takes pictures.

Test hook on localhost: `__ts` (`start(act)`, `tp(x, y, deck)`, `step(frames)`, `freeze()`, `set(key, 0|1)`).

Rebuilding the art or sound needs the film (Internet Archive item `steamboat-willie-1928_202406`) and `toot-suite/tools/`: `plates.py` and `panels.py` make clean backgrounds, `cast.py` lists every cutout (frame, box, options), then `cut.py`, `pack.py`, `mix.py`, and `tunekeys.py` last. They read a work folder outside the repo, passed as an argument.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
