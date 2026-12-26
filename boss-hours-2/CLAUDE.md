# Boss Hours 2: The Sequel

Boss Hours 2: The Sequel, a cash-in sequel to The Endgame is Me (then called Boss Hours) built from its code, with the store swapped for a roguelike level-up.

- Same pixel boss, rocks, parties, raids and horse guy (`js/world.js`), but points are also XP: on each XP threshold (`LV_FIRST`/`LV_STEP`/`LV_CURVE`, `xpFor`), and after every raid wipe, the sim pauses on `g.offer` with three cards.
- Cards (`makeCard`/`applyCard`) roll a rarity (`RARITY`: Common, Good, Great, Legendary, weights drifting rarer with level) and unlock an ability (full slots ask which of the five to replace), upgrade one (`AXES`: damage, reach, cooldown, add tier and so on, sized by `UP`, capped by `CAP`/`CD_MIN`), or add run-wide bonuses (Thicker Fur, Fast Travel, Synergy™, Remastered, Live Service, Battle Pass, Early Access).
- `applyMods` turns it all into `g.abil`.
- Parties get tougher per boss level and per map (`LEVEL_POWER`, `MAP_CURVE`).
- `evoLook` maps what each card tree has had invested onto the boss's parts in `js/art.js` (beam → glowing dorsal plates, health → a spiked shell, ice → frost and ice antlers, adds → mushrooms, a necromancer eye and tentacles, tail → club then stinger, speed → hooves and afterimages, legendaries → gold).
- `js/main.js` runs the card UI with a turning preview of the new model; `tools/bot.mjs` is a headless bot for pacing and balance.
- On localhost `window.__bh2` steps it headless (`step`, `freeze`, `zoom`, `deal`, `pick`, `evolve`) Since November 2026 it plays the same seven-map campaign as Boss Hours (the shared `js/props.js` and `js/levels/`, copied in), with its own map names, cards for clearing maps, per-map lighting and weather, and an early-access victory screen.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
