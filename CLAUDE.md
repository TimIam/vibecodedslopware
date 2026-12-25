# Vibe Coded Slopware

Source for https://vibecodedslopware.com: small static games and toys, no build step. This file holds the rules every project shares. Almost every game folder has its own `CLAUDE.md` with what is particular to that game: where the feel is tuned, how it is tested, what not to change. Read it before editing the game.

This repository is public. Keep passwords, keys, account ids, home network details and anything personal out of every `CLAUDE.md`; those belong in Claude's saved memory.

## Where things are

- **One folder per project** at the top level, and the folder name is its web address: `pit-crew/` is `/pit-crew/`. Don't move or rename a game folder to tidy up: it breaks links, saves and version history. If a rename is really wanted, add it to `MOVED` in `tools/versions.mjs`.
- **Home page:** `index.html` (the cards), `site-nav.*` (top bar), `splash.js` (studio intro), `cards/` (gameplay clips), `the-arcade/` (3D arcade), `mockups/`.
- **Written by tools, never by hand:** `apps.js`, `v/`, `vercel.json`, `sitemap.xml`, `robots.txt`, `og/`, and the `<!-- seo -->` block in each page.
- **Server side:** `api/` (Vercel Functions), `lib/`, `supabase/migrations/`.
- **Not on the public site:** whatever `.vercelignore` lists, including `docs/`, every `tools/` folder and every `CLAUDE.md`. Its folder names match at any depth, so a game that keeps files it needs in a folder called `docs`, `tools` or `supabase` breaks once live.

Families that share code, so check the others after a change:

- The Endgame: `the-endgame-is-me/` holds the rules. `-is-3d/` imports them, `-is-we/` and the WoW addon are generated from them, `-desktop/` packages them for Steam and itch, and `boss-hours-2/` is a separate copy.
- Album games: `3030/`, `36-chambers/`, `american-idiot/`, `american-idiot-rpg/`, `dead-air-opus56/`. The engine was copied from one to the next, not shared.
- Screensavers built from `tools/savers/`: `snowglobe/`, `terrarium/`, `rainwindow/`, `koipond/`, `aurora/`, `desert-chase/`. Edit `src/`, never the built `.html`.
- WoW addons: source in the `*-addon/` folders, download pages in `party-health-pie/`, `whelp/`, `the-endgame-is-me-wow/`.

## Working here

- Several Claude and Codex sessions work in this repository at once, and the main checkout is often behind. Work in a worktree, `git fetch` first, and build on `origin/main`.
- Stage only your own paths, never `git add -A`. Leave other sessions' uncommitted changes alone.
- If a worktree borrows `node_modules` through a junction, unlink it first (`cmd //c rmdir <worktree>\node_modules`), or removing the worktree empties the shared folder.
- Run the site with `node tools/dev.mjs` (port 3131, or set `PORT`). Another checkout may already be on that port, so give browser checks your own.
- Test hooks such as `window.__pc` exist on localhost only. Hidden tabs slow animation down, so step the game through its hook instead of waiting.
- Don't start long recordings or heavy GPU work without asking: this is also the PC Tim plays on.

## Adding a game

The full steps are in `README.md` under "Adding a project". In short: a folder with `index.html`, a card in `index.html` (with `data-cats` and a gameplay clip), the shared top bar, a row in the README table, and a `CLAUDE.md` in the folder. Add the studio splash only when Tim says that game is ready for it.

A game's `CLAUDE.md` should be short: what it is and what Tim asked for, which file holds the tuning, the exact check commands, and the traps. Update it in the same commit as the change that makes it wrong.

## Shipping

Tim's standing rule (25 December 2026): finished work goes live on the website automatically. Don't wait for approval and don't ask; do every step below, then tell him what went live.

1. **Commit** the game on its own. A commit that changes one game becomes a numbered version on its card; one that touches three or more games does not. A `CLAUDE.md` on its own never counts.
2. **Run `node tools/versions.mjs`** after committing. It takes several minutes, so run it in the background and don't stop it halfway: that leaves `v/` half deleted. Look at how much it wrote before committing the result.
3. **Push** to `main`. Pushing does not put anything live.
4. **Deploy once the work is finished and its checks pass.** Never deploy something half done or failing: fix it first, or say what is wrong. A change that doesn't touch the public site, such as these notes, needs no deploy.
5. **Before deploying, compare what is live with `main`.** A deploy replaces the whole site, and other sessions and Codex deploy too, sometimes from folders that were never pushed. If live has something `main` lacks, merge it first.
6. **Deploy `main` itself**, by commit through the Vercel connector, or with the CLI from a clean checkout of `origin/main`. Never deploy from a game branch or a stale checkout: newer games would vanish from the site.
7. **Check the live page** afterwards, including that its files load.

This covers the website. Ideas sent in by the public through Crowd Slop still go through a pull request that Tim reviews (`docs/crowd-slop.md`), and Steam and other stores keep their own steps.
