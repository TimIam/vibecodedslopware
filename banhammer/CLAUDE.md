# Banhammer

Banhammer, a moderator detective game on a voxel server.

- The rules and bot players are in `js/sim.js` and run without a screen; `js/render.js` draws any moment of the recording.
- `node banhammer/tools/sim-check.mjs` checks that every cheater is catchable and honest players stay clean; `node banhammer/tools/shot.mjs <dir>` screenshots every screen (dev server running).
- Add `?seed=` to repeat a shift.
- Every cheat needs an honest lookalike (lucky miner, good fighter, laggy courier). A new cheat needs its lookalike, its tell, a trap tool and a sim-check line together.
- `js/bags.js` is the inventory; it has its own random numbers so it never changes a shift. Check it with `tools/bag-check.mjs`.
- Browser checks need `BASE=http://localhost:<port>` pointing at this checkout's own dev server, or they time out waiting for `__ban`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
