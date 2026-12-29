// Aisle of the Damned audio: the game's ear. It watches the game (G.fx fight events, the log, the mode and zone,
// the hero's feet, loot on the ground, the shop's till, the interface) and tells the engine what to play:
//   js/audio-engine.js    mixer, voices, 3D placement, sample store          js/audio-sfx.js   every cue's recipe
//   js/audio-music.js     the adaptive score                                 js/audio-dsp.js   the synthesizer
//   js/audio-ambience.js  beds and scattered one-shots per place             js/audio-worker.js renders off-thread
// main.js makes one of these and calls frame(dt) once per animation frame. Nothing in here may throw into the
// game: frame() catches everything and switches itself off after repeated failures. Automated browsers
// (navigator.webdriver) get a silent engine that only counts what it would have played (window.__aud.state()),
// unless the address has ?audio or a test calls __aud.start().
import { createEngine } from './audio-engine.js';
import { createMusic, REGION_THEME, THEMES } from './audio-music.js';
import { createAmbience, PROFILES } from './audio-ambience.js';
import { CUES, CUE_IDS } from './audio-sfx.js';
import * as VS from './vfx-styles.js';       // which effect an ability shows decides what it sounds like
import * as VA from './vfx-atlas.js';
import { waterSource, deckDistance } from './water.js';
import { MATERIALS } from './items.js';      // what was on the line
import { FELL } from './chop-time.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NONE = { k: 'none' }, SP = VA.SP || {};
// thrown and cast things: what leaving the hand sounds like, and what landing sounds like
const LAUNCH = { magic: 'cast_magic', fire: 'cast_fire', ice: 'cast_ice', mez: 'cast_magic', spark: 'cast_magic' };
const IMPACT = { wood: 'hit_wood', tin: 'hit_tin', goo: 'hit_goo', splash: 'hit_splash', magic: 'hit_magic', fire: 'hit_fire', ice: 'hit_ice', paper: 'hit_paper', spark: 'hit_spark', web: 'hit_web', mez: 'hit_magic' };
const BLOW = { slash: 'hit_slash', stab: 'hit_stab', blunt: 'hit_blunt', claw: 'hit_claw', spin: 'hit_slash', dash: 'hit_blunt', drop: 'hit_wood', laser: 'hit_spark', pull: 'hit_blunt', stomp: 'hit_blunt',
  implode: 'hit_magic', spikes: 'hit_magic', mark: 'hit_magic', tether: 'hit_blunt', aoeT: 'hit_magic', iceburst: 'hit_ice', spore: 'hit_goo', drain: 'hit_magic', vine: 'hit_blunt', stamp: 'hit_paper', mez: 'hit_magic' };
const CC = { stun: 'cc_stun', root: 'cc_root', snare: 'cc_snare', mez: 'cc_mez', silence: 'cc_silence', fear: 'cc_fear' };
// the ground's own events (js/hazards.js) -> their sound
const GROUND_CUE = { bump: 'frost_bump', creak: 'bridge_creak', crackle: 'ice_crackle', free: 'mud_free', swell: 'puff_swell', burst: 'puff_burst', alight: 'alight', douse: 'douse', static: 'static_tick', charged: 'static_full', zap: 'static_zap', stir: 'bones_stir', racket: 'bones_racket', shove: 'cart_shove', clang: 'cart_crash', crash: 'cart_crash', past: 'skate', dash: 'skate' };
const RARITY = { uncommon: 'loot_uncommon', rare: 'loot_rare', epic: 'loot_epic', legendary: 'loot_legendary', masterwork: 'loot_masterwork' }, RANK = { uncommon: 1, rare: 2, masterwork: 3, epic: 3, legendary: 4 };
// footsteps: what the ground is, by zone theme
const GROUND = { farm: 'grass', downs: 'grass', wood: 'grass', steppe: 'grass', barrows: 'grass', orchard: 'grass', grey: 'grass', tollroad: 'grass', glowwood: 'grass', thicket: 'grass',
  ridge: 'dirt', mesa: 'dirt', ruins: 'dirt', slag: 'dirt', mines: 'dirt', ash: 'dirt', crater: 'dirt', shadow: 'stone', terraces: 'stone', lots: 'stone', megastore: 'tile', understock: 'tile',
  bog: 'wet', mire: 'wet', isle: 'sand', moonisle: 'sand', reef: 'sand', salt: 'sand', frost: 'snow', icebox: 'snow', glacier: 'snow' };
const PAVED = { terraces: 'stone', lots: 'stone', megastore: 'tile', understock: 'tile', mines: 'wood' };
// the log is the game talking: these lines have a sound. [pattern, cue or function, duck the music?]
const CRAFT = { armorsmith: 'craft_hammer', weaponsmith: 'craft_hammer', tailor: 'craft_sew', leatherworker: 'craft_sew', alchemist: 'craft_bubble', jeweler: 'craft_gem', luthier: 'craft_luthier' };

export function createAudio({ G, camera, env, Prefs, shopToWorld } = {}) {
  let auto = false, forced = false;
  try { auto = !!navigator.webdriver; forced = new URLSearchParams(location.search).has('audio'); } catch { }
  const E = createEngine({ silent: auto && !forced }), M = createMusic(E), A = createAmbience(E);
  const S = {
    dead: false, fails: 0, seenT: -1, world: null, logRef: null, logT: -1, zoneKey: null, stepAcc: 0, hx: 0, hz: 0, ground: new Set(), aggro: new Set(), casts: new Map(), cust: new Map(), lastSale: null,
    want: null, wantT: 0, capIn: false, bossHold: 0, grubbIn: false, combatHold: 0, stateT: 0, beat: 0, songT: 0, chantT: 0, gx: 0, gz: 0, gAcc: 0, gState: '', chainT: 0, age: 0, lastLevel: 0, hover: null,
  };
  const play = (id, o) => E.play(id, o);
  const ent = id => (G.world && G.world.byId ? G.world.byId(id) : null);
  const at = (e, gain = 1) => ({ x: e.x, z: e.z, gain });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const famOf = e => { const f = e.def?.voice || e.def?.family || (e.isPet ? 'construct' : 'humanoid'); return CUES['voc_' + f] ? f : 'beast'; };
  const pitchOf = e => clamp(1.12 - 0.2 * ((e.scale || 1) - 1) - (e.boss ? 0.22 : e.champion ? 0.08 : 0), 0.6, 1.3);
  const findAb = (e, id) => e?.abilities?.find?.(a => a.id === id) || null;
  function basicStyle(e) {
    if (!e) return VS.MON_MELEE || NONE;
    if (e.isPet) return (/turret/i.test(e.name || '') ? VS.PET_TURRET : VS.PET_MELEE) || NONE;
    const cid = e.classId || e.cls;
    if (cid && VS.BASIC?.[cid]) return VS.BASIC[cid];
    return (e.ranged || (e.basic && e.basic.range > 6) ? VS.MON_RANGED : VS.MON_MELEE) || NONE;
  }
  const styleOf = (e, id) => (id == null || id === 'basic' ? basicStyle(e) : VS.ABILITY?.[id] || VS.derive?.(findAb(e, id))) || NONE;
  const songCue = e => { const b = e === G.hero ? String(G.char?.equip?.instrument?.base || '') : ''; return /horn/.test(b) ? 'song_horn' : /drum/.test(b) ? 'song_drum' : 'song_lute'; };
  const stopCast = id => { S.casts.delete(id); E.stopTag('cast' + id, 0.06); };
  // A charging spell is heard only while it is being cast. Moving, a blow, a stun, death, a door: whatever ended it,
  // the caster is no longer casting that spell, so its sound ends too (no list of reasons to keep up to date).
  const hushCasts = () => { for (const [id, ability] of S.casts) { const e = G.mode === 'title' ? null : ent(id); if (!e || !e.alive || e.casting?.ab?.id !== ability) stopCast(id); } };

  // ---------------------------------------------------------------- the fight (G.fx)
  function onUse(ev) {
    const e = ent(ev.id); if (!e) return;
    stopCast(ev.id);
    const st = styleOf(e, ev.look || ev.ability), o = at(e, e === G.hero ? 1 : 0.8);
    if (st.snd) { for (const [cue, gain, rate] of st.snd) play(cue, { ...o, gain: o.gain * gain, rate }); return; }
    switch (st.k) {
      case 'slash': play(st.big >= 1.3 ? 'swing_heavy' : 'swing_med', o); break;
      case 'stab': play('swing_light', o); break;
      case 'claw': play('swing_med', o); if (Math.random() < 0.25) play('voc_' + famOf(e), { ...o, rate: pitchOf(e), gain: 0.7 }); break;
      case 'blunt': play(st.big >= 1.25 ? 'swing_heavy' : 'swing_med', { ...o, rate: 0.86 }); break;
      case 'spin': play('swing_heavy', o); play('swing_heavy', { ...o, delay: 0.18, force: true, rate: 1.15 }); break;
      case 'dash': play('dash', o); break;
      case 'leap': play('leap', o); if (st.magic) play('cast_magic', { ...o, gain: 0.6 }); break;
      case 'pull': play('pull', o); break;
      case 'proj': play(ev.ability === 'hold_music' ? 'hold_music' : st.notes ? 'cast_magic' : LAUNCH[st.imp] || 'throw', o); break;
      case 'laser': play('laser', o); break;
      case 'tether': play('tether', o); break;
      case 'mark': case 'stamp': play('mark', o); break;
      case 'implode': play('implode', o); break;
      case 'spikes': play('spikes', o); break;
      case 'mez': play('cast_magic', o); break;
      case 'mat': play('mat', o); break;
      case 'aoeT': play('cast_shadow', o); break;
      case 'drop': play('swing_heavy', o); play('stomp', { ...o, delay: 0.3 }); break;
      case 'taunt': play('taunt', o); break;
      case 'guard': play('guard', o); break;
      case 'buff': play(st.rage ? 'buff_rage' : st.dome || (st.icon != null && st.icon === SP.shield) ? 'buff_shield' : st.icon != null && st.icon === SP.chevron ? 'buff_speed' : 'buff', o); break;
      case 'chant': play('chant', { ...o, v: /safety/.test(ev.ability || '') ? 1 : 0 }); S.chantT = 7; break;
      case 'song': play(songCue(e), { ...o, rate: /express/.test(ev.ability || '') ? 1.26 : 1 }); S.songT = 3.6; break;
      case 'healcast': play('heal', o); break;
      case 'healwave': play('heal_big', o); break;
      case 'cleanse': play('cleanse', o); break;
      case 'smoke': play('stealth', o); break;
      case 'petcmd': play('pet_cmd', o); break;
      case 'petbuff': play('buff_rage', { ...o, gain: 0.6 }); break;
      case 'vine': play('vine', o); break;
      case 'roar': if (!e.grubb) play('roar', { ...o, rate: pitchOf(e) }); break;
      case 'stomp': play('stomp', o); break;
      case 'iceburst': play('iceburst', o); break;
      case 'spore': play('spore', o); break;
      case 'drain': play('drain', o); break;
      default: break;                                  // summon and resurrect have events of their own
    }
  }
  function onDmg(ev) {
    const t = ent(ev.id), s = ev.src != null ? ent(ev.src) : null, h = G.hero; if (!t) return;
    if (ev.direct === false) { if (/burn|fire|breath/.test(ev.ability || '')) play('ember', { ...at(t, 0.8), bus: 'sfx' }); return; }   // a tick, not a blow
    const mine = t === h || s === h, st = styleOf(s, ev.ability), basic = ev.ability == null || ev.ability === 'basic';
    let cue = st.k === 'proj' ? IMPACT[st.imp] || 'hit_blunt' : BLOW[st.k] || 'hit_blunt', delay = 0;
    if (ev.ability === 'gnaw') cue = 'hit_bite';
    if (st.k === 'proj' && s) delay = Math.min(0.7, dist(s, t) / (st.speed || 26));     // the sound lands when the thing does
    if (basic && s) {                                  // a basic attack is one event: the swing or the throw is part of it
      const g = s === h ? 0.7 : 0.5;
      if (st.k === 'proj') play(LAUNCH[st.imp] || 'throw', at(s, g)); else if (st.k === 'laser') play('laser', at(s, g)); else play(st.k === 'stab' ? 'swing_light' : 'swing_med', at(s, g));
    }
    play(cue, { ...at(t), gain: (mine ? 1 : 0.7) * (0.8 + Math.min(0.4, 2 * ev.amount / (t.maxHp || 100))), delay, pri: mine ? 2 : 1 });
    if (ev.crit) play('crit', { ...at(t), gain: mine ? 1 : 0.6, delay });
    if (t === h && ev.amount > (h.maxHp || 100) * 0.05) play('hero_hurt', { delay });
  }
  function onText(ev) {
    const tx = String(ev.text || ''), e = ent(ev.id), o = { x: ev.x ?? e?.x, z: ev.z ?? e?.z };
    if (o.x == null) { delete o.x; delete o.z; }
    if (tx === 'DODGE') play('dodge', o);
    else if (tx === 'GUARDED') play('hit_shield', o);
    else if (tx.startsWith('IMMUNE')) play('immune', o);
    else if (tx === 'INTERRUPTED') { stopCast(ev.id); play('interrupt', o); }
    else if (tx === 'EVADE') play('evade', o);
    else if (tx === 'FLEES!' || tx === 'CALLS FOR HELP') { if (e) play('voc_' + famOf(e), { ...o, rate: pitchOf(e) * 1.25, force: true }); }
    else if (tx.startsWith('ENRAGE')) play('enrage', o);
    else if (tx === 'SWAT') play('grubb_swat', o);
    else if (tx === 'TAIL SWEEP') play('grubb_tail', o);
    else if (tx === 'FIRE BREATH') play('fire_breath', o);
    else if (tx.startsWith('ROAR')) { play('grubb_roar', o); E.duck(0.5, 1.2, 1.2); }
    else if (tx.startsWith('LAP ')) play('lap', o);
    else if (tx.startsWith('REPOSSESSORS')) { play('phase2', { gain: 1 }); E.duck(0.45, 1.6, 1.5); }
    else if (tx.startsWith('OTHER ROCK SLIDES')) play('rock_slide', o);
    else if (tx.startsWith('EXPIRED')) { play('hit_goo', { ...o, force: true }); play('stomp', { ...o, gain: 0.5 }); }
  }
  function onEvent(ev) {
    switch (ev.type) {
      case 'dmg': onDmg(ev); break;
      case 'use': onUse(ev); break;
      case 'text': onText(ev); break;
      case 'cast': { const e = ent(ev.id), ab = findAb(e, ev.ability); stopCast(ev.id); if (e) S.casts.set(ev.id, ev.ability); if (e) play(ab?.heal ? 'cast_heal_charge' : 'cast_charge', { ...at(e, e === G.hero ? 1 : 0.7), tag: 'cast' + ev.id, force: e === G.hero, rate: clamp(1.7 / (ab?.cast || 1.7), 0.7, 1.7) }); break; }
      case 'heal': { const t = ent(ev.id); if (t && ev.amount >= (t.maxHp || 100) * 0.03) play('heal', { ...at(t, 0.55) }); break; }
      case 'levelup': {      // somebody else's: softer than yours, and once when several go up together
        const e = ent(ev.id), n = performance.now(); if (!e || n - (S.dingT || -1e9) < 1500) break;
        S.dingT = n; play('level_up', at(e, 0.45)); break;
      }
      case 'cc': { const t = ent(ev.id); if (t && CC[ev.kind]) play(CC[ev.kind], { ...at(t, t === G.hero ? 1.15 : 0.9), pri: t === G.hero ? 3 : 2 }); break; }
      case 'chop': case 'fell': {      // the axe and the tree (js/wild.js; the clock of the fall is js/chop-time.js)
        const n = { x: ev.x ?? G.hero?.x ?? 0, z: ev.z ?? G.hero?.z ?? 0 }, tier = ev.tier || 1, rate = [1, 0.94, 1.22, 0.86, 1.1][tier - 1] || 1;
        if (ev.type === 'chop') { play('axe_bite', { ...at(n, 1), rate: rate * (1 + 0.03 * (ev.k || 0)) }); if (ev.k >= 2) play('tree_creak', { ...at(n, 0.45), rate: rate * 1.15, delay: 0.08 }); }
        else { play('tree_creak', { ...at(n, 1), rate, force: true }); play('swing_heavy', { ...at(n, 0.8), rate: 0.6, delay: FELL.secs * FELL.hit - 0.34 }); play('tree_crash', { ...at(n, 1.1), rate, delay: FELL.secs * FELL.hit }); }
        break;
      }
      case 'ccEnd': { const t = ent(ev.id); if (t && (t === G.hero || t === G.target)) play('cc_end', at(t)); break; }
      case 'death': {
        const e = ent(ev.id); stopCast(ev.id);
        if (!e || e === G.hero) break;                 // your own death is announced by the log (it knows who looted you)
        play('die_' + famOf(e), { ...at(e, e.boss || e.champion ? 1.3 : 1), rate: pitchOf(e), pri: e.boss ? 3 : 2 });
        if (e.boss || (e.scale || 1) > 1.6) play('stomp', { ...at(e, 0.8), delay: 0.35 });
        S.aggro.delete(e.id);
        break;
      }
      case 'stock': {      // cows and sheep (js/livestock.js)
        const o = ev.x != null ? at({ x: ev.x, z: ev.z }) : {}, cry = 'voc_' + ev.kind;
        if (ev.phase === 'milk') play('stock_milk', o); else if (ev.phase === 'shear') play('stock_shear', o); else if (ev.phase === 'feed') play('stock_munch', o);
        else if (ev.phase === 'lead') { play('stock_lead', o); play(cry, { ...o, delay: 0.45 }); } else if (ev.phase !== 'got') play(cry, o);
        break;
      }
      case 'fish': {
        const o = ev.x != null ? at({ x: ev.x, z: ev.z }) : {}, cls = MATERIALS[ev.item?.id || ev.item]?.fish;
        if (ev.phase === 'cast') play('fish_cast', o); else if (ev.phase === 'bite') play('fish_bite', o); else if (ev.phase === 'miss') play('fish_miss', o);
        else if (ev.phase === 'catch') { play('fish_reel', o); if (cls === 'trophy') { play('fish_trophy', { delay: 0.55 }); E.duck(0.35, 1.8, 1.4); } else play(cls === 'junk' ? 'fish_miss' : 'fish_catch', { delay: 0.55 }); }
        break;
      }
      case 'ground': { const c = GROUND_CUE[ev.what === 'bump' && ev.ground !== 'ice' ? '' : ev.what]; if (c) play(c, at(ev, ev.s ? 0.5 + 0.5 * ev.s : 1)); break; }      // js/hazards.js
      case 'summon': { const e = ent(ev.id); if (e) play('summon', at(e)); break; }
      case 'resurrect': { const e = ent(ev.id); if (e) play('resurrect', at(e)); E.duck(0.55, 1.2, 1.2); break; }
      default: break;
    }
  }
  function events() {
    const fx = G.fx; if (!fx || !fx.length) return;
    const lastT = fx[fx.length - 1].t;
    if (lastT < S.seenT - 0.5) S.seenT = -1;           // a new game: its clock started again
    let i = fx.length; while (i > 0 && fx[i - 1].t > S.seenT) i--;
    if (fx.length - i > 80) i = fx.length - 80;
    for (; i < fx.length; i++) onEvent(fx[i]);
    S.seenT = Math.max(S.seenT, lastT);
  }

  // ---------------------------------------------------------------- the log
  const LOG = [
    [/^Level \d+!/, () => { play('level_up'); E.duck(0.3, 2.2, 1.6); }],
    [/^Quest accepted|^Accepted: /, 'quest_accept'], [/^Quest complete|complete: \+/, () => { play('quest_complete'); E.duck(0.4, 1.5, 1.4); }],
    [/^New chapter/, () => { play('story_chapter'); E.duck(0.35, 2.4, 1.6); }], [/: done - /, 'quest_tick'],
    [/\(levels [\d-]+\)( - contested)?: /, 'discover'],
    [/is yours\. /, () => { play('loot_legendary'); E.duck(0.3, 2.4, 1.6); }], [/^Reward: /, 'loot_rare'],
    [/^Picked up /, 'loot_pickup'], [/treasure chest bursts/, 'chest_open'], [/crate splits/, 'crate_break'],
    [/pawnbroker paid|^Bought /, 'coin'], [/^Equipped /, 'ui_equip'], [/^Placed a /, 'place'], [/^Sold the .* back/, 'remove'],
    [/^Doors open/, 'shop_open'], [/^Doors closed/, 'shop_close'], [/^Hired /, 'hire'], [/joined your group|^You joined a group|^You are now in /, 'party_join'], [/ invites you to /, 'party_join'], [/^\[Whisper\] /, 'chat'],
    [/^You cast your line|^A bite!|^Caught an? |^It got away|^You reel in an empty/, () => {}],     // heard from G.fx, where the bobber is (onEvent, 'fish')
    [/^Cooked /, () => { play('cook_sizzle'); play('craft_done', { delay: 1.5, gain: 0.7 }); }], [/: eating\.\.\.$/, () => {}], [/^Well Fed/, 'buff'],
    [/^Crafted /, m => { play(CRAFT[G.char?.prof?.primary] || 'craft_hammer'); play(/MASTERWORK/.test(m) ? 'loot_masterwork' : 'craft_done', { delay: 1.1 }); }],
    [/works? the piece/, m => { play('craft_hammer'); play(/that will do/.test(m) ? 'craft_done' : 'ui_error', { delay: 1.1 }); }],
    [/^Salvaged |pick the grey lint/, 'salvage'], [/^(Picked|Dug up) /, 'gather_herb'], [/^Mined /, 'gather_ore'], [/^Skinned /, 'gather_skin'], [/^Found \d+ .*\(story\)/, 'gather_herb'],
    [/^You are now a |^Learned /, 'learn'], [/^Duel! /, 'duel_start'],
    [/^You beat /, () => { play('pvp_win'); E.duck(0.35, 1.6, 1.4); }],
    [/killed you and took/, () => { play('pvp_death'); E.duck(0.2, 2.6, 2); }], [/^You died to /, () => { play('hero_death'); E.duck(0.25, 2.2, 1.8); }],
    [/is cleared: /, () => { play('victory'); E.duck(0.25, 3, 2); }], [/ falls\.$| is down\. /, () => { play('victory'); E.duck(0.3, 2.6, 2); }],
    [/Other Rock slides back/, () => { play('victory', { delay: 1.2 }); E.duck(0.3, 3.4, 2); }], [/dragged out of the clearing/, 'ui_error'],
  ];
  function logLine(l) {
    if (l.pressed) return;                       // a skill that is not ready: heard as a press (refused), not as an error
    const m = String(l.msg || '');
    for (const [re, what] of LOG) if (re.test(m)) { if (typeof what === 'string') play(what); else what(m); return; }
    if (l.kind === 'quest' && /\d+\/\d+$/.test(m)) play('quest_tick');
    else if (l.kind === 'warn' && m.length < 60) play('ui_error');
    else if (l.kind === 'chat') play('chat');
  }
  // A press on something that is not ready sounds exactly like a press on something that is. The click on a button is
  // already heard (hooks), and a held key does not rattle.
  function refused() {
    const n = G.refusals || 0, now = performance.now();
    if (n === S.refusals) return;
    const first = S.refusals === undefined; S.refusals = n;
    if (first || now - (S.pressT || -1e9) < 200) return;
    S.pressT = now; play('ui_click');
  }
  function log() {
    const L = G.log; if (!L || !L.length) return;
    if (S.logRef === null) { S.logRef = L[L.length - 1]; return; }     // the lines already there when we arrive are history
    let i = L.length; while (i > 0 && L[i - 1] !== S.logRef) i--;
    for (i = Math.max(i, L.length - 6); i < L.length; i++) logLine(L[i]);
    S.logRef = L[L.length - 1];
  }

  // ---------------------------------------------------------------- feet
  function surface(h) {
    const m = G.mode;
    if (h.wet > 0.15) return 'wet';
    if (m === 'shop' || m === 'visit') return 'wood';
    if (m === 'yard') return Math.abs(h.x - (G.yard?.door[0] ?? 99)) < 0.9 ? 'dirt' : 'grass';
    if (G.haz?.under) return G.haz.under === 'bridge' ? 'ice' : G.haz.under;       // ice, mud, bones ... (js/hazards.js)
    if (m === 'dungeon' || m === 'duel') return G.inst?.id === 'dun_grand_closing' ? 'tile' : 'stone';
    if (m === 'town') return Math.abs(h.x) > 27 || Math.abs(h.z) > 23 ? 'grass' : 'stone';
    const Z = G.zone; if (!Z) return 'grass';
    for (const p of Z.ponds || []) if (Math.hypot(h.x - p.x, h.z - p.z) < p.r * 0.9) return 'wet';
    const br = Z.water?.bridges.find(b => deckDistance(b, h.x, h.z) < 0.1); if (br) return br.kind === 'road' ? 'stone' : 'wood';
    if (Math.hypot(h.x, h.z) < 11) return PAVED[Z.theme] || (Z.city ? 'stone' : 'dirt');
    for (const rd of Z.roads || []) { const w = (rd.w || 3) * 0.5, pts = rd.pts; for (let i = 1; i < pts.length; i++) { const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0] - ax, bz = pts[i][1] - az, l2 = bx * bx + bz * bz || 1, u = clamp(((h.x - ax) * bx + (h.z - az) * bz) / l2, 0, 1); if (Math.hypot(h.x - ax - bx * u, h.z - az - bz * u) < w) return PAVED[Z.theme] || 'dirt'; } }
    return GROUND[Z.theme] || 'grass';
  }
  function feet(dt) {
    const h = G.hero;
    const d = Math.hypot(h.x - S.hx, h.z - S.hz); S.hx = h.x; S.hz = h.z;
    // a jump: a light scuff off the ground, no steps in the air, both soles coming down (no louder than a step or two)
    const hop = G.hop, up = !!hop?.air, L = G.leap; if (up && L?.live && !L.down) S.fall = Math.max(0, -L.vy); if (up !== !!S.inAir) { const hard = up ? 1 : clamp((S.fall || 0) / 6.5, 1, 1.5); S.fall = 0;      // (off a cliff he comes down harder)
      S.inAir = up; if (h.alive && (up || hop.live)) { const soft = h.stealthed ? 0.35 : 1; play('step_' + surface(h), { gain: (up ? 0.3 : 0.62) * soft * hard, rate: up ? 1.12 : 0.86 - 0.16 * (hard - 1) }); S.stepAcc = 0; } }
    if (up) return;
    if (h.swimming) { S.stepAcc = 1.4; return; }                       // no floor under them: strokes and splashes come from js/swim-view.js
    if (d > 3 || !h.alive) { S.stepAcc = 0; return; }                  // a teleport is not a stride
    if (d < 1e-4) { S.stepAcc = Math.min(S.stepAcc, 1.2); return; }
    if (G.haz && h.skid > 0.3) {                                       // sliding: the feet do not step, they scrape
      if ((S.skateT = (S.skateT || 0) - dt) <= 0) { const ice = G.haz.kind === 'ice'; S.skateT = ice ? 0.24 : 0.5; play(ice ? 'skate' : 'squeak', { gain: clamp(h.skid * Math.min(1, d / Math.max(dt, 1e-3) / 5), 0.15, 1) }); }
      return;
    }
    S.stepAcc += d;
    if (S.stepAcc >= 2.05) { S.stepAcc = 0; play('step_' + surface(h), { gain: h.stealthed ? 0.18 : 0.5 }); }
  }

  // ---------------------------------------------------------------- the world: aggro, loot, Grubb, the till
  function world(dt) {
    const h = G.hero, w = G.world;
    if (G.eating) { if ((S.eatT = (S.eatT || 0) - dt) <= 0) { S.eatT = 2.3; play('eat'); } } else S.eatT = 0;
    for (const e of w.ents) {
      if (e.kind !== 'monster' || !e.alive) continue;
      const on = e.autoTarget != null && !e.grubb;
      if (on && !S.aggro.has(e.id)) { S.aggro.add(e.id); if (S.age > 0.5 && dist(e, h) < 40) play('voc_' + famOf(e), { ...at(e), rate: pitchOf(e) }); }
      else if (!on && S.aggro.has(e.id)) S.aggro.delete(e.id);
    }
    // loot hitting the ground: every drop thuds, the best of a pile gets the rarity sting
    let best = null, n = 0;
    for (const g of G.ground || []) {
      if (S.ground.has(g.id)) continue;
      S.ground.add(g.id);
      if (S.age < 0.3) continue;
      if (n++ < 3) play('loot_drop', { x: g.x, z: g.z, delay: n * 0.06, force: true });
      const r = g.item?.rarity; if (RANK[r] && (!best || RANK[r] > RANK[best.item.rarity])) best = g;
    }
    if (best) { const r = best.item.rarity; play(RARITY[r], { x: best.x, z: best.z, delay: 0.18, gain: 1.4 }); if (RANK[r] >= 3) E.duck(0.5, 1, 1.2); }
    if (S.ground.size > 600) S.ground.clear();
    // Grubb: his feet, his nose, the chains on Other Rock
    const enc = G.enc, g = enc && G.grubb ? G.grubb() : null;
    if (g && dist(g, h) < 55) {
      const d = Math.hypot(g.x - S.gx, g.z - S.gz); S.gx = g.x; S.gz = g.z;
      if (d < 2) { S.gAcc += d; if (S.gAcc > 2.7) { S.gAcc = 0; play('step_grubb', at(g)); } }
      if (g.state !== S.gState) { if (g.state === 'sniff') play('grubb_sniff', at(g)); S.gState = g.state; }
      S.chainT -= dt;
      if (S.chainT <= 0 && G.repossessors && G.repossessors().some(r => r.holding)) { S.chainT = 1.1 + Math.random() * 0.6; play('chain', { x: enc.other.x, z: enc.other.z }); }
    }
  }
  function till() {
    const own = G.shop, seen = G.mode === 'shop' ? own : G.mode === 'visit' ? G.visit?.shop : null;
    if (own) {
      const last = own.sales && own.sales.length ? own.sales[own.sales.length - 1] : null;
      if (last && last !== S.lastSale && S.lastSale !== undefined && S.age > 0.2) {
        if (G.mode === 'shop') { const f = own.fixtures.find(x => /checkout/.test(x.type)), p = f && shopToWorld ? shopToWorld(f.x + 1, f.z + 0.5) : null; play('sale', p ? { x: p[0], z: p[1] } : {}); }
        else play('sale_far');
      }
      S.lastSale = last;
    }
    if (!seen) { if (S.cust.size) S.cust.clear(); return; }
    const live = new Set();
    for (const c of seen.customers || []) {
      live.add(c.id);
      const p = shopToWorld ? shopToWorld(c.x, c.z) : [0, 0], o = { x: p[0], z: p[1] }, em = c.emote?.type || '';
      let rec = S.cust.get(c.id);
      if (!rec) { S.cust.set(c.id, rec = { state: c.state, emote: em }); if (S.age > 0.5) play('door_bell', o); continue; }
      if (c.state === 'pay' && rec.state !== 'pay') { play('beep', o); play('beep', { ...o, delay: 0.42, force: true }); }
      if (em && em !== rec.emote && CUES['emote_' + em]) play('emote_' + em, o);
      rec.state = c.state; rec.emote = em;
    }
    for (const id of S.cust.keys()) if (!live.has(id)) S.cust.delete(id);
  }
  function hero(dt) {
    const h = G.hero, w = G.world;
    if (h.alive && h.hp > 0 && h.hp < h.maxHp * 0.3) { S.beat -= dt; if (S.beat <= 0) { S.beat = 0.62 + 0.9 * (h.hp / (h.maxHp * 0.3)) * 0.45; play('heartbeat'); } } else S.beat = 0;
    // a song or chant goes on for as long as it is kept up
    let song = null, chant = null;
    for (const a of h.auras || []) { if (a.until != null && a.until < w.t) continue; if (/^song_/.test(a.key)) song = a; else if (/^chant_/.test(a.key)) chant = a; }
    if (song) { S.songT -= dt; if (S.songT <= 0) { S.songT = 3.4; const s = ent(song.src) || h; play(songCue(s), { ...at(s, 0.6), rate: /speed/.test(song.key) ? 1.26 : 1 }); } }
    if (chant) { S.chantT -= dt; if (S.chantT <= 0) { S.chantT = 6.5; const s = ent(chant.src) || h; play('chant', { ...at(s, 0.45), v: /safety/.test(chant.key) ? 1 : 0 }); } }
  }

  // ---------------------------------------------------------------- where we are: transitions, the score, the air
  function zoneChange() {
    const key = G.mode + ':' + (G.zoneId || '') + ':' + (G.inst?.id || '') + ':' + (G.visit?.ownerId ?? '');
    if (key === S.zoneKey) return;
    const was = S.zoneKey ? S.zoneKey.split(':')[0] : null; S.zoneKey = key;
    S.stepAcc = 0; if (G.hero) { S.hx = G.hero.x; S.hz = G.hero.z; }
    const m = G.mode;
    E.room(m === 'dungeon' || m === 'duel' ? 0.3 : m === 'shop' || m === 'visit' ? 0.14 : ['megastore', 'understock', 'mines'].includes(G.zone?.theme) ? 0.2 : 0.09);
    if (!was || was === 'title' || m === 'title') return;
    if (m === 'shop' || m === 'visit') { play('door'); play('door_bell', { delay: 0.45, force: true }); }
    else if (m === 'dungeon') play('portal');
    else if (was === 'shop' || was === 'visit' || m === 'yard' || was === 'yard') play('door');
    else if (m !== 'duel') play('travel');
  }
  const bossOf = () => { const h = G.hero; let b = null, bd = 30; for (const e of G.world.ents) if (e.alive && !e.grubb && e.team !== h.team && (e.boss || e.dungeonBoss || e.worldBoss)) { const d = dist(e, h); if (d < bd && (e.autoTarget != null || d < 16)) { bd = d; b = e; } } return b; };
  function score(dt) {
    const m = G.mode, h = G.hero, w = G.world;
    let want = 'title', combat = 0, p2 = 0, tension = 0, night = 0;
    if (m !== 'title' && h && w) {
      const fighting = h.alive && (w.t - (h.lastCombatAt ?? -999) < 5 || w.ents.some(e => e.alive && e.kind === 'monster' && e.team !== h.team && e.autoTarget != null && dist(e, h) < 28));
      S.combatHold = fighting ? 3.5 : Math.max(0, S.combatHold - dt);
      combat = S.combatHold > 0 ? 1 : 0;
      const boss = m === 'field' || m === 'dungeon' ? bossOf() : null;
      S.bossHold = boss ? 5 : Math.max(0, S.bossHold - dt);
      if (boss && boss.hp < boss.maxHp * 0.35) p2 = 1;
      if (m === 'shop' || m === 'visit') want = 'shop';
      else if (m === 'town') want = 'town';
      else if (m === 'duel') { want = 'boss'; combat = 1; p2 = G.duel?.bot && G.duel.bot.hp < G.duel.bot.maxHp * 0.35 ? 1 : 0; }
      else if (m === 'dungeon') want = S.bossHold > 0 ? 'boss' : 'dun:' + (G.inst?.id || '');
      else if (m === 'field') {
        const Z = G.zone, enc = G.enc, g = enc && G.grubb ? G.grubb() : null;
        if (g) { const c = Z?.twoRocks?.center, d = Math.min(dist(g, h), c ? Math.hypot(h.x - c[0], h.z - c[1]) : 1e9); S.grubbIn = S.grubbIn ? d < 48 : d < 34; } else S.grubbIn = false;
        if (S.grubbIn) { want = 'grubb'; p2 = enc.phase === 2 ? 1 : 0; combat = enc.phase === 2 || w.t - (enc.hitAt ?? -999) < 12 || enc.evading ? 1 : 0; }
        else if (S.bossHold > 0) want = 'boss';
        else if (Z?.theme === 'megastore' || Z?.theme === 'understock') want = 'megastore';
        else {
          const d = Math.hypot(h.x, h.z), cid = Z?.city?.id;
          S.capIn = !!cid && (S.capIn ? d < 32 : d < 24);
          want = S.capIn ? (cid === 'brindlemarket' ? 'town' : THEMES['cap:' + cid] ? 'cap:' + cid : null) : null;
          want = want || REGION_THEME[Z?.region] || 'wood';
        }
        tension = Z?.contested ? (G.char?.ruleset === 'pvp' ? 1 : 0.6) : 0;
      }
      else if (m === 'yard') want = REGION_THEME[G.yard?.region] || 'town';      // the tune of the country the house stands in
      if (m === 'field' || m === 'town' || m === 'yard') night = clamp(env?.state?.().night ?? 0, 0, 1);
    }
    // a theme has to be wanted for a moment before the band changes its tune (walking the edge of a plaza is not six key changes)
    if (want !== S.want) { S.want = want; S.wantT = M.want == null ? 1 : 0; }
    S.wantT += dt;
    if (S.wantT > 0.45 && M.want !== want) M.set(want, { fade: want === 'boss' || want === 'grubb' ? 1.4 : M.want === 'boss' ? 3.5 : 2.6 });
    M.setMix({ combat, p2, tension, night });
    // the air
    let key = 'none', water = null, crowd = 0;
    if (m === 'town') { key = 'town'; const d = 35.5 - (h?.x ?? 0); water = { g: 0.4 * clamp(1 - d / 18, 0, 1), pan: 0.5 }; }
    else if (m === 'shop' || m === 'visit') { key = 'shop'; const s = m === 'shop' ? G.shop : G.visit?.shop; crowd = Math.min(0.26, (s?.customers?.length || 0) * 0.045); }
    else if (m === 'yard') key = ['glowwood', 'steppe'].includes(G.yard?.theme) ? G.yard.theme : 'farm';      // birds by day, crickets by night
    else if (m === 'dungeon') key = 'dungeon';
    else if (m === 'duel') key = 'duel';
    else if (m === 'field' && G.zone && h) {
      const Z = G.zone; key = PROFILES[Z.theme] ? Z.theme : 'wood';
      let bd = 1e9, bp = null; for (const p of Z.ponds || []) { const d = Math.hypot(h.x - p.x, h.z - p.z) - p.r; if (d < bd) { bd = d; bp = p; } }
      if (Z.water) { const w = waterSource(Z.water, h.x, h.z); if (w && w.d < bd) { bd = w.d; bp = w; } }
      if (bp) water = { g: 0.42 * clamp(1 - bd / 16, 0, 1), pan: clamp(((bp.x - h.x) * E.listener.rx + (bp.z - h.z) * E.listener.rz) / 14, -1, 1) * 0.7 };
      if (Z.city || Z.hub) crowd = (Z.city ? 0.34 : 0.14) * clamp(1 - (Math.hypot(h.x, h.z) - 8) / 22, 0, 1) * (1 - 0.6 * night);
    }
    A.set(key);
    A.frame(dt, { night, water, crowd, still: m === 'title' });
  }

  // ---------------------------------------------------------------- volumes, the interface, unlocking
  const vol = (k, d) => { const v = Prefs?.get ? Prefs.get(k) : undefined; return typeof v === 'number' && isFinite(v) ? v : d; };
  const volumes = () => E.setVolumes({ master: vol('volume', 0.8), music: Prefs?.get?.('musicMute') === true ? 0 : vol('music', 0.6), sfx: vol('sfx', 0.8), amb: vol('ambience', 0.7), ui: vol('uiVol', 0.7) });
  try { Prefs?.onChange?.(k => { if (k === 'volume' || k === 'music' || k === 'musicMute' || k === 'sfx' || k === 'ambience' || k === 'uiVol') volumes(); }); } catch { }
  volumes();
  function hooks() {
    if (typeof document === 'undefined') return;
    const CLICK = 'button, .card-opt, .tabs b, label.ruleset, .recipe, .islot.has, .gs, .slot, .chan, .staff button, input[type=checkbox]';
    const safe = f => ev => { try { f(ev); } catch { } };
    const unlock = () => { if (E.unlock()) volumes(); };
    for (const t of ['pointerdown', 'keydown', 'touchstart']) addEventListener(t, unlock, { capture: true, passive: true });
    document.addEventListener('click', safe(ev => { const t = ev.target.closest?.(CLICK); if (!t || t.disabled || t.classList.contains('x')) return; S.pressT = performance.now(); play(t.id === 'join' ? 'ui_confirm' : 'ui_click'); }), true);
    document.addEventListener('mouseover', safe(ev => { const t = ev.target.closest?.('button, .card-opt, .slot, .recipe, .islot.has, .gs'); if (!t || t === S.hover || t.disabled) return; S.hover = t; play('ui_hover'); }), true);
    document.addEventListener('mouseout', safe(ev => { if (S.hover && !S.hover.contains(ev.relatedTarget)) S.hover = null; }), true);
    document.addEventListener('dragstart', safe(() => play('ui_pick')), true);
    document.addEventListener('drop', safe(() => play('ui_drop')), true);
    document.addEventListener('input', safe(ev => { if (ev.target.matches?.('input[type=range]')) play('ui_tick'); }), true);
    document.addEventListener('keydown', safe(ev => { if (ev.key === 'Enter' && ev.target.id === 'chatin' && ev.target.value.trim()) play('chat'); }), true);
    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(safe(list => { for (const m of list) { const was = (m.oldValue || '').split(/\s+/).includes('hidden'), is = m.target.classList.contains('hidden'); if (was && !is) play('ui_open'); else if (!was && is) play('ui_close'); } }));
      for (const el of document.querySelectorAll('.panel, .modal')) mo.observe(el, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }
  }
  try { hooks(); } catch { }
  // the sounds the game needs first, rendered in the background from the moment the page opens
  const warm = () => { E.prerender(CUE_IDS.filter(id => CUES[id].bus === 'ui')); return E.prerender(CUE_IDS.filter(id => CUES[id].bus === 'sfx')); };
  if (!E.silent) warm();
  M.set('title');

  function step(dt) {
    const h = G.hero, w = G.world;
    if (camera?.matrixWorld) { const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1; E.setListener(h ? h.x : 0, h ? h.z : 0, e[0] / l, e[2] / l); }
    zoneChange();
    if (G.mode !== 'title' && h && w && w.ents) {
      if (w !== S.world) { S.world = w; S.age = 0; S.aggro.clear(); S.ground.clear(); S.seenT = G.fx && G.fx.length ? G.fx[G.fx.length - 1].t : S.seenT; S.gAcc = 0; S.gx = S.gz = 1e9; }
      S.age += dt;
      events(); refused(); log(); feet(dt); world(dt); till(); hero(dt);
    }
    hushCasts();
    score(dt);
    M.tick();
  }
  const api = {
    E, M, A, cues: CUES,
    frame(dt) { if (S.dead) return; try { step(Math.min(0.25, Math.max(0, dt || 0))); S.fails = 0; } catch (e) { if (++S.fails >= 5) S.dead = true; console.warn('audio: ' + (e && e.message || e)); } },
    play, duck: E.duck,
    // tests and the preview page: make sound in an automated browser too
    start() { E.silent = false; const ok = E.unlock(); volumes(); api.warm = warm(); return ok; },
    state: () => ({ running: E.running(), silent: E.silent, dead: S.dead, context: E.ctx ? E.ctx.state : null, music: M.state(), ambience: A.state(), voices: E.voices(), samples: E.samples(), vols: { ...E.vols },
      asked: E.stats.asked, played: E.stats.played, dropped: E.stats.dropped, stolen: E.stats.stolen, missed: E.stats.missed, peakVoices: E.stats.peakVoices, ducks: E.stats.ducks || 0, cues: { ...E.stats.cues } }),
  };
  if (typeof window !== 'undefined') window.__aud = api;
  return api;
}
