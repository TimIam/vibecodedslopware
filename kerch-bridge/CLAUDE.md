# Kerch Bridge Damage Inspection

A 3D drone inspection of the bridge's arch section, showing publicly known damage with a source for every finding.

- The daily update has its own runbook: follow `tools/kerch-daily.md` exactly.
- `js/data.js` is a dated record, and past days must not change. Check with `node tools/kerch-check.mjs --net`.
- Document public damage only: no coordinates, aim points or strike advice.
- Never copy pictures: use Telegram's own embed, or a link.
- Section sizes, the gap between the ribs and the underwater wreck layout are estimates. Keep them labelled as estimates.
- Hook: `__kb` (`select(id)`, `finish()`, `force()`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
