# Snowbody's Safe: the contract

8 v 8 online snowball dodgeball at vibecodedslopware.com/snowbodys-safe/. Static files plus three.js r187 (vendored),
plain ES modules, no build step, no bundler, no TypeScript. One owner per file. If you need something in a file you do not
own, say so in your report; do not edit it.

## The game

- Two teams of eight, Ember (0, z < 0) and Frost (1, z > 0). Empty seats are played by bots, so a match starts at once.
- **Round:** `prep` (22 s: a shimmering barrier on the centre line; pack snowballs, build one snow wall each, take
  positions, no throwing) then `fight` (70 s: you must stay on your own half) then `whiteout` (60 s: the centre line opens,
  a blizzard rolls in) until a team is wiped out. Time out: more players standing wins, equal = draw, replay the round.
- **One hit and you are out** for the round, wherever it lands. No catching. Friendly snowballs splat but do not count.
  A ball that has touched anything is dead. Out players watch a teammate (click to change), then come back next round.
- **Throwing pins you.** Winding up slows you to a crawl; from release to the end of the follow-through your feet are
  planted. You cannot roll while your arm is committed. Right mouse cancels a wind-up.
- **Dodge roll:** fast, low, commits you to a direction. No invulnerability: you survive because you are small and moving.
- **Packing:** hold to pack. Longer = denser: powder (light, slows quickly, bursts in the air if thrown too hard), packed,
  ice (heavy, flat, slow to make). Carry five. You cannot move while packing.
- First to 3 rounds takes the match, then a new match on another random level, same people, teams evened up.
- Third person over the right shoulder by default; V switches to first person and back at any moment.
- Tone: dry, warm, a little unhinged. Neighbourhood feud treated as total war. Short lines. No crude jokes.

**Controls:** WASD move, mouse aim, hold/release left = wind up/throw, right = cancel wind-up (else tighter aim),
Space = dodge roll in the move direction, Shift = sprint, C or Ctrl = crouch, E hold = pack, F hold = build wall (prep only),
V = view, Q = shoulder swap, 1-4 = emotes, Tab = scoreboard, Esc = menu. Gamepad and touch too.

## World

Metres, Y up, right-handed, three.js axes. Yaw 0 looks along +Z; forward = (sin yaw, 0, cos yaw); right = (-cos yaw, 0, sin yaw).
Pitch positive looks up. Characters face +Z in their own space, so a character's LEFT hand is at +X.
Angles in radians. Playfield centred on the origin, x in [-w/2, w/2], z in [-l/2, l/2], about 34 x 50.
Time in the sim is `tick` (integer, 60 a second).

## Shared code: `js/shared/` (pure, no DOM, no three.js, must run in Node and be deterministic: no Math.random, no Date)

### tune.js — all balance numbers (written; owner SIM). 
### rng.js (PHYS) `rng(seed)` -> function returning [0,1); `hash(...ints)` -> uint32
### physics.js (PHYS)
Real snowball flight from published work, cited in docs/PHYSICS.md.
- `GRADES = ['powder','packed','ice']`, `gradeOf(q)`; `q` in [0,1] is pack quality.
- `ballFromPack(seconds) -> q` ; `ballProps(q) -> { radius, density, mass, cohesion }`
- `throwSpeed(q, charge) -> m/s` (charge 0..1), from human throwing data as a function of mass
- `makeBall({ id, owner, team, tick, x,y,z, vx,vy,vz, wx,wy,wz, q, seed }) -> ball` (plain numbers only)
- `stepBall(ball, dt, wind) ` mutates; gravity, quadratic drag with Reynolds-dependent Cd, Magnus lift, spin decay, wind,
  mass shedding, and in-flight breakup for weak balls (`ball.burst = true`)
- `windAt(level, tick, x, y, z, storm, out) -> out {x,y,z}` deterministic gusts
- `impact(ball, nx,ny,nz, targetKind) -> { energy, splat: 0..1, stick: 0..1, fragments }` for effects
- `solveAim(from, target, targetVel, q, charge, level, tick) -> { yaw, pitch, time } | null` for bots
### world.js (PHYS)
- `makeWorld(level, walls) -> world`; `world.ground(x,z) -> y`; `world.surface(x,z) -> 'snow'|'ice'|'wood'|'road'|'deck'`
- `world.move(p, r, h, dx, dz)` slides a standing cylinder through colliders, sets p.x,p.y,p.z (steps up <= 0.45)
- `world.sweep(x0,y0,z0, x1,y1,z1, r) -> null | { t, nx,ny,nz, kind: 'ground'|'prop'|'wall', id }` swept sphere, grid accelerated
- `world.ray(...)`-> same, r = 0; used by the camera and bots' line of sight. `world.setWalls(walls)`.
### levels/index.js + levels/<id>.js (layout data; one level owner each, format below)
### sim.js (SIM)
```
const sim = createSim({ seed, levelId, roster })        // roster [{ slot, name, team, bot, look, skill }]
sim.state = { tick, levelId, seed, phase, phaseEnd, round, score:[a,b], players[16], balls[], walls[], storm, matchNo }
player = { slot, name, team, bot, look, skill, on, alive, x,y,z, vx,vz, yaw, pitch, act, actT, stamina, charge, rollX, rollZ, cool,
           ammo:[q,...], builds, view, seq, outs, hits, throws, rollsDodged, outBy }
act: 'free' | 'windup' | 'release' | 'follow' | 'roll' | 'recover' | 'pack' | 'build' | 'out'
sim.setInput(slot, input)            sim.step()          // exactly one tick
sim.drain() -> events since last call                    sim.join(entry) / sim.leave(slot)  // swaps with a bot
sim.serialize() -> JSON-able    createSim.from(json)     // host migration
stepPlayer(player, input, world, phase, dt, tick)        // exported and pure: guests predict themselves with it
input = { seq, mx, mz (-1..1, camera-relative: mz forward, mx right), yaw, pitch, btn (bitmask) }
BTN = { fire:1, cancel:2, roll:4, sprint:8, crouch:16, pack:32, build:64, e1:128, e2:256, e3:512, e4:1024 }
phases: 'warmup' 'prep' 'fight' 'whiteout' 'roundEnd' 'matchEnd'
events (all carry tick): throw{ball}  splat{id,x,y,z,nx,ny,nz,kind,splat,energy,vx,vy,vz,q}  hit{slot,by,ball,x,y,z,vx,vy,vz,part,dist,speed}
  friendly{slot,by,x,y,z}  burst{id,x,y,z,vx,vy,vz}  near{slot,by}  roll{slot}  packed{slot,q}  wallUp{wall}  wallHit{id,hp,x,y,z}
  wallDown{id}  phase{phase,round}  roundWon{team,score,mvp}  matchWon{team,score,awards}  emote{slot,n}  join/leave{slot,name}  empty{slot}
```
The next match (new level, evened teams, matchNo+1) is started by the sim itself after matchEnd.
### bots.js (BOTS) `createBots(sim, seed)`, `.think()` once a tick, writes `sim.setInput`. Each bot has a personality and skill.
### protocol.js (NETCODE) binary: `packSnap(sim, ackBySlot)`, `unpackSnap(buf)`, `packInputs(list)`, `unpackInputs(buf)`, events as compact JSON.

### Level layout format (`js/shared/levels/<id>.js`, default export)
```
{ id, name, tagline, size:{ w, l }, seed,
  height(x,z) -> y        // smooth, gentle (slope <= 20 deg inside play), must be cheap and deterministic
  surface(x,z) -> 'snow'|'ice'|'wood'|'road'|'deck',     snow(x,z) -> depth in metres 0..0.35 (drawn + footprints)
  colliders: [{ id, t:'box', x,y,z, hx,hy,hz, ry } | { id, t:'cyl', x,y,z, r, h }],     // y = centre for box, base for cyl
  props: [{ m:'<glb name>', x,y,z, ry, s, c:<collider id or null> }],                  // everything visible inside the fence
  spawns: [ [ {x,z} x8 ], [ {x,z} x8 ] ],  bench: [ {x,y,z,ry}, {x,y,z,ry} ],           // out players cheer here
  wind: { x, z, gust, turb }, tempC, light: 'golden'|'night-market'|'aurora'|'dawn'|'moonlit', music: '<track id>' }
```
Fair for both sides (rotational or mirror symmetry of *cover*, dressing may differ). Per half: 6 to 9 pieces of cover, a mix of
waist-high (0.9 to 1.2 m, crouch behind, throw over), full-height, and one risky forward spot. Nobody can be hit in their
spawn without a lob. Lanes of 2 m or more everywhere. Nothing to get stuck on.

Levels: `maple-court` **Maple Court** (cul-de-sac at golden hour: parked cars, mailboxes, hedges, a plough, too many inflatables) ·
`frostmarket` **Frostmarket** (night market: stalls, string lights, carousel, great tree) · `black-ice` **Black Ice** (frozen lake under the
aurora: fishing shacks, a truck through the ice, real slippery patches) · `last-chair` **Last Chair** (ski area at dawn: moving chairlift overhead,
snowcat, race gates, lodge) · `stuck-fast` **Stuck Fast** (a wooden expedition ship locked in pack ice, moonlight and lanterns).

## Browser code

- `render/engine.js` (ENGINE) `createEngine(canvas, quality)` -> `{ THREE, renderer, scene, camera, sun, quality, setQuality, onFrame, render(dt), resize, stats, dispose }`.
  HDR target, ACES-like filmic grade, bloom, soft contact shading, vignette, storm fog, cascaded or well-fitted sun shadow. Presets low/medium/high/ultra + auto.
- `render/surfaces.js` (SURFACES) dresses GLB materials by name. `dress(object3D, { team })`.
- `render/assets.js` (ENGINE) `await loadProp(name)`, `loadChar(id)`, `instanced(name, transforms) -> Object3D`, progress events, caching.
- `render/snow.js` (SNOW) `createSnow(engine, level) -> { mesh, stamp(x,z,r,depth,dx,dz), update(dt, camera), clear() }` displaced sparkling snow with real footprints and roll furrows.
- `render/sky.js` (SKY) `createSky(engine, level) -> { update(dt, t, storm, camera) }` sky, sun/moon, fog, falling snow blown by `windAt`, aurora, whiteout.
- `render/rig.js` + `render/anim.js` (RIG) `createCharacter(lookId, team) -> { group, update(dt, view), handWorld(out), headWorld(out), setFirstPerson(bool), flash(), setTeam(t), dispose() }`
  `view = { x,y,z, vx,vz, yaw,pitch, act, actT, charge, crouch, rollX,rollZ, alive, surface, emote, hit:{vx,vy,vz,part}|null, ammoQ|null }`.
- `render/vfx.js` (VFX) `createVfx(engine, level) -> { event(e, ctx), ball(view), update(dt) }` balls with powder trails, bursts, splats that stick to things, breath, wall building, snow kicked up by feet and rolls.
- `render/walls.js` (VFX) player-built snow walls and the centre barrier. `render/camera.js` (CAMERA) third/first person, collision, spectating.
- `levels/<id>.js` (level owner) `build(engine, level, kit) -> { group, update(dt, t, state), dispose() }` everything outside the layout: backdrop, animated pieces, lights.
- `net.js` (NET) matchmaking + WebRTC. `session.js` (NETCODE) one interface over solo, hosting and joining:
  `createSession({ mode:'solo'|'online', name, look, code, private }) -> { on, state, me, view(slot, now), balls(now), walls, sendInput(input), rtt, isHost, queue, leave() }`.
- `input.js` (INPUT) keyboard/mouse/gamepad/touch, rebinding, sensitivity -> `input`. `hud.js`, `menu.js`, `css/` (UI). `audio.js`, `music.js` (AUDIO). `main.js` (ENGINE) ties it together.
- `audio.play(name, { x,y,z, gain, rate })`, `audio.event(e, ctx)`, `audio.listener(camera)`, `audio.ambience(level)`, `music.play(id)`, `music.intensity(0..1)`.

### Netcode in one paragraph
A player's browser hosts: it runs `sim` at 60 Hz and sends 20 snapshots a second; guests send inputs 30 times a second (last few repeated). Guests predict
themselves with `stepPlayer`, replaying unacknowledged inputs. Balls are **not** in snapshots: a `throw` event carries everything and each machine flies the ball
with the same `stepBall`. Guests draw their own body and all balls at *predicted* time (the host tick at which their current input will be used), so what
you dodge on your screen you dodge on the host. Other players are drawn ~110 ms in the past. The host alone decides hits. Every 2 s it sends a full
`serialize()` so that any guest can take over if the host leaves.

### Matchmaking
Postgres functions on Supabase project `rnvbhpuuefctidhzckzd` (schema `snow`, only `public.snow_*` functions reachable). At most 10 rooms; after that you
wait in a numbered queue and are let in, in order, when a seat or a room frees up. A public seat held by a bot is a free seat. Private rooms have 5-letter codes.
Signalling uses Supabase Realtime broadcast only. `?net=local` swaps matchmaker and signalling for a same-browser fake (BroadcastChannel), `?offline` = solo.

## Characters

One skeleton for everyone, same hit volume for everyone. T-pose, metres, character's left = +X, facing +Z:
hips(0,.86,0) spine(0,.98,0) chest(0,1.16,0) neck(0,1.38,0) head(0,1.46,0; crown about 1.74 without hat)
upperarm.L(.20,1.33,0) forearm.L(.45,1.33,0) hand.L(.68,1.33,0; fingertips .82) thigh.L(.11,.82,0) shin.L(.11,.45,0) foot.L(.11,.09,0) toe.L(.11,.03,.13); `.R` mirrored.
Parents: hips>spine>chest>neck>head, chest>upperarm>forearm>hand, hips>thigh>shin>foot>toe. GLTFLoader strips dots from names: accept both `hand.L` and `handL`.
The loader rebuilds the skeleton from these positions with identity rest rotations, so only vertex positions and named weights matter, not bone rolls.
Looks (assets/chars/<id>.glb): `grandma` `mailman` `lumberjack` `skipro` `goth` `goalie` `kid` `yeti` (a person in a yeti costume).

## Look: stylised realism

Not photoreal, not low-poly, not flat-shaded. Believable light, materials and proportions; simplified, chunky, slightly exaggerated shapes. Think of a feature-animation
winter. Real snow behaviour: blue shadows, warm rims, sparkle, soft edges where snow sits on things. Every model:
1. **Material** reads at 10 m: knit, puffer nylon, painted steel, bark, ice, with roughness that varies.
2. **Three sizes of shape:** silhouette, secondary forms, small accents. Bevelled edges. No bare boxes.
3. **Colour that moves:** hue shifts, darker at the base, worn edges, baked AO in vertex colour.
4. **Snow on it:** anything outdoors wears a believable cap of snow on its upper faces, modelled as soft thick geometry, material `srf_snow`.
Original designs only: no brands, no existing characters.

Material names in GLBs: `srf_<surface>` (UV0 in metres) or `srfw_<surface>` (projected, no UVs), `team` / `team2` (tinted with the team colour), `glow_<rrggbb>` (emissive),
`glass`. Vertex colour COLOR_0 multiplies everything. Surfaces: snow ice wood planks bark leaf needle plaster brick stone asphalt metal paint rust chrome rubber cloth knit
puffer leather fur skin hair plastic glass_frost rope canvas paper. Unknown names fall back to vertex colour.

Budgets: character 9k tris/500 KB; hero prop 12k/600 KB; prop 3k/150 KB; repeated prop 1.2k. Max 4 materials a prop. A level downloads under 5 MB and draws under 180 calls on high.
60 fps at 1080p on a laptop with integrated graphics on low.

## Working rules

- Only touch your own files. Do not commit, push, switch branches or stash: the lead commits. Never stop processes you did not start.
- Heavy jobs (Blender, a browser) go through the queue: `node "C:/Users/twill/AppData/Local/Temp/claude/s/695927813862/scratchpad/slot.mjs" <cmd> <args>`. One at a time each, close what you open.
- Scratch files and screenshots: `C:/Users/twill/AppData/Local/Temp/claude/s/695927813862/scratchpad/<your name>/`.
- Page: `http://localhost:3344/snowbodys-safe/` (dev server is running; never start your own on that port). Browser tests: playwright-core (in node_modules) with
  `executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe'`, args `--mute-audio --use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, headless.
- Tests must be silent and must not use the live database (use `?offline` or `?net=local`) unless you are the NET owner.
- Blender 5.1: `"C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup --python x.py`. Sculta: `sculta --help`, `sculta spec`. No paid services.
- Look at your work with your own eyes (screenshots, Read them) and criticise it hard; three rounds for anything visible. Comments in code: short, plain, say why.
- Final report: what works (and how you checked), what does not, lines needed in files you do not own. Never claim something you did not run.
