# Heal Pie (Party Health Pie) addon source

A radial five-man party meter for World of Warcraft: `forever/` for Classic Forever and `retail/` for retail.

- The two are full copies, so apply every fix to both.
- Party health and power are secret values in this client: they can't be compared or computed on, not even with nil. The wedges are sprite sheets picked by a curve for that reason.
- `tools/addon-watch/` releases from here. A release by hand must also update its `state.json`, or the next automatic one ships old code.
- Ask Tim before copying a build into the game's AddOns folder.
- The download page is `party-health-pie/`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
