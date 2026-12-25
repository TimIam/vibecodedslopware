# Peel Out

A pizza line worked with one physical hand, in the spirit of Half Sword.

- The feel of the weighted, lagging hand is the point; pizza realism is secondary.
- Feel is in `js/main.js` (`updateHand`, the peel rules in `updatePie`, `updateDoors`), dough in `js/pizza.js`, layout in `L` in `js/kitchen.js`.
- Hooks: `__po.aim(x,z)`, `btn(l,r)`, `step(n)`, `run(n)`, `goto(i)`. Never teleport the hand with a loaded peel in a test: a jump counts as a yank.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
