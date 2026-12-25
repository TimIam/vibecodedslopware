# Hook, Line & Stranded

A 3D fishing survival game: fish your way off five islands, then grow a raft into a ship and enter tournaments.

- `docs/CONTRACT.md` has the module APIs, `docs/PUNCHLIST.md` the open items, `docs/FISH.md` the fish.
- `tools/shot.mjs` takes headless screenshots (URL parameters: island, money, gear, phase); `tools/*-sim.mjs` check balance.
- The `?money=`, `?gear=` and `?island=` test parameters write into the real save.
- Known weak spots at launch: slow first load, a stutter on the first cast, and a very hard final tournament.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
