# vibe coded slopware

Source for **https://vibecodedslopware.com**: small, weird, lovingly vibe-coded things.

Plain static site, no build step. Each project lives in its own folder and gets a card on the home page. Anything that needs a server lives in `api/` as a Vercel Function.

Almost every game folder has a `CLAUDE.md` with its tuning spots, checks and traps, including those not listed here. The top-level [`CLAUDE.md`](CLAUDE.md) has the shared rules.

| Path | What |
|---|---|
| `index.html` | Home page: the card list |
| `gilded-cue/` | Gilded Cue, an online snooker club for up to four players. This folder is the exported browser client only. The source, LAN server and tests are kept outside this repository, and online play runs on the separate `gilded-cue-club` Vercel project. |
| `late-stage-capitalism/` | Late Stage Capitalism, a 30-day worker survival game with nine endings. The rules and events are in `simulation.js`, the animated street is in `city.js`, and progress saves locally under `lsc-save-1`. |
| `taiwan-simulator/` | Taiwan Simulator, a four-year island management game. Run `node --test tools/taiwan-test.mjs` for rules and balance checks, or `node tools/build-taiwan.mjs` to make a portable offline HTML file. The game saves under `taiwan-simulator.v1`. |
| `forge-the-world/` | Forge the World, a pixel action game about learning, created by AUGUSTE_TTV (guest game; built files only). Notes: [`forge-the-world/CLAUDE.md`](forge-the-world/CLAUDE.md) |
| `yo-yo-yo/` | Yo, Yo-Yo! Hanging by a Thread, a climbing game about a yo-yo on one string (early build of a jam entry; built files only). Notes: [`yo-yo-yo/CLAUDE.md`](yo-yo-yo/CLAUDE.md) |
| `loudpad/` | Loudpad, a notepad that reads aloud: tabs, real files, find and replace, and a choice of Microsoft voices with each word highlighted. Notes: [`loudpad/CLAUDE.md`](loudpad/CLAUDE.md) |
| `opening-night/` | Ten Shoe, a chess opening trainer: 49 openings in seven categories, taught move by move and then drilled from memory. Notes: [`opening-night/CLAUDE.md`](opening-night/CLAUDE.md) |
| `murmuration/` | Murmuration, a flock of starlings that turns into 40 moving shapes, and into fish under the water. Notes: [`murmuration/CLAUDE.md`](murmuration/CLAUDE.md) |
| `mark-and-the-benches/` | Mark and the Benches, a cartoon picture book that explains AI benchmarks through a man who loves benches. Notes: [`mark-and-the-benches/CLAUDE.md`](mark-and-the-benches/CLAUDE.md) |
| `toot-suite/` | Toot Suite, a paper-theatre side scroller whose pictures and sounds are cut from the public domain 1928 film *Steamboat Willie*. Notes: [`toot-suite/CLAUDE.md`](toot-suite/CLAUDE.md) |
| `bling-of-the-damned/` | Bling of the Damned, Gem Dandy's shop in the world of Aisle of the Damned, where every piece you make rolls its own rarity, name and stats. Made in Godot; the source is in `bling-of-the-damned/tools/`. Notes: [`bling-of-the-damned/CLAUDE.md`](bling-of-the-damned/CLAUDE.md) |
| `gem-dandy/` | Gem Dandy, a cartoon jewelry shop: serve customers, scan their boxes at the register, judge stones under a loupe, cut gems, hire staff and grow the shop. Made in Godot; the source is in `gem-dandy/tools/`. Notes: [`gem-dandy/CLAUDE.md`](gem-dandy/CLAUDE.md) |
| `gemstone-inspection/` | Gemstone Inspection Simulator, a gem microscope game about telling natural, lab-grown, treated and imitation stones apart. Its rules are C++ compiled to WebAssembly. It plays on the page or as a downloaded offline file. Notes: [`gemstone-inspection/CLAUDE.md`](gemstone-inspection/CLAUDE.md) |
| `voyager-golden-record/` | Voyager Golden Record Simulator, a Windows game made in Unreal Engine 5.9. This folder is only the download page; the project is kept outside this repository. Notes: [`voyager-golden-record/CLAUDE.md`](voyager-golden-record/CLAUDE.md) |
| `a-kerch-too-far/` | A Kerch Too Far, a Kerch Bridge strike simulator with an invented defence. Notes: [`a-kerch-too-far/CLAUDE.md`](a-kerch-too-far/CLAUDE.md) |
| `lincoln-test/` | The Lincoln Test, a blind-vote benchmark: AI models each carve a marble Abraham Lincoln in Sculta. API `api/lincoln.js`. Notes: [`lincoln-test/CLAUDE.md`](lincoln-test/CLAUDE.md), adding models: `lincoln-test/tools/ENTER.md` |
| `banhammer/` | Banhammer, a moderator detective game on a voxel server. Notes: [`banhammer/CLAUDE.md`](banhammer/CLAUDE.md) |
| `giantfall/` | Giantfall, an incremental tree-cutting game. Notes: [`giantfall/CLAUDE.md`](giantfall/CLAUDE.md) |
| `mostly-sword/` | Mostly Sword, a mouse-steered medieval physics arena. Notes: [`mostly-sword/CLAUDE.md`](mostly-sword/CLAUDE.md) |
| `bonsai/` | Desk Bonsai |
| `bonsai-idle/` | Bonsai Idle |
| `strange-weather/` | Strange Weather, a Godot 4.7 web export. Source lives in `C:\Projects\NewerGameIdeas\strange-weather`; rebuild with its `tools/publish_web.sh`, then copy `build/web/*` here |
| `arcade/` | VibeArcade: six drop-in 8-bit games with an embed API (see `arcade/README.md`). Strange Weather opens them from a room in Pinecrest |
| `desktop-bag/` | Desktop Bag: landing page, browser demo, Windows download |
| `matrix/` | Matrix Rain, a screensaver for every monitor. Notes: [`matrix/CLAUDE.md`](matrix/CLAUDE.md) |
| `antfarm/` | Ant Farm: a photoreal colony across every monitor. Notes: [`antfarm/CLAUDE.md`](antfarm/CLAUDE.md) |
| `snowglobe/` `terrarium/` `rainwindow/` `koipond/` `aurora/` | Photoreal screensavers in the Ant Farm mold, one continuous scene across every monitor. Notes: [`snowglobe/CLAUDE.md`](snowglobe/CLAUDE.md), [`terrarium/CLAUDE.md`](terrarium/CLAUDE.md), [`rainwindow/CLAUDE.md`](rainwindow/CLAUDE.md), [`koipond/CLAUDE.md`](koipond/CLAUDE.md), [`aurora/CLAUDE.md`](aurora/CLAUDE.md) |
| `psychic/` | Madame Haiku, a 16-bit fortune teller: tarot spreads and horoscopes read one beat at a time. Cards are shuffled in the browser (`deck.js` is shared with the API) |
| `caseodle/` | Caseodle, a five-letter word game with unlimited puzzles for CaseOh's chat (fan-made, unaffiliated). Notes: [`caseodle/CLAUDE.md`](caseodle/CLAUDE.md) |
| `mycelium/` | Mycelium, a SimAnt-style colony sim where you are the fungus. Notes: [`mycelium/CLAUDE.md`](mycelium/CLAUDE.md) |
| `quarterly-rollout/` | Quarterly Rollout, an original office-chair action game ("Ambivalent Software"). Notes: [`quarterly-rollout/CLAUDE.md`](quarterly-rollout/CLAUDE.md) |
| `bear-run/` | Bear Run, a 3D downhill game with something on your tail. Notes: [`bear-run/CLAUDE.md`](bear-run/CLAUDE.md) |
| `pour-decisions/` | Pour Decisions, a cartoon bartending game. Notes: [`pour-decisions/CLAUDE.md`](pour-decisions/CLAUDE.md) |
| `swivel-shift/` | Swivel Shift: the pinned fan web port of an older office-chair game (dombeef/harry-handsome-executive-decomp @ 3f775e3) with all art, fonts, sound, music and picture text replaced by new work; code, levels and in-game text unchanged. Notes: [`swivel-shift/CLAUDE.md`](swivel-shift/CLAUDE.md) |
| `demolition/` | Rack & Ruin, a first-person data center demolition game at real equipment scale (Three.js + Rapier, ES modules from a CDN, no build). Notes: [`demolition/CLAUDE.md`](demolition/CLAUDE.md) |
| `roughing-it/` | Roughing It, a trail game in three parts after Mark Twain's 1872 book: Nevada (the stage, silver fever, the newspaper), San Francisco, and the Pacific. Notes: [`roughing-it/CLAUDE.md`](roughing-it/CLAUDE.md) |
| `timberline/` | Timberline, a tree felling sim: size up, notch, back cut (or bore cut), wedges and escape route, from an axe to chainsaws to a harvester (three.js r182 + three-bvh-csg from jsDelivr, no build). Notes: [`timberline/CLAUDE.md`](timberline/CLAUDE.md) |
| `datacenter/` | UPTIME: Garage to Hyperscale, a 3D data-center idle game (three.js, no build step). Notes: [`datacenter/CLAUDE.md`](datacenter/CLAUDE.md) |
| `fell-swoop/` | Fell Swoop. The giant sequoia run combines weighted swipe controls (`js/sweep.js`), a deformable trunk (`js/redwood.js`), a rigged faller (`js/stand.js`) and the Giantfall progression (`js/mill.js`). Notes: [`fell-swoop/CLAUDE.md`](fell-swoop/CLAUDE.md) |
| `craps/` | Craps (DEMO), a multiplayer 3D casino craps table (three.js 0.160.0, cannon-es 0.20.0 and three/addons from jsDelivr, no build step for the game itself). Notes: [`craps/CLAUDE.md`](craps/CLAUDE.md) |
| `safe-water/` | Safe Water, a Myst-style node-to-node puzzle adventure in Mark Twain's world (three.js 0.185.1 from jsDelivr, no build, no assets: every model, texture and sound is made in code). Notes: [`safe-water/CLAUDE.md`](safe-water/CLAUDE.md) |
| `pit-crew-2027/` | Pit Crew 2027, a standalone 3D edition. Three.js is bundled under vendor/. Notes: [`pit-crew-2027/CLAUDE.md`](pit-crew-2027/CLAUDE.md) |
| `pit-crew/` | Pit Crew '26, a reverse racing game: you are the pit crew. Notes: [`pit-crew/CLAUDE.md`](pit-crew/CLAUDE.md) |
| `hostile-fauna/` | Hostile Fauna, a reverse sci-fi FPS RPG: you are the four-million-year-old native, a human colony fleet is sure it is the hero, and your weapons put soldiers back in orbit unharmed. Notes: [`hostile-fauna/CLAUDE.md`](hostile-fauna/CLAUDE.md) |
| `stay-with-me/` | Stay With Me, a realistic paramedic simulation: drive Medic 14 around Halloran Falls, assess and treat patients against a real-time physiology model, and do invasive procedures by hand through an anatomical model. Notes: [`stay-with-me/CLAUDE.md`](stay-with-me/CLAUDE.md) |
| `dit-happens/` | Dit Happens, a Morse code trainer with single-A graphics: ships signal from the dark and you copy them before they reach the rocks (Canvas 2D and WebAudio, no assets, no build). Notes: [`dit-happens/CLAUDE.md`](dit-happens/CLAUDE.md) |
| `the-endgame-is-me/` | The Endgame is Me, a reverse boss fight in top-down pixel art drawn in code at 320×180 (no assets, no build). Notes: [`the-endgame-is-me/CLAUDE.md`](the-endgame-is-me/CLAUDE.md) |
| `the-endgame-is-we/` | The Endgame is We, the two-player online co-op sequel. Notes: [`the-endgame-is-we/CLAUDE.md`](the-endgame-is-we/CLAUDE.md) |
| `the-endgame-is-3d/` | The Endgame is 3D, the whole of The Endgame is Me drawn in 3D (three.js r187 vendored, GLB models built by the Blender scripts in `blender/`, no build step). Notes: [`the-endgame-is-3d/CLAUDE.md`](the-endgame-is-3d/CLAUDE.md) |
| `the-endgame-is-war/` | The Endgame is War, a turn-based empire game with real-time battles fought on the same land as the map, using The Endgame is 3D's realistic models packed for crowds (three.js from that folder, no build step). Notes: [`the-endgame-is-war/CLAUDE.md`](the-endgame-is-war/CLAUDE.md) |
| `boss-hours-2/` | Boss Hours 2: The Sequel, a cash-in sequel to The Endgame is Me (then called Boss Hours) built from its code, with the store swapped for a roguelike level-up. Notes: [`boss-hours-2/CLAUDE.md`](boss-hours-2/CLAUDE.md) |
| `binding-order/` | Binding Order, a lockpicking simulator drawn as a live blueprint (three.js 0.185.1 from jsDelivr, no build). Notes: [`binding-order/CLAUDE.md`](binding-order/CLAUDE.md) |
| `projection-mayhem/` | Projection Mayhem, a first-person projectionist sim with Fight Club references. Notes: [`projection-mayhem/CLAUDE.md`](projection-mayhem/CLAUDE.md) |
| `shop/` | Wear the Slop, the merch shop: tees and hoodies printed on demand by Printful, paid on Stripe. Notes: [`shop/CLAUDE.md`](shop/CLAUDE.md) |
| `splash.js` | The studio splash: a 16-bit VIBE CODED SLOPWARE intro drawn in code, about 4.5 seconds, skippable. Opt-in: a game adds `<script src="/splash.js"></script>` before its own scripts, or `data-manual` and `SlopwareSplash.play()`; `await SlopwareSplash.ready` waits for it. Add `?splash=1` to a URL to force it, `?splash=2.5` to freeze a frame |
| `puck-around/` | Puck Around & Find Out, arcade hockey for up to four online (two a side, computer skaters fill in) or one against the computer. Notes: [`puck-around/CLAUDE.md`](puck-around/CLAUDE.md) |
| `dreidel/` | Nun of Your Business, online dreidel for Hanukkah: three.js room (window, menorah on the sill, snow, gelt) with every texture drawn on canvases, no image files. Notes: [`dreidel/CLAUDE.md`](dreidel/CLAUDE.md) |
| `toil-and-trouble/` | Toil & Trouble, a 16-bit witches-and-cauldrons side-scroller drawn in code at 384×216 (no assets, no build). Notes: [`toil-and-trouble/CLAUDE.md`](toil-and-trouble/CLAUDE.md) |
| `augmented-treality/` | Augmented Treality, a Christmas tree builder that stands the tree in your room through the phone camera (three.js 0.185.1 from jsDelivr, no build, no assets). Notes: [`augmented-treality/CLAUDE.md`](augmented-treality/CLAUDE.md) |
| `bear-run-app/` | Bear Run as an Android app (Capacitor 8, not deployed). Notes: [`bear-run-app/CLAUDE.md`](bear-run-app/CLAUDE.md) |
| `augmented-treality-app/` | Augmented Treality as native iPhone and Android apps (Capacitor 8, not deployed). Notes: [`augmented-treality-app/CLAUDE.md`](augmented-treality-app/CLAUDE.md) |
| `3030/` | 3030, a 16-bit album game and fan tribute to Deltron 3030 at SNES resolution (256×224, no assets, no build). Notes: [`3030/CLAUDE.md`](3030/CLAUDE.md) |
| `american-idiot/` | American Idiot: A 16-Bit Rock Opera, a fan tribute to Green Day's American Idiot, built on the 3030 engine (256×224, no assets, no build). Notes: [`american-idiot/CLAUDE.md`](american-idiot/CLAUDE.md) |
| `american-idiot-rpg/` | American Idiot RPG, a 16-bit JRPG fan tribute to Green Day's American Idiot on the 3030 engine (256×224, no assets, no build), separate from `american-idiot/`. Notes: [`american-idiot-rpg/CLAUDE.md`](american-idiot-rpg/CLAUDE.md) |
| `dead-air-opus56/` | Dead Air: A Public Access RPG, an original 16-bit JRPG (256×224, no assets, no build) on the American Idiot RPG engine. Notes: [`dead-air-opus56/CLAUDE.md`](dead-air-opus56/CLAUDE.md) |
| `slopcord/` | Slopcord, a Discord replacement you run yourself (not deployed with the site): servers, channels, DMs, voice, video and screen sharing, with the things Discord sells as Nitro on for everyone. Double-click `slopcord/start.cmd` to run it. Notes: [`slopcord/README.md`](slopcord/README.md) |
| `live/` | Slop TV, live streaming: `/live/` lists who is live, `/live/watch/?c=<handle>` is the player (one video per monitor: pick one, all at once, or picture in picture), `/live/studio/` is where a streamer signs in, sets up a channel, manages the stream key and goes live with one to four screens. Notes: [`live/CLAUDE.md`](live/CLAUDE.md) |
| `the-arcade/` | The 3D arcade behind the home page's **Enter Arcade** button (three.js, no build). Notes: [`the-arcade/CLAUDE.md`](the-arcade/CLAUDE.md) |
| `ai-training/` | AI Training: how Tim can help with small or large projects. Linked from the 🎓 tab on every page's top bar. The form only writes an email in the visitor's own mail app |
| `partners/` | Partners: the sites we team up with, one card each. Linked from the 🤝 button beside **Enter Arcade** on the home page |
| `slop-files/` | The Slop Files: leftover videos and music to reuse in other games, in categories, with a music player. Put new ones in `files/` as `slop-NNN.mp4` or `.mp3` and add them to the page. `node tools/slop-files-logo.cjs` draws the logo; `python tools/card-clips/slop-files.py` cuts the home page clip |
| `api/` | Vercel Functions (Node). `reading.js` streams a tarot or astrology reading; `horoscopes.js` writes all twelve signs once a day (CDN-cached per date). Both pick the newest `claude-haiku-*` model via `lib/haiku.js`. Need `ANTHROPIC_API_KEY`. `shop-checkout.js` opens a Stripe Checkout for a cart (GET says whether the shop is open); `shop-webhook.js` turns a paid checkout into a Printful order. Both use `lib/shop.js` (plain fetch, no SDKs) |

## Adding a project
1. Put it in its own folder with an `index.html` and a short `CLAUDE.md` (tuning spots, check commands, traps). Keep the table above to one line per project; the detail goes in that file.
2. Add a card to `index.html` linking to it **with a trailing slash** (`/my-thing/`), so relative paths resolve. The page sorts the cards itself (latest update, first release, popular, A–Z), so where it goes in the file does not matter.
   Give it a gameplay clip too: write `tools/card-clips/<slug>.mjs`, run `node tools/card-clips.mjs <slug>` (it writes `cards/<slug>.mp4` and `.jpg`), and add the `has-clip` class and `<video class="clip">` line the other cards have. Clips play only while the mouse is over them.
3. Every standalone HTML page, including full-screen games and demos, uses the fixed `.site-topbar` home/support navigation and loads `/site-nav.css` and `/site-nav.js`. Reuse the verified Buy Me a Coffee destination (`https://buymeacoffee.com/twilliamja0`); keep page-specific controls in the bar. Matrix background/embed surfaces retain their navigation-free rendering.
4. After committing, run `node tools/versions.mjs` and commit what it writes (`apps.js`, `v/`, `vercel.json`, and the new picture in `the-arcade/screens/` for its arcade cabinet). That gives the card its version number, dates, prompts, tokens and the "Older versions" button. Every commit that changes just one game is a version; older ones are served from `/v/<slug>/<n>/`, where `v/` holds only the files that differ from today and `vercel.json` sends every other path to the live folder. Games with heavy art are held back by two lists at the top of the script: `CLOSED` (Aisle of the Damned) stops copying history after a given commit, leaving its committed folders untouched, and `TODAYS_ART` (The Endgame is 3D models) lets older versions use the current files. A new game made in Claude Code needs its session id added to `SESSIONS` in that script for prompts and tokens; visits come live from the site's own counter (`api/visits.js`, last 30 days), which counts a page once `lib/storefront/catalog.json` lists it; the script updates that file too, so commit it.
5. `tools/versions.mjs` ends by running `tools/seo.mjs`, so also commit what that writes: the `<!-- seo -->` block in each page's head (canonical link, Open Graph and Twitter tags, schema.org JSON-LD, built from the page's `<title>`, its meta description and its card), the share card `og/<slug>.png`, `sitemap.xml` and `robots.txt`. Give the page a real `<title>` and `<meta name="description">`; tags you write yourself outside the block are kept. `node tools/seo.mjs` runs it on its own.

### Storefront analytics (private)
`admin/` + `api/admin.js`, `api/track.js`, `api/storefront-sync.js`: the owner/collaborator sales and downloads dashboard meant for admin.vibecodedslopware.com, gated by Supabase Auth plus an explicit `storefront.members` list and RLS. `/track.js` counts site downloads and store clicks without storing addresses. Not live yet; prerequisites, onboarding and test results are in `docs/storefront-analytics.md`. Tests: `npm run test:storefront`.

## Local dev
The static pages work from any file server. To run the API too:

```bash
npm install
echo ANTHROPIC_API_KEY=sk-ant-... > .env.local   # or: npx vercel env pull .env.local
npm run dev                                       # http://localhost:3131
```

`tools/dev.mjs` serves the site and mounts `api/*.js` the way Vercel does (Web `Request` in, streamed `Response` out). It is not part of the deploy.

## Deploy
Hosted on Vercel (project `vibecodedslopware`). Pushing to GitHub does **not** deploy. Read "Shipping" in `CLAUDE.md` first: compare what is live with `main`, then deploy `main` itself. With the CLI, from a clean, up-to-date checkout of `main`:

```bash
vercel link --yes --project vibecodedslopware   # once per machine
vercel deploy --prod --yes
```

`vercel deploy` replaces the whole site with this folder's contents. It uploads git-ignored files too, so anything that must stay off the public site goes in `.vercelignore` (which says why for each entry). If anything was deployed from somewhere else, pull it into this folder and commit it first.

`api/reading.js` needs `ANTHROPIC_API_KEY` set on the Vercel project (Settings → Environment Variables, or `npx vercel env add ANTHROPIC_API_KEY production`). Without it the psychic page loads but every reading fails with "the crystal ball isn't plugged in".

### Turning on the shop
Until all three secrets below are set, the shop page and try-on work but checkout reads "Checkout opens soon".

1. **Printful**: create a store of type *Manual order platform / API*, then Developer Portal → create a private token for that store with the orders scope → `PRINTFUL_API_TOKEN`. (An account-level token also needs `PRINTFUL_STORE_ID`.) Add a billing card in Printful; it charges you the base cost when an order goes to production.
2. **Stripe**: Developers → API keys → secret key → `STRIPE_SECRET_KEY`. Developers → Webhooks → add endpoint `https://vibecodedslopware.com/api/shop-webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded` → its signing secret → `STRIPE_WEBHOOK_SECRET`.
3. `npx vercel env add <NAME> production` for each, then deploy.

Orders arrive in Printful as **drafts** to approve by hand. Once a few have gone through cleanly, set `PRINTFUL_CONFIRM=1` to send them straight to production. Sales tax isn't collected (Stripe Tax is off); turn on `automatic_tax` in `api/shop-checkout.js` if you register for it.
