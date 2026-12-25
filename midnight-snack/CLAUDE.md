# Midnight Snack

A stealth-horror fridge raid for CaseOh's chat: food makes you slower and louder, and your gas is a weapon.

- The roasts stay affectionate. The respectable core is the stealth: weight, sound travelling through doors, and the phone light as a trade-off.
- Quotas and night lines are in `NIGHTS` in `js/main.js`, monster speeds in `updMonster`, noise in `footstep`, `leak` and `bigFart`, food in `FOOD` and `POOLS` in `js/map.js`.
- Gas let out while hiding gives you away on purpose, and leaves no stun cloud.
- Headless browsers draw it very slowly, so test with `__ms.step(sec, heldKeys)`. Other hooks: `start`, `tp`, `give`, `gas`, `monTo`, `press`, `skip`, `state`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
