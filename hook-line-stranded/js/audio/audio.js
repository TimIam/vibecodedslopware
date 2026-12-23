// The sound director: listens to the game and drives ambience, music, tackle and vessel sounds. See docs/CONTRACT.md.
// Nothing exists until the first gesture. Synthesis runs in a worker (synth-worker.js); the frame only schedules.
//   ctx.audio.play(name, {volume, pos, pan, rate})   ctx.audio.setEngine({throttle 0..1} | null)   ctx.audio.debug
import { clamp, lerp } from './dsp.js';
import { createEngine } from './engine.js';
import { createAmbience, voicesOf } from './ambience.js';
import { createPlayer, playFanfare, warmFanfares } from './music.js';
import { VOICES } from './voices.js';

// name -> [voice, gain, reverb send]
export const SFX = {
  step_sand: ['step_sand', 0.3, 0], step_snow: ['step_snow', 0.27, 0.05], step_mud: ['step_mud', 0.27, 0], step_wood: ['step_wood', 0.4, 0.04], step_stone: ['step_stone', 0.55, 0.12], step_water: ['step_water', 0.26, 0],
  buy: ['buy', 0.42, 0], sell: ['sell', 0.32, 0], eat: ['eat', 0.42, 0], cast: ['cast', 0.4, 0.05], plop: ['plop', 0.4, 0.12], splash: ['splash', 0.46, 0.15], splash_small: ['splash_small', 0.34, 0.1], splash_big: ['splash_big', 0.62, 0.22],
  reel: ['reel_tick', 0.16, 0], snap: ['snap', 0.6, 0.18], slip: ['slip', 0.45, 0.08], bite: ['gulp', 0.6, 0.12], nibble: ['nibble', 0.4, 0.06], bail: ['bail', 0.28, 0], hook_set: ['hook_set', 0.5, 0.05], flop: ['flop', 0.42, 0.04], drip: ['drip', 0.25, 0.1],
  ui_click: ['ui_click', 0.36, 0], ui_open: ['ui_open', 0.28, 0], salvage: ['salvage', 0.5, 0.06], build: ['build', 0.52, 0.12], horn: ['horn', 0.27, 0.45], firework: ['firework', 0.55, 0.5],
};
const UI = /^ui_|^buy$|^sell$|^eat$/;
const WARM = ['step_sand', 'step_wood', 'cast', 'plop', 'splash', 'splash_small', 'nibble', 'gulp', 'reel_tick', 'bail', 'hook_set', 'snap', 'slip', 'rod_creak', 'rod_bell', 'flop', 'splash_big', 'step_water', 'step_stone', 'ui_click', 'ui_open', 'buy', 'sell', 'eat', 'drip'];

export function createAudio(ctx) {
  let ac = null, eng = null, amb = null, place = null, moved = false;
  const last = {}; // name -> time, so an event and an sfx for the same thing sound once
  const st = { dist: 0, rate: 0, fight: false, hooked: null, nextTick: 0, nextCreak: 0, tick: 0, retrieve: 0, power: 0, cast: false, prev: 'idle', senseT: 0, shore: 1, pier: 0, camX: 0, camZ: 0, speed: 0, warnedVol: -1 };
  let drag = null, sing = null, motor = null, wash = null, engineCmd, vesselReq = false;
  const calm = {}; let current = null, reactive = null, quietUntil = 0, variation = {};

  const settings = () => ctx.state?.data?.settings || { volume: 0.8, music: 0.6 };
  const locationId = () => ctx.world?.current?.id || ctx.state?.data?.island || 'castaway';
  function place3d(pos) { // pan and distance from the camera
    const c = ctx.camera, dx = pos.x - c.position.x, dz = pos.z - c.position.z, d = Math.hypot(dx, dz) || 1, e = c.matrixWorld.elements;
    return { pan: clamp((dx * e[0] + dz * e[2]) / d * Math.min(1, d / 4) * 0.8, -0.85, 0.85), gain: 1 / (1 + Math.max(0, d - 3) * 0.055), lp: d > 12 ? clamp(9000 - (d - 12) * 130, 1400, 9000) : 0, d };
  }
  function play(name, { volume = 1, pos = null, pan = 0, rate, at } = {}) {
    if (!eng || ac.state !== 'running') return null;
    if (name === 'land' || name === 'land_rare') return fan(name === 'land' ? 'common' : 'rare', volume);
    if (name === 'engine') { return engineCmd === undefined && play('bail', { volume, rate: 0.6 }); }
    const def = SFX[name] || (VOICES[name] ? [name, 0.4, 0.1] : null); if (!def) return null;
    const now = ac.currentTime; if (now - (last[name] ?? -9) < (name === 'reel' ? 0.03 : 0.07)) return null; last[name] = now;
    const p = pos ? place3d(pos) : { pan, gain: 1, lp: 0 };
    return eng.voice(def[0], { at, gain: def[1] * volume * p.gain, rate: rate ?? 0.95 + Math.random() * 0.1, pan: p.pan, lp: p.lp, send: def[2] * (0.6 + 0.4 * volume), bus: UI.test(name) ? 'ui' : 'sfx' });
  }
  function fan(kind, gain = 1) { // the band steps back for a moment
    if (!eng) return; const now = ac.currentTime; if (now - (last.fan ?? -9) < 0.6) return; last.fan = now;
    const len = playFanfare(eng, kind, locationId(), now + 0.03, gain), hold = kind === 'legendary' ? 5 : kind === 'rare' ? 2 : 0.9, g = musicDuck.gain;
    if (gain < 0.8) return len; // somebody else's fish
    g.cancelScheduledValues(now); g.setTargetAtTime(0.25, now, 0.06); g.setTargetAtTime(1, now + hold, 0.6); return len;
  }
  let musicDuck;

  function unlock() {
    if (ac) { if (ac.state === 'suspended' && !document.hidden) ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC({ latencyHint: 'interactive' }); ac.resume?.();
    setTimeout(build, 80); // the context must be made in the gesture; the synth behind it must not hold up the button that was pressed
  }
  function build() {
    eng = createEngine(ac);
    // music -> duck -> master, so fanfares and menus can dip it without touching the player's setting
    musicDuck = eng.G(1, eng.master); eng.buses.music.disconnect(); eng.buses.music.connect(musicDuck);
    eng.master.gain.value = 0; eng.buses.music.gain.value = 0;
    setPlace(locationId()); eng.bank.warm(WARM); quietUntil = ac.currentTime + (ctx.mode === 'title' ? 0.3 : 3);
    for (const [n, f] of [['drag', d => { drag = d; }]]) eng.bank.ready(['loop', n]).then(b => { const l = eng.loop(b, { to: eng.buses.sfx }); f(l); });
    eng.bank.ready(['noise', 'pink']).then(b => { // the note a taut line makes in the wind
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 26; f.frequency.value = 900; const g = eng.G(0, eng.buses.sfx); f.connect(g); const l = eng.loop(b, { gain: 1, to: f }); sing = { f, g, src: l.src };
    });
  }
  function setPlace(id) {
    if (!eng || id === place) return; place = id;
    amb?.stop(); eng.setSpace(id); amb = createAmbience(eng, id); warmFanfares(eng, id);
    if (id === 'frostfang') eng.bank.warm(['step_snow']); if (id === 'mangrove') eng.bank.warm(['step_mud']); if (id === 'open') eng.bank.warm(['salvage', 'build', 'horn', 'canvas_flap', 'hull_slap']);
    if (current) { current.pause(2); if (current.id !== 'title' || ctx.mode !== 'title') quietUntil = ac.currentTime + 5; current = null; }
    for (const k of Object.keys(calm)) { calm[k].dispose(); delete calm[k]; }
  }
  function vessel() {
    if (vesselReq) return; vesselReq = true;
    eng.bank.ready(['loop', 'engine']).then(b => { const lp = ac.createBiquadFilter(); lp.frequency.value = 900; lp.connect(eng.buses.sfx); motor = eng.loop(b, { to: lp }); motor.lp = lp; });
    eng.bank.ready(['noise', 'pink']).then(b => { const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.4; f.connect(eng.buses.sfx); wash = eng.loop(b, { to: f }); wash.f = f; });
  }

  // ---- game events
  const ev = ctx.events, on = (n, f) => ev.on(n, d => { if (eng && ac.state === 'running') f(d || {}); });
  ev.on('location', ({ id }) => { if (eng) setPlace(id); });
  on('sfx', d => {
    let n = d.name;
    if (n === 'step_sand' || n === 'step_wood') { // the walker knows wood and not-wood; the ground here knows more
      const p = ctx.player?.pos, s = p && ctx.world?.surfaceAt?.(p.x, p.z), id = locationId();
      if (s === 'stone') n = 'step_stone'; else if (n === 'step_sand') n = p && p.y < 0.03 ? 'step_water' : id === 'frostfang' ? 'step_snow' : id === 'mangrove' ? 'step_mud' : id === 'lantern' ? 'step_stone' : 'step_sand';
      st.foot = !st.foot; return play(n, { volume: (d.volume ?? 0.5) * 1.7 * (0.85 + Math.random() * 0.3), pan: st.foot ? 0.09 : -0.09 });
    }
    if (n === 'reel' && st.reeling) return;
    play(n, { ...d, volume: d.volume ?? 1 });
  });
  on('fishing:cast', d => { play('cast', { volume: 0.55 + 0.45 * clamp(d.power ?? 0.6), rate: 1.1 - 0.18 * clamp(d.power ?? 0.6) }); });
  on('fishing:splash', d => { if (ctx.fishing?.hud?.state === 'fight') return play(d.big ? 'splash_big' : 'splash', { pos: d.pos }); play('plop', { pos: d.pos, volume: 1.3 }); play('bail', { at: ac.currentTime + 0.22, volume: 0.7 }); });
  on('fishing:nibble', () => play('nibble', { rate: 0.92 + Math.random() * 0.2 }));
  on('fishing:bite', () => { play('bite'); eng.voice('rod_bell', { at: ac.currentTime + 0.05, gain: 0.15, send: 0.15 }); prepareFight(); });
  on('fishing:hooked', d => {
    play('hook_set'); play('splash_small', { at: ac.currentTime + 0.18, volume: 0.8 }); const c = d.catch || {}; st.hooked = c; prepareFight();
    // little fish do not get the drums
    st.big = !!d.catch && c.kind !== 'junk' && ((c.fight?.power ?? 0.4) >= 0.3 || c.rarity === 'rare' || c.rarity === 'legendary'); st.fightAt = ac.currentTime + 0.5;
  });
  on('fishing:jump', () => { const h = st.hooked?.kg || 2; play(h > 8 ? 'splash_big' : 'splash', { volume: 0.75 }); last.splash = last.splash_big = -9; /* the game emits fishing:splash when it falls back */ });
  on('fishing:lost', d => { play(/snap|spool|line|break|broke/i.test(d.reason || '') ? 'snap' : 'slip'); st.hooked = null; });
  on('fishing:landed', d => {
    const c = d.catch || {}, now = ac.currentTime; st.hooked = null; play(c.kg > 12 ? 'splash_big' : 'splash', { volume: 0.7 });
    if (c.kind === 'fish') eng.voice('flop', { at: now + 0.5, gain: 0.3 });
    fan(c.kind === 'junk' && c.id !== 'chest' ? 'junk' : c.rarity === 'legendary' ? 'legendary' : c.rarity === 'rare' || d.record ? 'rare' : c.rarity === 'uncommon' || d.newSpecies ? 'uncommon' : 'common');
  });
  // tournaments: the band knows the score
  ev.on('tournament:start', d => { st.lead = null; st.lift = 0; st.last60 = false; st.final = !!d?.final; });
  ev.on('tournament:finalminute', () => { st.last60 = true; });
  on('tournament:lead', d => { if (st.lead !== null && st.lead !== !!d.you) eng.voice('rod_bell', { gain: d.you ? 0.13 : 0.07, rate: d.you ? 1.12 : 0.8, send: 0.2 }); st.lead = !!d.you; st.lift = 0.22; });
  on('tournament:catch', d => { if (d.you) st.lift = 0.15; });
  on('tournament:end', d => { if (d.place === 1) { last.fan = -9; fan('legendary'); } });
  ev.on('ending:start', () => { st.ending = true; quietUntil = 0; });
  ev.on('ending:done', () => { st.ending = false; });
  on('passage:bought', () => { play('horn', { volume: 0.8 }); });
  ev.on('mode', ({ mode }) => { if (mode === 'title' && ac) quietUntil = 0; });

  // ---- music
  function prepareFight() { if (reactive?.where === place && reactive.id === 'fight') return; if (reactive?.active) return; reactive?.dispose(); reactive = createPlayer(eng, 'fight', { where: place }); reactive.where = place; reactive.prefetch(0, 8); }
  function direct(now, hud) {
    const tour = ctx.tournament?.active, fighting = hud.state === 'fight' && st.big && now > (st.fightAt || 0), want = tour ? 'tournament' : fighting ? 'fight' : null;
    if (want) {
      if (reactive?.id !== want) { reactive?.dispose(); reactive = createPlayer(eng, want, { where: place }); reactive.where = place; }
      if (current?.active) current.pause(1.2);
      if (!reactive.active) reactive.start({ fadeIn: want === 'fight' ? 0.6 : 0.3 });
      const rare = { rare: 0.12, legendary: 0.25 }[st.hooked?.rarity] || 0, pull = hud.state === 'fight' ? 0.2 + 0.7 * clamp(hud.tension || 0) + (hud.jumping ? 0.15 : 0) : 0;
      st.lift = (st.lift || 0) * 0.9985;
      const x = tour ? Math.max((tour.timeLeft < 20 ? 0.95 : st.last60 || tour.timeLeft < 60 ? 0.7 : 0.25) + (st.final ? 0.12 : 0) + st.lift, hud.state === 'fight' ? 0.4 + pull * 0.6 : 0) : pull + rare;
      reactive.intensity += (clamp(x) - reactive.intensity) * (x > reactive.intensity ? 0.06 : 0.012); reactive.schedule(now + 0.35); st.idleAt = now; return;
    }
    if (reactive?.active) { reactive.pause(1.6); reactive.dispose(); reactive = null; quietUntil = now + (st.last === 'tournament' ? 12 : 6); }
    st.last = tour ? 'tournament' : 'fight';
    const id = ctx.mode === 'title' ? 'title' : st.ending || ctx.tournament?.ending === true ? 'sail' : ctx.mode === 'sail' ? 'sail' : place;
    if (current && current.id !== id && !((ctx.mode === 'menu' || ctx.mode === 'build') && !st.ending && ctx.tournament?.ending !== true)) { current.pause(2.2); current = null; quietUntil = Math.max(quietUntil, now + (id === 'sail' || id === 'title' ? 1 : 3)); }
    if (now < quietUntil) return;
    if (!current) { variation[id] ??= 0; current = calm[id] ||= createPlayer(eng, id, { variation: variation[id] }); }
    if (current.finished && !current.playing) { // let the place itself be heard before the next time round
      variation[current.id]++; delete calm[current.id]; const done = current; setTimeout(() => done.dispose(), 6000); current = null; quietUntil = now + (id === 'sail' || id === 'title' ? 8 : 26 + Math.random() * 24); return;
    }
    if (!current.active) current.start({ fadeIn: 2 });
    current.schedule(now + 0.4);
  }

  // ---- tackle: ratchet, drag, creak and the singing line, all read from the fishing HUD
  function tackle(now, dt, hud) {
    const s = hud.state, fight = s === 'fight', d = +hud.distance || 0, tens = clamp(+hud.tension || 0);
    const v = dt > 0 ? clamp((d - st.dist) / dt, -30, 30) : 0; st.dist = d; st.rate = lerp(st.rate, s === st.prev ? v : 0, 1 - Math.exp(-dt * 9)); st.prev = s;
    const known = typeof hud.runSpeed === 'number', out = !fight ? 0 : known ? hud.runSpeed : Math.max(0, st.rate - 0.25), winding = (known ? hud.reelSpeed > 0.15 : fight && ctx.input?.mouseDown?.(0) && out < 0.4) || ((fight || s === 'waiting' || s === 'nibble') && st.rate < -0.35);
    st.retrieve = lerp(st.retrieve, winding ? clamp(10 + (known ? Math.abs(hud.reelSpeed) : Math.abs(Math.min(0, st.rate))) * 4.5, 10, 24) * (1 - 0.35 * tens) : 0, 1 - Math.exp(-dt * (winding ? 9 : 16))); st.reeling = st.retrieve > 4;
    if (st.reeling) { // clicks come faster on the down-stroke of the handle
      if (st.nextTick < now) st.nextTick = now + 0.01;
      while (st.nextTick < now + 0.09) { st.tick++; const b = Math.sin(st.tick * Math.PI * 2 / 14); eng.voice('reel_tick', { at: st.nextTick, gain: 0.2 * (0.8 + 0.2 * b) * (st.tick % 7 === 0 ? 1.25 : 1), rate: 0.96 + 0.05 * b + 0.12 * tens, pan: 0.18 }); st.nextTick += 1 / (st.retrieve * (1 + 0.22 * b)); }
    }
    if (drag) { const spin = s === 'flying', on = spin ? 0.07 : out > 0.15 ? clamp(0.35 + out * 0.16) : 0; drag.gain.gain.setTargetAtTime(on * 0.34, now, on ? 0.02 : 0.05); drag.src.playbackRate.setTargetAtTime(spin ? 1.7 : clamp(0.55 + out * 0.14, 0.55, 1.5), now, 0.06); }
    if (sing) { const k = fight ? clamp((tens - 0.5) / 0.5) : 0; sing.g.gain.setTargetAtTime(k * k * 0.9, now, 0.12); sing.f.frequency.setTargetAtTime(520 + 900 * tens * tens, now, 0.1); }
    if (fight && tens > 0.45 && now > st.nextCreak) { eng.voice('rod_creak', { gain: lerp(0.06, 0.24, (tens - 0.45) / 0.55), rate: 0.85 + tens * 0.35, pan: (hud.fishDir || 0) * 0.15 }); st.nextCreak = now + lerp(1.5, 0.4, tens) * (0.7 + Math.random() * 0.6); }
    if (s === 'charging') { const p = +hud.power || 0; if (Math.floor(p * 5) > Math.floor(st.power * 5)) eng.voice('rod_creak', { gain: 0.05 + p * 0.06, rate: 1 + p * 0.3 }); st.power = p; } else st.power = 0;
  }
  function sail(now, dt) {
    const c = ctx.camera.position, ship = ctx.sea?.vessel, moving = ctx.mode === 'sail', v = typeof ship?.v === 'number' ? Math.abs(ship.v) : dt > 0 ? Math.hypot(c.x - st.camX, c.z - st.camZ) / dt : 0; st.camX = c.x; st.camZ = c.z;
    st.speed = lerp(st.speed, (moving || ship) && v < 60 ? v : 0, 1 - Math.exp(-dt * 1.2)); if (!moving && !motor && !wash) return; vessel();
    const has = engineCmd !== undefined ? engineCmd : moving ? { throttle: typeof ship?.throttle === 'number' ? Math.abs(ship.throttle) : ctx.input?.down?.('KeyW') ? 1 : clamp(st.speed / 12) * 0.6 } : null, owns = ctx.state?.data?.modules || [];
    const canvasOnly = engineCmd === undefined && ctx.state?.data?.phase === 2 && locationId() === 'open' && !owns.some(m => /^engine/.test(m));
    if (motor) { const on = has && !canvasOnly, th = clamp(has?.throttle ?? 0); motor.gain.gain.setTargetAtTime(on ? 0.2 + 0.2 * th : 0, now, 0.25); motor.src.playbackRate.setTargetAtTime(0.7 + 0.85 * th, now, 0.6); motor.lp.frequency.setTargetAtTime(480 + 900 * th, now, 0.4); }
    if (wash) { const k = clamp(st.speed / 13); wash.gain.gain.setTargetAtTime(k * 0.42, now, 0.4); wash.f.frequency.setTargetAtTime(420 + 700 * k, now, 0.5); }
    if (moving && owns.includes('sail') && now > (st.nextFlap || 0)) { eng.voice('canvas_flap', { gain: 0.1 + Math.random() * 0.12, pan: Math.random() * 0.6 - 0.3, rate: 0.8 + Math.random() * 0.3 }); st.nextFlap = now + 1.5 + Math.random() * 5; }
  }
  function sense() { // where am I standing: beach, inland, or out over the water?
    const p = ctx.player?.pos, w = ctx.world; if (!p || !w?.heightAt || ctx.mode === 'title') { st.shore = 0.7; st.pier = 0.2; } else {
      const h = w.heightAt(p.x, p.z), over = h < -0.1 ? clamp(-h / 2) : 0; st.pier = place === 'open' ? 1 : over; st.shore = over ? 1 - 0.35 * over : clamp(1.15 - h / 4.5);
    }
    amb?.listen(st.shore, st.pier);
  }
  const gesture = () => unlock();
  for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(e, gesture, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });

  const api = {
    play, unlock, setEngine(o) { engineCmd = o === undefined ? undefined : o; }, fanfare: fan,
    get context() { return ac; },
    get debug() { return { engine: eng, ambience: amb, music: reactive?.active ? reactive : current, st, stats: eng?.bank.stats, get duck() { return musicDuck; } }; },
    update(dt) {
      if (!eng || ac.state !== 'running') return;
      const now = ac.currentTime, s = settings(), hud = ctx.fishing?.hud || { state: 'idle' }, menu = ctx.mode === 'menu';
      eng.master.gain.setTargetAtTime(Math.pow(clamp(s.volume ?? 0.8), 1.5) * 1.4, now, 0.08);
      eng.buses.music.gain.setTargetAtTime(Math.pow(clamp(s.music ?? 0.6), 1.5) * 2 * (menu ? 0.7 : 1), now, 0.15);
      setPlace(locationId()); if ((st.senseT -= dt) < 0) { st.senseT = 0.4; sense(); }
      amb?.schedule(now + 0.6); tackle(now, dt, hud); sail(now, dt); direct(now, hud);
    },
  };
  return api;
}
