# American Idiot RPG

American Idiot RPG, a 16-bit JRPG fan tribute to Green Day's American Idiot on the 3030 engine (256×224, no assets, no build), separate from `american-idiot/`.

- A field layer sits between the tracks: tile maps painted in code (`js/tiles.js` autotiling painters, `js/maps.js` the house, Jingletown and the city), grid movement with run, wandering NPCs, chests, party followers, night lighting and rain, and cut-scene scripts (`js/world.js`).
- Chapters, dialogue and the running order `SEQ` are in `js/story.js` (no lyrics quoted).
- The party (`js/party.js`) levels up from track EXP; St. Jimmy and Whatsername join and leave in the story.
- Tracks 1 and 12 are beat-synced JRPG battles (`js/battle.js`: ROCK timing meter, RIFF arrow runs, blocking hits that land on song beats, custom phases such as Homecoming's LET GO); the other eleven are minigames in `js/stages/<id>.js` (contract at the top of `js/stage.js`), each carrying its own original song in `music`.
- The sound chip adds a distorted power-chord guitar through an amp chain (`gtr` channel in `js/music.js`).
- Field sprites are one parametric chibi template with hair and outfit overlays (`js/sprites.js`).
- `window.__air`: `manual()`, `step(n)`, `tap(b)`, `bot = true` plays stages and walks chapters; `?stage=<id>`, `?chapter=<id>`, `?seq=<n>` jump in; `tools/album.js` plays the whole game headless.
- Save is localStorage `american-idiot-rpg-save-v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
