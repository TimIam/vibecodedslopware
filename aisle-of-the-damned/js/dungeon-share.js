// Sharing a dungeon run: one group, one dungeon, the same monsters and bosses.
//
// Every player builds the dungeon from the same seed, so the walls, the packs and the chests are already the same. One of
// them hosts: their game runs the monsters. Everybody owns their own hero (and pet): it moves at once and nobody else can
// push it about. What you do not own is a puppet (ent.puppet): it stands where its owner last said, a tenth of a second
// ago, and combat.js hands whatever would change it to its owner (w.share.act: a blow, a stun, a heal, a taunt ...).
//
//   G.share = createShare(G, { say })          from game.js
//   door(mode, opts)      before a zone change: say goodbye to the run you are in; a dungeon your group has open is entered with its seed
//   entered(mode, opts)   after it: open a run, or take your place in the one you joined
//   before(dt) / after()  around the fight in G.step: what came in, the puppets; what to tell the others
//   pump()                sends when it is time (from the step and from a timer: a loading or hidden page still answers)
//   offers() / join(id)   the runs of your group you could walk into (the card: js/ui-social.js)
//
// The host sends what changed about 12 times a second and everything every second and a half, so a lost packet heals
// itself. Effects, which must happen exactly once, carry a number and are repeated until their owner's packet says it has
// them; that packet also holds what they did, so when the host goes, the next one (lowest place in the roster) starts from
// the last picture and knows which blows are already in it. Experience, loot and quests are each player's own: a death the
// host reports runs the normal path (game.js onMonsterDeath) once on every client that was near or had a hand in it.
import * as F from './fight.js';
import * as W from './world.js';
import { taunted } from './threat.js';
import * as Net from './online.js';
import { CLASSES, RAISES, CC_RULES, COMBAT } from './classes.js';
import { createLine, layoutSig, sameLayout, num, word, plain, list, entry, PROTO } from './dungeon-net.js';
import { createJobs } from './dungeon-share-jobs.js';

const C = F.C;
export const SHARE = {
  places: 6,              // social.js GROUP
  quiet: 1500,            // ms without a word from the host before the next one takes over
  still: 3000,            // ms without a word before a player's figure is taken off the floor
  gone: 9000,             // ms without a word before a player's place is given up
  lag: 110, lagSlow: 330, // ms the puppets run behind: on a direct line, over the channel
  near: 60,               // m from a dying monster that still counts as having been there
  hpTrash: 0.3, hpBoss: 0.4,   // more health per real player after the first. A person is worth more than the hired help
                          // the dungeons are sized for, so the help that a full group sends home is counted in this
  units: 16,              // figures one player may bring: themselves, hired help, pets, traps
  help: { cast: 4, hp: 0.35, range: 3 },
  wipe: 2.5, wipeHp: 0.6,
  offer: 9000,            // ms a run is offered after its last announcement
};
const MODELS = new Set(Object.values(W.MONSTER).map(m => m.model).filter(Boolean));
export const crowdHp = (n, boss) => 1 + (boss ? SHARE.hpBoss : SHARE.hpTrash) * (Math.max(1, Math.min(SHARE.places, n)) - 1);
const HELP = { id: 'help_up', name: 'Help up', unlock: 1, type: 'utility', target: 'deadAlly', range: SHARE.help.range, cast: SHARE.help.cast, cooldown: 0, cost: 0, spell: false, steady: true, resurrect: { hpPct: SHARE.help.hp } };
const KINDS = CC_RULES.kinds;
const FL = { alive: 1, evading: 2, fled: 4, enraged: 8, summoned: 16, hard: 32, stealth: 64, split: 128, add: 256, fight: 512 };
const MODS = { detect: [0.2, 1], damageDealt: [0.2, 6], damageTaken: [0, 3], speed: [0.2, 2], healTaken: [0, 2.5], attackSpeed: [0.3, 2.5], damageVsOthers: [0.2, 1.5], armorMult: [0.1, 2.5], dodge: [0, 1], guard: [0, 1], redirectToPet: [0, 0.9], hpRegen: [-50, 120], resRegen: [-50, 60] };
const cm = v => Math.round(v * 100), r1 = v => Math.round(v * 10) / 10;

export function createShare(G, { say = () => { }, now = () => (globalThis.performance?.now() ?? Date.now()), plug = null, direct = undefined, timers = typeof document !== 'undefined' } = {}) {
  let R = null;                       // the run we are in (see begin)
  let line = null, lineCh = null;     // the wire over the group's channel
  let solo = null;                    // a dungeon walked into without a group: what a group formed inside has to know of it
  let hidden = false, from = null, timer = 0, lastBg = 0, uids = 1, asked = -1e9;
  const heard = new Map();            // runs others have open: id -> { run, did, seed, ot, sig, host, name, n, at, ... }
  const hears = new Map();            // tell / hear
  const memory = new Map();           // run id -> { chests, kills }: leaving and coming back pays nothing twice
  // where the group is: js/social.js, or whatever a test plugs in
  let link = plug || { me: () => G.social?.me?.(), channel: () => G.social?.channel || null, inGroup: id => !!G.social?.inGroup(id), name: id => G.social?.members().find(m => m.id === id)?.name };
  const nameOf = id => plain(link.name?.(id) || heard.get([...heard.keys()].find(k => heard.get(k).host === id))?.name || 'Somebody', 16);
  const dname = did => W.DUNGEON[did]?.name || 'a dungeon';
  const live = () => !!R && G.mode === 'dungeon' && G.world === R.w;
  // the jobs of the dungeon (js/dungeon-quests.js): what one player does, the others' games do too
  const lastAt = e => ({ x: e.last?.[0] ?? e.x, z: e.last?.[1] ?? e.z });        // where its owner last said it is: the figure on our screen is a moment behind
  const heroAt = s => { const e = R.units.get(s + '.0') || R.players.get(s)?.ghost; return e ? { name: e.name, ...lastAt(e) } : null; };
  const J = createJobs(G, { run: () => R, now, post: (...a) => post(...a), nameAt: s => heroAt(s)?.name || nameOf(idOf(s)), heroAt });

  // ---------------------------------------------------------------- the wire
  function wire() {
    const ch = link.channel();
    if (ch === lineCh) return line;
    line?.close(); line = null; lineCh = ch; heard.clear();
    if (R) alone();                    // the group is gone (or another one): whoever was here goes on by themselves
    if (ch) {
      line = createLine({ ch, me: link.me(), ok: id => link.inGroup(id), now, ...(direct === undefined ? {} : { direct }), onPacket, onLobby: (id, m) => guard(id, () => onLobby(id, m)) });
      line.say('ask');
      if (R) { R.roster = [{ s: R.slot, id: link.me() }]; R.saidAt = -1e9; line.connect(R.id, []); }      // a new group can come in to us, and whoever was here before finds the same run again
    }
    return line;
  }
  // Whatever a page sends, ours goes on: a throw in here would stop the frame loop for good. One line a player in the log.
  const blamed = new Set();
  function guard(id, f) { try { return f(); } catch (e) { if (!blamed.has(id) && blamed.size < 50) { blamed.add(id); console.warn('[aotd] shared run:', e?.message || e); } } }
  function announce(to) {
    if (!live() || !R.hosting || !line) return;
    R.saidAt = now();
    line.say('run', { run: R.id, did: G.inst.id, seed: G.inst.seed, ot: G.inst.overtime ? 1 : 0, sig: R.sig, v: PROTO, n: R.roster.length, ep: R.epoch, name: G.char.name, age: Math.round(now() - R.at), fin: G.dungeonCleared ? 1 : 0 }, to);
  }
  function onLobby(id, m) {
    switch (m.k) {
      case 'ask': announce(id); break;
      case 'run': return hearRun(id, m);
      case 'join': return admit(id, m);
      case 'ok': if (R?.joining && m.run === R.id && R.asked === id) seat(id, m); break;
      case 'no': if (R?.joining && m.run === R.id) refuse(m.why); break;
      case 'gone': if (R && !R.joining && m.run === R.id && slotOf(id) === R.host && R.host !== R.slot) again(id); break;      // it had given us up for lost: take a seat again
      case 'bye': if (R && m.run === R.id) { const s = slotOf(id); if (s != null) { drop(s); if (s === R.host) succeed(); } } else if (heard.get(m.run)?.host === id) heard.delete(m.run); break;
    }
  }
  function hearRun(id, m) {
    const run = word(m.run), did = entry(W.DUNGEON, m.did) ? m.did : null, seed = num(m.seed, -2147483648, 4294967295);
    if (!run || !did || seed == null) return;
    const was = heard.get(run); if (!was && heard.size >= 12) return;
    const o = { run, did, seed: Math.round(seed), ot: !!m.ot, sig: plain(m.sig, 40), v: m.v, host: id, name: plain(link.name?.(id) || m.name, 16) || 'Somebody', n: num(m.n, 1, SHARE.places, 1), age: num(m.age, 0, 1e9, 0), fin: !!m.fin, at: now(), no: was?.no };
    heard.set(run, o);
    if (R && run === R.id) return rival(id, num(m.ep, 1, 1e9, 1), o.n);
    // two of us opened the same dungeon in the same breath: the older one stands, the younger one's player steps over
    if (live() && !R.joining && R.hosting && R.roster.length === 1 && G.inst.id === did && !!G.inst.overtime === o.ot && now() - R.at < 15000 && !o.fin && !G.inCombat()) {
      const mine = now() - R.at, diff = o.age - mine;
      if (diff > 60 || (diff > -60 && run < R.id)) { say(`${o.name} opened ${dname(did)} a moment before you: you are in it together.`, 'party'); return enterRun(o); }
      return;
    }
    if (!was && !live()) say(`${o.name} opened ${dname(did)}${o.ot ? ' (Overtime)' : ''}. Join from the card, or walk in at the door.`, 'party');
    else if (!was) say(G.inst?.id === did ? `${o.name} is in ${dname(did)} too, but not in yours. Leave this one to join them.` : `${o.name} opened ${dname(did)}. Leave this one to join them.`, 'party');
  }
  // Somebody else hosts the run we are in. Mostly we are about to hear it from them; if they still say so at their next
  // announcement, a bad line has split us in two: the half with the later host (then the bigger one) stays, the other steps over.
  function rival(id, ep, n) {
    if (R.joining) { R.asked = id; return; }
    const h = idOf(R.host);
    if (!live() || id === h || id === link.me() || ep > R.epoch + 40) return;
    if (!(ep !== R.epoch ? ep > R.epoch : n !== R.roster.length ? n > R.roster.length : id < h)) return;
    if (R.rival !== id) { R.rival = id; return; }
    again(id);
  }
  // Take a seat again, at whoever hosts now. Their picture counts; the places are dealt anew.
  function again(id) {
    guest();
    for (const [k, e] of R.units) forget(k, e);
    R.joining = true; R.asked = id; R.since = now(); R.knock = -1e9; R.rival = null; R.msgs = []; R.inbox = [];
    R.players.clear(); R.taken.clear(); R.hostAcks.clear();
  }
  // the runs we could go to
  function offers() {
    const t = now();
    for (const [k, o] of heard) if (t - o.at > SHARE.offer) heard.delete(k);
    return [...heard.values()].filter(o => o.run !== R?.id && o.n < SHARE.places && !o.no);
  }
  const canEnter = o => !o.ot || G.overtimeOpen?.();
  function join(run) {
    const o = heard.get(run), no = m => { say(m, 'warn'); return { ok: false, reason: m }; };
    if (!o) return no('That dungeon is closed.');
    if (!canEnter(o)) return no('That is an Overtime run, and Overtime is not open to you yet.');
    if (G.mode === 'dungeon') return no('Leave this dungeon first.');
    if (G.mode !== 'field' && G.mode !== 'town') return no('Step outside first.');
    if (Net.isOnline?.() && G.char.ruleset === 'pvp' && !atDoor(o)) return no(`On a PvP server you walk in at the door. The way to ${dname(o.did)}: ${doorOf(o.did)}.`);      // the server lets nobody through a door they are not at
    if (!G.hero?.alive || G.pvp?.active || G.inCombat()) return no('Not in the middle of a fight.');
    return enterRun(o);
  }
  const atDoor = o => G.interactables().some(i => (i.dungeon === o.did || (i.kind === 'cellar' && o.did === 'dun_root_cellar')) && Math.hypot(i.x - G.hero.x, i.z - G.hero.z) < 8);
  const doorOf = did => { const z = W.DUNGEON[did]?.entrances?.[0]; return did === 'dun_root_cellar' || !W.ZONE[z] ? 'Brindlemarket' : W.ZONE[z].name; };
  function enterRun(o) {
    if (o.v !== PROTO) { o.no = true; say(`${o.name} is playing another version of the game. Reload the page (both of you) to play together.`, 'warn'); return { ok: false, reason: 'version' }; }
    G.enter('dungeon', { dungeon: o.did, seed: o.seed, overtime: o.ot, run: o, card: true });
    return { ok: live(), run: o.run };
  }
  const where = o => `${dname(o.did)}${o.ot ? ' (Overtime)' : ''}`;
  const dismiss = run => { const o = heard.get(run); if (o) o.no = true; };

  // ---------------------------------------------------------------- doors
  function door(mode, opts) {
    const where = (G.mode === 'field' || G.mode === 'town') && G.hero ? { mode: G.mode, zone: G.zoneId, at: [G.hero.x, G.hero.z] } : null;
    if (R) bye();
    if (mode !== 'dungeon') { if (G.mode !== 'dungeon') from = null; return opts; }
    if (G.mode !== 'dungeon') from = opts.card ? where : null;
    if (opts.run || opts.seed != null) return opts;            // from the card, or a tool that names its own
    wire();
    const did = opts.dungeon || 'dun_root_cellar';
    const o = line && offers().filter(o => o.did === did && o.ot === !!opts.overtime && o.v === PROTO).sort((a, b) => b.age - a.age)[0];
    return o ? { ...opts, dungeon: did, seed: o.seed, run: o } : opts;
  }
  // back to where you stood when you came in by the card. False: the usual way out.
  function goBack(died = false) {
    const f = from; from = null;
    if (!f || died) return false;            // the dead wake at the dungeon's door, beside their body
    G.enter(f.mode, { zone: f.zone || undefined, at: f.at, from: 'dungeon' });
    return true;
  }
  function begin(id, o = {}) {
    const w = G.world;
    R = { id, w, at: now(), slot: 0, host: 0, epoch: 1, hosting: true, joining: false, roster: [{ s: 0, id: link.me() }], sig: layoutSig(G.inst), n: 0, players: new Map(),
      byNid: new Map(), dead: new Map(), goneAdds: new Map(), nextAdd: 1, units: new Map(), msgs: [], mid: 1, taken: new Map(), hostAcks: new Map(), sent: new Map(), events: [], ev: 1, inbox: [], deaths: [], told: [], knows: new Set(), saidAt: -1e9, extras: {}, ...o };
    if (!memory.has(id)) memory.set(id, { chests: new Set(), kills: new Set() });
    if (memory.size > 12) memory.delete(memory.keys().next().value);
    for (const e of w.ents) if (e.kind === 'monster' && e.nid != null) { R.byNid.set(e.nid, e); e.baseHp ??= e.maxHp; }
    for (const t of R.told) R.knows.add(t[0]);
    for (const c of G.chests) if (memory.get(id).chests.has(c.id)) c.opened = true;
    w.share = { act, get hosting() { return !R || R.hosting; } };
    return R;
  }
  function entered(mode, opts) {
    solo = null;
    if (mode !== 'dungeon') return;
    wire();
    if (opts.run && line) {
      const o = opts.run;
      begin(o.run, { joining: true, hosting: false, host: -1, slot: -1, roster: [], asked: o.host, since: now(), knock: -1e9 });
      for (const e of G.world.ents) if (e.kind === 'monster') e.puppet = true;       // nothing moves until we have heard how things stand
      if (!sameLayout(o.sig, R.sig)) return refuse('layout');
      say(`Joining ${o.name}...`, 'party');
      if (G.party.some(p => !p.me && !p.real)) say('Your hired help waits outside: this dungeon is somebody else\'s run.', 'sys');
      pump();
    } else if (line) open();
    else solo = { w: G.world, at: now(), dead: new Set(), told: [], extras: {}, resets: [] };
    startTimer();
  }
  // solo: the group came later than we did. It is offered the dungeon as it stands: what is dead stays dead, what is done is done.
  function open() {
    const late = solo?.w === G.world ? solo : null; solo = null;
    begin(`${String(link.me()).slice(0, 8)}-${Date.now().toString(36)}-${uids++}`, late ? { at: late.at, told: late.told, extras: late.extras, resets: late.resets } : {});
    if (late) {
      const mem = memory.get(R.id);
      for (const nid of late.dead) { R.dead.set(nid, { at: now(), by: null }); mem.kills.add(nid); }
      for (const c of G.chests) if (c.opened) mem.chests.add(c.id);
      say('Your group can join you in here: they get a card.', 'party');
    }
    line.connect(R.id, []);
    announce();
  }
  const mayHire = () => !R?.joining && !(R && !R.hosting);
  function refuse(why) {
    const o = heard.get(R?.id), n = o?.name || 'the host'; if (o && why !== 'full') o.no = true;
    say({ layout: `${n} is playing another version of the game: your dungeons do not match. Reload the page (both of you) to play together.`, version: `${n} is playing another version of the game. Reload the page (both of you) to play together.`, full: `${n}'s run is full: a group holds ${SHARE.places}.` }[why] || `${n}'s run is closed.`, 'warn');
    if (R?.down) return release();
    R = null;
    if (!goBack()) G.leaveDungeon();
  }
  // Out of the run: the others hear it at once, and a host hands the monsters over on the way.
  function bye() {
    if (!R) return;
    if (!R.joining && line && R.roster.length > 1) { if (R.hosting) handOver(); line.pump(packet, true); }
    line?.say('bye', { run: R.id });
    heard.delete(R.id);
    if (R.w) R.w.share = null;
    line?.connect(null, []);
    R = null;
  }
  // The others are gone for good (the group broke up): what is left of the dungeon is ours. It stays the same run, so a
  // group that forms again finds it (rival: the bigger half goes on, which is why the epoch stays), and whoever is down
  // here wakes outside at the next step (before).
  function alone() {
    if (!R) return;
    if (R.slot < 0) return refuse('closed');
    R.joining = false; R.rival = null;
    for (const p of others()) drop(p.s);
    if (!R.hosting) host(R.epoch);
  }

  // ---------------------------------------------------------------- who is in it
  const slotOf = id => R?.roster.find(p => p.id === id)?.s ?? null, idOf = s => R?.roster.find(p => p.s === s)?.id ?? null;
  const player = s => { let p = R.players.get(s); if (!p) R.players.set(s, p = { s, seen: now(), off: null, n: -1, ev: 0, acks: new Map(), budget: { t: now(), n: 150 } }); return p; };
  const others = () => R.roster.filter(p => p.s !== R.slot);
  const meet = () => line?.connect(R.id, R.roster.map(p => p.id));
  function admit(id, m) {
    if (!live() || !R.hosting || m.run !== R.id) return;
    const no = why => line.say('no', { run: R.id, why }, id);
    if (m.v !== PROTO) return no('version');
    if (!sameLayout(m.sig, R.sig)) return no('layout');
    let p = R.roster.find(p => p.id === id);
    if (!p) {
      if (R.roster.length >= SHARE.places) return no('full');
      let s = 0; while (R.roster.some(p => p.s === s) || (R.left?.get(s) ?? -1e9) > now() - 20000) s++;      // a place is not handed on while its last player's words may still be under way
      R.roster.push(p = { s, id });
      R.roster.sort((a, b) => a.s - b.s); R.rosterAt = now();
      say(`${nameOf(id)} joined the dungeon.`, 'party');
      makeRoom();
      // coming back after a break: their numbers start again
      R.players.delete(s); R.taken.delete(s);
    }
    player(p.s).seen = now();
    for (const [uid, name, d] of R.told) post('ev', p.s, name, d, uid);
    meet(); R.full = 0; R.profAt = 0; resize();
    line.say('ok', { run: R.id, s: p.s, ep: R.epoch, hs: R.host, ro: R.roster, p: packet(true, true) }, id);
  }
  // The help the host brought steps out when people need the places.
  function makeRoom() {
    const hired = R.w.ents.filter(e => e.kind === 'ally' && !e.puppet);
    while (R.roster.length + hired.length > SHARE.places) { const e = hired.pop(); G.party = G.party.filter(p => p.id !== e.partyId); F.prune(R.w, o => o !== e); say(`${e.name} made room for a real player.`, 'party'); }
  }
  function seat(id, m) {
    const s = num(m.s, 0, 63), ro = roster(m.ro);
    if (s == null || !ro.some(p => p.s === s && p.id === link.me())) return;
    const first = R.slot < 0;
    R.joining = false; R.slot = s; R.roster = ro; R.epoch = num(m.ep, 1, 1e9, 1); R.host = num(m.hs, 0, 63, 0); R.hosting = false; R.profAt = 0;
    R.players.delete(R.host); R.heardHost = now();
    meet();
    // back after a split: what we saw die and they did not is up again (it never pays twice: credit)
    const dead = new Set(list(m.p?.d, 400).map(d => d?.[0]));
    for (const nid of [...R.dead.keys()]) if (!dead.has(nid)) {
      R.dead.delete(nid); const e = R.byNid.get(nid);
      if (e && nid < 1000) rise(e);
    }
    if (!first) for (const e of R.w.ents.filter(e => e.nid >= 1000)) { R.byNid.delete(e.nid); if (G.target === e) G.target = null; F.prune(R.w, o => o !== e); }      // what was called up in our half: theirs comes with the picture
    if (!first) handIn();
    R.silent = first; guard(id, () => read(id, m.p)); R.silent = false;      // what was already dead, or done, when we came pays nothing
    if (first) say(`You are in ${dname(G.inst.id)} with ${others().map(p => nameOf(p.id)).join(', ')}. The monsters are the same for all of you.`, 'party');
    pump();
  }
  const roster = l => list(l, SHARE.places).map(p => ({ s: num(p?.s, 0, 63), id: typeof p?.id === 'string' ? p.id.slice(0, 64) : null })).filter(p => p.s != null && p.id);
  function drop(s) {
    if (s === R.slot) return;
    const hero = heroAt(s), p = R.roster.find(p => p.s === s);
    J.left(s);                 // what they carried for a dungeon job stays where they were
    R.roster = R.roster.filter(p => p.s !== s); R.rosterAt = now(); (R.left ||= new Map()).set(s, now());
    R.players.delete(s); R.taken.delete(s); R.hostAcks.delete(s);
    for (const [k, e] of R.units) if (k.startsWith(s + '.')) forget(k, e);
    R.msgs = R.msgs.filter(m => m[1] !== s);
    if (p) say(`${hero?.name || nameOf(p.id)} left the dungeon.`, 'party');
    meet(); if (R.hosting) resize();
  }
  function forget(k, e) { R.units.delete(k); if (G.target === e) G.target = null; F.prune(R.w, o => o !== e); }

  // ---------------------------------------------------------------- the host
  function host(epoch) {
    R.epoch = epoch; R.host = R.slot; R.hosting = true; R.hostAt = now(); R.full = 0; R.saidAt = -1e9; R.nextAdd = 1;
    // what the last host's packets already contained must not be done again when it is repeated to us
    for (const [s, ids] of R.hostAcks) { const t = takenBy(s); for (const id of ids) t.set(id, now()); }
    for (const e of R.w.ents) if (e.kind === 'monster') mine(e);
    for (const h of R.w.hazards) h.puppet = false;
    // and what we had sent to the last one and it never got is ours to do now
    const mineLeft = R.msgs.filter(m => m[1] === -1); R.msgs = R.msgs.filter(m => m[1] !== -1);
    for (const m of mineLeft) apply(R.slot, m[2], m[3]);
  }
  function mine(e) {
    if (!e.puppet) return;
    e.puppet = false; e.casting = null; e.path = null; e.trail = null; e.nav = null; e.thinkT = 0;
    if (e.last) { const [x, z] = e.last; if (Math.hypot(x - e.x, z - e.z) < 6 && G.world.canStand?.(x, z) !== false) { e.x = x; e.z = z; } }
    if (e.evading && !e.auras.some(a => a.key === 'evade')) e.evading = false;
    if (!e.alive) e.diedAt ??= R.w.t;
  }
  const guest = () => { R.hosting = false; for (const e of R.w.ents) if (e.kind === 'monster') { e.puppet = true; e.casting = null; } for (const h of R.w.hazards) h.puppet = true; };
  // Adopt (host, epoch) from a packet: the higher epoch wins, of two equal ones the lower place. (A leap of many is no host change of ours.)
  function follow(ep, hs) {
    if (ep > R.epoch + 40 || ep < R.epoch || (ep === R.epoch && hs >= R.host)) return;
    if (!R.roster.some(p => p.s === hs)) return;
    const was = R.hosting;
    if (hs === R.slot) { host(ep); say('You are hosting the dungeon now.', 'sys'); return; }
    R.epoch = ep; R.host = hs; R.heardHost = now();
    if (was) guest();
    tellDead(); handIn();
  }
  // Tell a new host which monsters we saw die: its last picture may be older than ours.
  function tellDead() { if (R.dead.size) post('dead', R.host, [...R.dead.keys()].slice(-240)); }
  // What we know of the jobs and have heard told, for a host who may have been away: they pick out what is new to them.
  function handIn() { J.upload(); for (const [uid, name, d] of R.told) post('ev', -1, name, d, uid, 1); }
  // The host has gone quiet: the first of us who can still be heard goes on.
  function succeed() {
    if (!R || R.joining || R.hosting) return;
    const t = now(), up = others().filter(p => p.s !== R.host && t - (R.players.get(p.s)?.seen ?? -1e9) < 1300);
    const seen = up.filter(p => !R.players.get(p.s).hidden), row = (hidden && seen.length ? seen : [...seen, { s: R.slot }]).map(p => p.s).sort((a, b) => a - b);
    const rank = row.indexOf(R.slot);
    if (rank < 0) return;
    if (rank > 0 && t - R.heardHost < SHARE.quiet + rank * 450) return;
    host(R.epoch + 1);
    pump(true);
  }
  // Give the monsters to somebody who can see them (this page is being hidden or left).
  function handOver() {
    const t = now(), to = others().find(p => t - (R.players.get(p.s)?.seen ?? -1e9) < 1500 && !R.players.get(p.s).hidden);
    if (!R.hosting || !to) return false;
    R.full = 0;
    for (const e of R.w.ents) if (e.kind === 'monster' && e.nid != null && !e.alive && !R.dead.has(e.nid)) R.dead.set(e.nid, { at: t, by: null });      // fallen this very moment, before after() could note it
    R.epoch++; R.host = to.s; R.giving = 3;          // this and the next packets carry the whole picture with the new host's name on it
    R.heardHost = t;
    if (line) line.pump(packet, true);
    guest();
    return true;
  }
  // More people, more health; never in the middle of that monster's fight, and what it has lost stays lost.
  function resize() {
    if (!R?.hosting) return;
    const n = R.roster.length;
    for (const e of R.w.ents) if (e.kind === 'monster' && e.alive && !e.puppet && e.nid != null && (e.crowd ?? 1) !== n && e.autoTarget == null) {
      const k = e.hp / e.maxHp, k0 = crowdHp(e.crowd ?? 1, e.boss), full = e.hp >= e.maxHp;
      e.baseHp ??= Math.round(e.maxHp / k0); e.crowd = n;
      e.maxHp = Math.round(e.baseHp * crowdHp(n, e.boss)); e.hp = full ? e.maxHp : Math.max(1, e.maxHp * k);
    }
  }
  // Everybody is down: the living monsters go home whole, what they called up is gone, and the players wake at the door.
  function wipe() {
    const w = R.w;
    for (const e of w.ents) if (e.kind === 'monster' && e.alive) {
      if (e.nid >= 1000) { e.alive = false; e.despawn = true; R.goneAdds.set(e.nid, now()); R.byNid.delete(e.nid); continue; }
      [e.x, e.z] = e.home; e.hp = e.maxHp; e.auras = []; e.cc = {}; e.dr = {}; e.casting = null; e.autoTarget = e.provokedBy = null; e.lastCombatAt = -999;
      e.fled = e.enraged = e.summoned = e.hardEnraged = e.evading = false; e.fleeT = 0; e.enrageAt = 0; e.cdx = {}; e.cooldowns = {}; e.tauntedUntil = 0; e.threat = e.dmgBy = null; e.nav = null;
    }
    F.prune(w, e => !e.despawn); w.hazards.length = 0; w.timers.length = 0;
    for (const f of R.resets || []) f();
    for (const p of others()) post('wipe', p.s);
    wake();
  }
  function wake() {
    const h = G.hero, [x, z] = G.floor.start, a = R.slot * 1.05;
    if (h.alive) return;
    F.revive(h, SHARE.wipeHp); R.down = null; G.risen?.();
    const at = [x + Math.cos(a) * 1.1, z + Math.sin(a) * 1.1]; [h.x, h.z] = G.world.canStand?.(...at) === false ? [x, z] : at;
    G.target = null; G.moveTo = null; G.pending = null;
    R.w.fx.push({ type: 'resurrect', id: h.id, src: h.id, x: h.x, z: h.z });
    for (const p of G.world.ents) if (!p.puppet && p.kind === 'ally' && !p.alive) { F.revive(p, SHARE.wipeHp); p.x = x; p.z = z; }
    say('Everybody fell. You come to at the entrance; what still lives down there has patched itself up.', 'warn');
  }

  // ---------------------------------------------------------------- names for things: a monster by its nid, a hero or pet by "place.n"
  const own = e => (e === G.hero ? 0 : (e.uix ??= R.nextUnit = (R.nextUnit || 0) + 1));
  function refOf(e) {
    if (!e || !R) return null;
    if (e.nid != null) return e.nid;
    if (e.uref) return e.uref;
    return !e.puppet && (e === G.hero || e.kind === 'ally' || e.kind === 'pet' || e.isPet) ? `${R.slot}.${own(e)}` : null;
  }
  function entOf(ref) {
    if (typeof ref === 'number') return R.byNid.get(ref) || null;
    if (typeof ref !== 'string' || ref.length > 12) return null;
    const [s, i] = ref.split('.').map(Number);
    if (s !== R.slot) return R.units.get(ref) || null;
    return i === 0 ? G.hero : R.w.ents.find(e => e.uix === i && !e.puppet) || null;
  }
  const local = ref => entOf(ref)?.id ?? null;
  const slotOfRef = ref => (typeof ref === 'string' ? parseInt(ref, 10) : -1);        // -1: the host's

  // ---------------------------------------------------------------- effects: to their owner, once
  function post(kind, to, ...args) { if (!R || (R.roster.length < 2 && !R.joining)) return; R.msgs.push([R.mid++, to, kind, args, now(), -1e9]); if (R.msgs.length > 400) R.msgs.splice(0, R.msgs.length - 400); }
  // combat.js: this would have changed somebody we do not own
  function act(kind, src, tgt, d = {}) {
    if (!R) return;
    if (tgt.isMonster && (src === G.hero || src.ownerId === G.hero.id)) tgt.hitByMe = true;
    const t = refOf(tgt), s = refOf(src);
    if (t == null && kind !== 'vanish') return;
    const to = kind === 'vanish' ? -1 : slotOfRef(t);
    switch (kind) {
      case 'hurt': post('dm', to, t, s, Math.round(d.v * 10) / 10, d.school === 'magic' ? 1 : 0, (d.direct ? 1 : 0) | (d.crit ? 2 : 0) | (d.fixed ? 4 : 0), d.ability || null); break;
      case 'heal': post('hl', to, t, s, Math.round(d.v * 10) / 10, d.ability || null); break;
      case 'cc': post('cc', to, t, s, d.kind, r1(d.duration), d.slow || 0); break;
      case 'aura': post('au', to, t, s, auraOut(d.aura)); break;
      case 'cleanse': post('dc', to, t, s, d.kinds, d.dots ? 1 : 0); break;
      case 'taunt': post('tn', to, t, s, d.secs || 0); break;
      case 'pull': post('pl', to, t, s); break;
      case 'interrupt': post('in', to, t, s, r1(d.lock)); break;
      case 'resurrect': post('rz', to, t, s, d.hpPct); break;
      case 'cooldown': post('cd', to, t, s); break;
      case 'lift': post('lf', to, t, s, d.key); break;
      case 'avoid': post('av', to, t, s, d.what); break;
      case 'chime': post('wb', to, t); break;
      case 'vanish': post('vn', -1, s); break;
      case 'wake': post('wk', to, t, s); break;
    }
  }
  // Small plain news for everybody in the run, and for whoever comes later: tell(name, data) here, hear(name, fn) there.
  function tell(name, data) {
    const uid = `${String(link.me() ?? 'me').replace(/[^a-z0-9]/gi, '').slice(0, 12)}-${Date.now().toString(36)}-${uids++}`, to = live() ? R : solo?.w === G.world ? solo : null; if (!to) return;
    to.told.push([uid, name, data]); if (to.told.length > 300) to.told.shift();
    if (to === R) { R.knows.add(uid); for (const p of others()) post('ev', p.s, name, data, uid); }
  }
  function jobs() { if (G.dq && G.dq.onEvent !== jobOut) G.dq.onEvent = jobOut; }
  const jobOut = ev => { if (!live()) return; J.did(ev); if (ev.t !== 'dead') for (const p of others()) post('jb', p.s, ev); };      // a death everybody sees for themselves
  const takenBy = s => { let m = R.taken.get(s); if (!m) R.taken.set(s, m = new Map()); return m; };
  function cap(from) {           // the biggest blow a fighter of this level can honestly land
    const lv = Math.max(1, Math.min(W.MAX_LEVEL, from?.level || 1));
    return 90 + 900 * F.levelScale(lv) * Math.min(6, from?.power || 1) * 2;
  }
  // One effect from the player in place s. Everything is checked here: who may do what to whom, how much, how far.
  function apply(s, kind, a) {
    const w = R.w, t = entOf(a[0]);
    // only just after the monsters changed hands: at any other time the host knows best who is dead
    if (kind === 'dead') { if (R.hosting && now() - (R.hostAt ?? -1e9) < 5000) for (const n of list(a[0], 240)) { const e = R.byNid.get(n); if (e?.alive && !e.puppet && (!e.boss || e.hp < e.maxHp * 0.25)) { e.hp = 0; C.slay(w, e, null); } } return; }
    if (kind === 'ev') {
      const name = word(a[0]), d = a[1], uid = word(a[2], 60); if (!name || !uid || R.knows.has(uid) || !hears.has(name) || JSON.stringify(d ?? null).length > 600) return;
      R.knows.add(uid); R.told.push([uid, name, d]); if (R.told.length > 300) R.told.shift(); if (R.knows.size > 1200) R.knows = new Set([...R.knows].slice(-600));
      if (a[3] && R.hosting) for (const p of others()) if (p.s !== s) post('ev', p.s, name, d, uid);      // handed in after a split: the rest of us may not know either
      return hears.get(name)(d, idOf(s));
    }
    if (kind === 'jb') { if (a[0] && typeof a[0] === 'object') J.hear(a[0], s); return; }
    if (kind === 'js') { if (R.hosting && s !== R.slot) J.merge(s, a[0]); return; }
    if (kind === 'wipe') { if (s === R.host) wake(); return; }
    if (kind === 'wb') { if (t === G.hero && t.ps) { t.ps.wbUntil = 0; t.ps.wbReadyAt = w.t + 600; } return; }
    if (kind === 'vn') { const v = entOf(a[0]); if (R.hosting && v && slotOfRef(a[0]) === s) C.lose(w, v); return; }
    if (!t || t.puppet) return;
    const src = entOf(a[1]), srcMon = !!src?.isMonster, tgtMon = !!t.isMonster;
    if (a[1] != null && (!src || (srcMon ? s !== R.host : slotOfRef(a[1]) !== s))) return;        // you act for your own, the host for the monsters
    if (!src) return;
    if (src && src.team === t.team ? srcMon : false) return;
    { const p = src.puppet ? lastAt(src) : src; if (Math.hypot(p.x - t.x, p.z - t.z) > 70) return; }
    const foe = src && src.team !== t.team, friend = !foe;
    switch (kind) {
      case 'dm': {
        const v = num(a[2], 0, cap(src)); if (!foe || !(v > 0)) return;
        const fl = a[4] | 0;
        C.dealDamage(w, src, t, v, { school: a[3] ? 'magic' : 'physical', direct: !!(fl & 1), crit: !!(fl & 2), fixed: !!(fl & 4), ability: word(a[5]), pre: true });
        if (tgtMon && !srcMon) (t.touched ||= new Set()).add(s);
        break;
      }
      case 'hl': { const v = num(a[2], 0, cap(src)); if (friend && v > 0) C.heal(w, src, t, v, { ability: word(a[3]), pre: true }); break; }
      case 'cc': { const d = num(a[3], 0, 12); if (foe && KINDS.includes(a[2]) && d > 0) C.applyCC(w, src, t, { kind: a[2], duration: d, slow: num(a[4], 0, 0.8, 0) }); break; }
      case 'au': {
        const au = auraIn(a[2], t); if (!au || (foe ? false : au.harmful || au.dot)) return;
        if (foe) { au.harmful = true; if (au.radius) return; } else { if (au.mods.damageDealt > 1.6) au.mods.damageDealt = 1.6; if (au.mods.damageTaken < 0.2) au.mods.damageTaken = 0.2; }      // no class can do more for a friend
        au.src = src.id;
        if (au.group) t.auras = t.auras.filter(x => x.group !== au.group);
        t.auras = t.auras.filter(x => !(x.key === au.key && x.src === au.src)); if (t.auras.length < 40) t.auras.push(au);
        break;
      }
      case 'dc': { if (tgtMon || !friend) return; for (const k of list(a[2], 8)) if (KINDS.includes(k)) delete t.cc[k]; if (a[3]) t.auras = t.auras.filter(x => !(x.dot || x.harmful)); break; }
      case 'tn': { if (!foe || !tgtMon) return; taunted(w, t, src, num(a[2], 0, 6, 0) || undefined); break; }
      case 'wk': { if (foe && tgtMon && t.autoTarget == null) t.provokedBy ??= src.id; break; }
      case 'pl': { if (!foe || C.hasCC(w, t, 'root') || C.modsOf(w, t).ccImmune) return; const d = C.dist(src, t); if (d > 2) C.dragTo(w, t, src, (d - 2) / d); break; }
      case 'in': { if (!foe) return; if (t.casting) C.cancelCast(w, t, 'interrupt'); t.lockoutUntil = Math.max(t.lockoutUntil, w.t + num(a[2], 0, 6, 0)); break; }
      case 'rz': { if (!friend || t.alive) return; F.revive(t, num(a[2], 0.05, 1, 0.3)); if (t === G.hero) { R.down = null; G.risen?.(); say(`${src.name} got you back on your feet.`, 'party'); } R.w.fx.push({ type: 'resurrect', id: t.id, src: src.id, x: t.x, z: t.z }); break; }
      case 'cd': { if (friend && !tgtMon && now() - (R.keyAt || -1e9) > 5000) { R.keyAt = now(); C.overrideCooldown(w, src, t); } break; }
      case 'lf': { const k = word(a[2]); if (foe && k) t.auras = t.auras.filter(x => x.key !== k || x.harmful); break; }
      case 'av': { if (foe && a[2] !== undefined) { t.lastCombatAt = w.t; w.fx.push({ type: 'text', id: t.id, text: a[2] === 'guard' ? 'GUARDED' : 'DODGE', x: t.x, z: t.z, away: true }); } break; }
    }
  }

  // ---- auras on the wire: [key, ms left (-1: until it is taken off), source, mods, radius, dot, harmful, name, text, group]
  function auraOut(a) {
    const mods = a.mods && Object.keys(a.mods).length ? a.mods : 0, w = R.w;
    return [a.key, isFinite(a.until) ? Math.max(0, Math.round((a.until - w.t) * 1000)) : -1, refOf(C.byId(w, a.src)), mods, a.radius || 0,
      a.dot ? [r1(a.dot.damage), a.dot.interval, Math.max(0, Math.round(((a.nextTick ?? w.t) - w.t) * 1000)), a.dot.school === 'magic' ? 1 : 0, a.dot.fixed ? 1 : 0] : 0, a.harmful ? 1 : 0, a.name || 0, a.text || 0, a.group || 0, a.stacks || 0];
  }
  function auraIn(v, on) {
    if (!Array.isArray(v)) return null;
    const key = word(v[0]), ms = num(v[1], -1, 7.2e6), w = R.w; if (!key || ms == null) return null;
    const mods = {};
    if (v[3] && typeof v[3] === 'object') for (const [k, [lo, hi]] of Object.entries(MODS)) { const x = num(v[3][k], lo, hi); if (x != null) mods[k] = x; }
    if (v[3]?.ccImmune) mods.ccImmune = true;
    const a = { key, src: local(v[2]) ?? on?.id, until: ms < 0 ? Infinity : w.t + ms / 1000, mods, group: word(v[9]), radius: num(v[4], 0, 40, 0) };
    if (Array.isArray(v[5])) { a.dot = { damage: num(v[5][0], 0, 1200, 0), interval: num(v[5][1], 0.25, 10, 1), school: v[5][3] ? 'magic' : 'physical', fixed: !!v[5][4] }; a.nextTick = w.t + num(v[5][2], 0, 10000, 0) / 1000; }
    if (v[6]) a.harmful = true;
    if (v[7]) a.name = plain(v[7], 40); if (v[8]) a.text = plain(v[8], 160);
    if (v[10]) a.stacks = num(v[10], 0, 99, 0);
    return a;
  }
  const ccOut = e => { const o = []; for (const [k, c] of Object.entries(e.cc)) if (c.until > R.w.t) o.push([KINDS.indexOf(k), Math.round((c.until - R.w.t) * 1000), c.slow || 0, refOf(C.byId(R.w, c.src)), Math.round(c.soaked || 0)]); return o.length ? o : 0; };
  function ccIn(v) {
    const o = {};
    for (const c of list(v, 8)) { const k = KINDS[num(c?.[0], 0, 99, 99) | 0], ms = num(c?.[1], 0, 60000); if (k && ms) o[k] = { until: R.w.t + ms / 1000, src: local(c[3]), slow: num(c[2], 0, 0.9, 0), soaked: num(c[4], 0, 1e7, 0) }; }
    return o;
  }
  const castOut = e => (e.casting ? [e.casting.ab.id, Math.max(0, Math.round((e.casting.endsAt - R.w.t) * 1000)), refOf(C.byId(R.w, e.casting.targetId))] : 0);
  function castIn(e, v) {
    if (!Array.isArray(v)) return null;
    const id = word(v[0]), ab = id === HELP.id ? HELP : e.abilities.find(a => a.id === id) || CLASSES[e.classId]?.abilities.find(a => a.id === id) || Object.values(RAISES).find(a => a.id === id) || (id ? { id, name: id.replace(/_/g, ' '), cast: 2 } : null);
    return ab && { ab, targetId: local(v[2]), endsAt: R.w.t + num(v[1], 0, 20000, 0) / 1000 };
  }
  const flags = e => (e.alive ? FL.alive : 0) | (e.evading ? FL.evading : 0) | (e.fled ? FL.fled : 0) | (e.enraged ? FL.enraged : 0) | (e.summoned && e.nid < 1000 ? FL.summoned : 0) | (e.hardEnraged ? FL.hard : 0) | (e.stealthed ? FL.stealth : 0) | (e.isSplit ? FL.split : 0) | (e.noLoot ? FL.add : 0) | (R.w.t - e.lastCombatAt < 5 ? FL.fight : 0);

  // ---------------------------------------------------------------- what we send
  // slow: for the channel, with more of the recent past in it, since fewer of these go out. whole: everything there is.
  function packet(slow, whole = false) {
    const t = now(), w = R.w, back = slow ? 900 : 420, p = { v: PROTO, run: R.id, s: R.slot, n: ++R.n, t: Math.round(t), ep: R.epoch, hs: R.host };
    if (hidden) p.hd = 1;
    // our hero, the help we brought, our pets
    const units = w.ents.filter(e => !e.puppet && (e === G.hero || e.kind === 'ally' || e.isPet) && !e.despawn);
    p.u = units.map(unitOut);
    if (whole || t - (R.profAt || 0) > 1500 || R.profN !== units.length) { if (t - (R.profAt || 0) > 1500) R.profAt = t; R.profTill = t + back; R.profN = units.length; }
    if (whole || t < R.profTill) p.pf = units.map(profileOut);
    const ev = R.events.filter(e => t - e[0] < back).map(e => e.slice(1)); if (ev.length) p.e = ev.slice(-60);
    // effects not yet acknowledged: at once, then again every 150 ms
    const due = R.msgs.filter(m => slow || t - m[5] >= 150).slice(0, 70);
    for (const m of due) if (!slow) m[5] = t;
    if (due.length) p.r = due.map(m => [m[0], m[1], m[2], ...m[3]]);
    const a = {}; let any = false;
    for (const [s, ids] of R.taken) { const l = []; for (const [id, at] of ids) if (t - at < 3000) l.push(id); if (l.length) { a[s] = l.slice(-120); any = true; } }
    if (any) p.a = a;
    if (R.hosting || R.giving > 0) {
      const all = whole || R.giving > 0 || t - (R.full || 0) > 1500;
      if (all && !whole) { R.full = t; R.fullTill = t + back; }
      const every = whole || R.giving > 0 || t < R.fullTill;
      p.m = [];
      for (const e of w.ents) {
        if (e.kind !== 'monster' || !e.alive || e.despawn) continue;
        if (e.nid == null) { e.nid = 1000 + (R.epoch % 1000) * 1000 + R.nextAdd++; R.byNid.set(e.nid, e); }
        const m = monOut(e), sig = stillSig(m), was = R.sent.get(e.nid);
        if (!was || was.sig !== sig) R.sent.set(e.nid, { sig, at: t }); 
        if (every || t - R.sent.get(e.nid).at < back) p.m.push(m);
      }
      const d = []; for (const [nid, k] of R.dead) if (every || t - k.at < 6000) d.push([nid, k.by]); if (d.length) p.d = d;
      const g = []; for (const [nid, at] of R.goneAdds) if (t - at < 8000) g.push(nid); if (g.length) p.g = g;
      if (w.hazards.length || t - (R.hazAt || -1e9) < 1500) { if (w.hazards.length) R.hazAt = t; p.z = w.hazards.slice(0, 40).map(h => [cm(h.x), cm(h.z), r1(h.r), Math.max(0, Math.round((h.until - w.t) * 1000)), r1(h.dps || 0), refOf(C.byId(w, h.src)), h.label || 0]); }
      if (every || t - (R.rosterAt || -1e9) < 1500) p.ro = R.roster;
      if (every) { if (G.inst.quests?.length) p.j = J.out(); if (G.dungeonCleared) p.fin = 1; const x = {}; for (const [k, f] of Object.entries(R.extras)) x[k] = f.read(); if (Object.keys(x).length) p.x = x; }
      if (R.giving > 0) R.giving--;
    }
    return p;
  }
  const stillSig = m => { const s = m.slice(); if (s[9]) s[9] = s[9].map(a => a[0] + (a[10] || '')); if (s[7]) s[7] = s[7][0]; if (s[8]) s[8] = s[8].map(c => c[0]); if (s[10]) s[10] = 1; return JSON.stringify(s); };      // a timer running down is not a change: the other side counts too
  function monOut(e) {
    const o = [e.nid, cm(e.x), cm(e.z), Math.round((e.face || 0) * 100), Math.max(1, Math.round(e.hp)), e.maxHp, flags(e) * 1, castOut(e), ccOut(e), e.auras.length ? e.auras.map(auraOut) : 0,
      e.enrageAt ? Math.max(1, Math.round((e.enrageAt - R.w.t) * 1000)) : 0, refOf(C.byId(R.w, e.autoTarget))];
    if (e.nid >= 1000) o.push({ d: e.def?.id, l: e.level, r: e.rank, c: e.champion ? 1 : 0, s: +(e.scale || 1).toFixed(3), h: Math.round(e.hit || 0), n: e.name, m: e.model });
    return o;
  }
  function unitOut(e) {
    return [own(e), cm(e.x), cm(e.z), Math.round((e.face || 0) * 100), e.alive ? Math.max(1, Math.round(e.hp)) : 0, Math.round(e.maxHp), flags(e), castOut(e), ccOut(e), e.auras.length ? e.auras.slice(0, 24).map(auraOut) : 0,
      refOf(C.byId(R.w, e.autoTarget)), Math.round(e.res.cur), +e.power.toFixed(3), e.ps?.wbUntil > R.w.t ? Math.round((e.ps.wbUntil - R.w.t) * 1000) : 0];
  }
  function profileOut(e) {
    if (e.isPet) return [own(e), 'p', 0, e.name, e.level, e.model || 0, r1(e.scale || 1), e.stationary ? 1 : 0];
    const look = e === G.hero ? { ...G.char.equip } : e.gear;
    return [own(e), e === G.hero ? 'h' : 'a', e.classId, e.name, e.level, e === G.hero ? G.char.race : e.race || 0, Net.encodeLook(look) || 0, Net.encodeTiers(look) || 0, Net.encodeLegends(look) || 0, Math.round(e.res.max)];
  }
  function pump(force = false) {
    if (!wire()) return;
    if (!R && solo && solo.w === G.world && G.mode === 'dungeon') open();
    if (!live()) { if (heard.size === 0 && now() - asked > 60000) { asked = now(); line.say('ask'); } return; }
    const t = now();
    if (R.joining) {
      if (t - R.since > 10000) return unanswered();
      if (t - R.knock > 700) { R.knock = t; line.say('join', { run: R.id, v: PROTO, sig: R.sig }, R.asked); }
      return;
    }
    if (R.hosting && t - R.saidAt > 2500) announce();
    if (R.roster.length > 1) line.pump(packet, force);
    keep(t);
  }
  // Nobody opened the door: the run is over, but the dungeon is still here. Whoever had a seat before goes on in what they have seen.
  function unanswered() {
    if (R.slot >= 0) { alone(); say('Nobody answered: you go on alone.', 'warn'); return; }
    heard.delete(R.id);
    for (const e of G.world.ents) if (e.kind === 'monster') e.puppet = false;
    say('Nobody answered: you are in a dungeon of your own.', 'warn');
    open(); G.hireParty?.();
  }
  let kept = 0;
  const KEPT = new Set(['ev', 'jb', 'js']), slotOnList = s => R.roster.some(p => p.s === s);
  function keep(t) {
    if (t - kept < 200) return; kept = t;
    R.msgs = R.msgs.filter(m => t - m[4] < 6000 || (KEPT.has(m[2]) && (m[1] === -1 ? !R.hosting : slotOnList(m[1]))));      // a blow is stale after a while; news waits until its reader has it or has left
    R.events = R.events.filter(e => t - e[0] < 1200);
    for (const ids of R.taken.values()) for (const [id, at] of ids) if (t - at > 12000) ids.delete(id);
    if (R.hosting) {
      for (const p of others()) if (t - player(p.s).seen > SHARE.gone || !link.inGroup(p.id)) drop(p.s);
      J.watch(); resize();
    } else {
      if (t - R.heardHost > SHARE.quiet) succeed();
      for (const p of others()) if (p.s !== R.host && t - player(p.s).seen > SHARE.gone * 1.5) for (const [k, e] of R.units) if (k.startsWith(p.s + '.')) forget(k, e);
    }
  }

  // ---------------------------------------------------------------- what comes in. Packets wait for the next step, so nothing changes under the fight's feet.
  function onPacket(id, p) {
    if (!live() || R.joining) return;
    const s = slotOf(id);
    if (s == null || s !== p.s) { if (s == null && R.hosting && now() - (R.toldGone || -1e9) > 1000) { R.toldGone = now(); line.say('gone', { run: R.id }, id); } return; }
    const pl = player(s);
    pl.seen = now(); pl.hidden = !!p.hd;
    if (s === R.host && p.hs === s) R.heardHost = now();      // one who is there but does not say they host is not our host
    if (R.inbox.length < 200) R.inbox.push([id, p]);
    if (hidden && timers) queueMicrotask(alive);        // timers in a hidden page run once a second; what arrives does not wait for them
  }
  function read(id, p) {
    if (!p || typeof p !== 'object') return;
    const s = slotOf(id); if (s == null) return;
    const pl = player(s), t = now(), n = num(p.n, 0, 1e12, 0), fresh = n > pl.n;
    // the difference between our clocks: the quickest packet lately tells
    const at = num(p.t, -1e15, 1e15, 0), o = t - at;
    pl.off = pl.off == null || o < pl.off || o - pl.off > 3000 ? o : pl.off + (o - pl.off) * 0.004;
    // effects and their receipts count whatever order they come in
    if (p.a && typeof p.a === 'object') {
      const mine = new Set(list(p.a[R.slot], 120));
      if (mine.size) R.msgs = R.msgs.filter(m => !(mine.has(m[0]) && (m[1] === s || (m[1] === -1 && s === R.host))));
      if (s === R.host) for (const q of R.roster) { const l = list(p.a[q.s], 120).filter(x => typeof x === 'number'); if (l.length) { let k = R.hostAcks.get(q.s); if (!k) R.hostAcks.set(q.s, k = new Set()); for (const x of l) k.add(x); if (k.size > 600) R.hostAcks.set(q.s, new Set([...k].slice(-300))); } }
    }
    if (fresh) {
      pl.n = n;
      if (R.host === s && p.ro) { const ro = roster(p.ro); if (p.hs === s && ro.length && !ro.some(q => q.s === R.slot && q.id === link.me())) return again(id);      // struck off while our line was down: take a seat again
        if (ro.some(q => q.s === R.slot)) { const was = R.roster; for (const q of was) if (!ro.some(x => x.s === q.s)) drop(q.s); for (const q of ro) if (!was.some(x => x.s === q.s) && q.s !== R.slot) say(`${nameOf(q.id)} joined the dungeon.`, 'party'); R.roster = ro; meet(); } }
      if (Array.isArray(p.pf)) for (const u of list(p.pf, 12)) profileIn(s, u);
      for (const u of list(p.u, 12)) unitIn(s, u, at);
      if (s === R.host && !R.hosting) picture(p, at);
    }
    // whose dungeon it is: after the picture, so the one who takes over takes over the newest
    const ep = num(p.ep, 1, 1e9), hs = num(p.hs, 0, 63); if (ep != null && hs != null) follow(ep, hs);
    const got = takenBy(s);
    for (const r of list(p.r, 80)) {
      if (!Array.isArray(r) || typeof r[0] !== 'number' || typeof r[2] !== 'string') continue;
      if (!(r[1] === R.slot || (r[1] === -1 && R.hosting))) continue;
      if (got.has(r[0])) { got.set(r[0], t); continue; }
      const b = pl.budget; b.n = Math.min(150, b.n + (t - b.t) * 0.07); b.t = t;       // 70 effects a second, 150 at once: far above what a fight needs
      if (b.n < 1) break;
      b.n--; got.set(r[0], t);
      try { apply(s, r[2], r.slice(3)); } catch (e) { console.warn('[aotd] shared run:', e?.message || e); }
    }
    for (const e of list(p.e, 60)) if (Array.isArray(e) && typeof e[0] === 'number' && e[0] > pl.ev) { pl.evMax = Math.max(pl.evMax || 0, e[0]); eventIn(s, e); }
    if (pl.evMax) pl.ev = Math.max(pl.ev, pl.evMax);
  }
  // The host's monsters.
  function picture(p, at) {
    const w = R.w;
    // the jobs first: a wave we missed has to be here before its monsters can be told where they are (and which of them are dead)
    if (Array.isArray(p.j)) {
      for (const d of list(p.d, 400)) if (Array.isArray(d) && !R.byNid.has(d[0])) died(d[0], d[1]);
      const old = J.picture(p.j, R.silent); if (old.length) say(`Already done before you came: ${old.join(', ')}.`, 'quest');
      meetNew();
    }
    for (const m of list(p.m, 400)) monIn(m, at);
    for (const d of list(p.d, 400)) if (Array.isArray(d)) died(d[0], d[1]);
    for (const n of list(p.g, 200)) { const e = R.byNid.get(n); if (e && n >= 1000) { R.byNid.delete(n); if (G.target === e) G.target = null; F.prune(w, o => o !== e); } }
    if (Array.isArray(p.z)) w.hazards = list(p.z, 40).map(z => ({ x: num(z?.[0], -1e5, 1e5, 0) / 100, z: num(z?.[1], -1e5, 1e5, 0) / 100, r: num(z?.[2], 0, 40, 1), until: w.t + num(z?.[3], 0, 120000, 0) / 1000, dps: num(z?.[4], 0, 2000, 0), src: local(z?.[5]), label: plain(z?.[6] || '', 30), tick: 0.5, puppet: true }));
    else if (w.hazards.length && at - (R.hazSeen || 0) > 2000) w.hazards = [];
    if (Array.isArray(p.z)) R.hazSeen = at;
    if (p.fin && !G.dungeonCleared) G.dungeonCleared = true;
    if (p.x && typeof p.x === 'object') for (const [k, f] of Object.entries(R.extras)) if (Object.hasOwn(p.x, k)) try { f.write(p.x[k]); } catch { }
  }
  const rise = e => { e.alive = e.puppet = true; e.diedAt = null; e.despawn = e.unpaid = e.looted = false; e.trail = null; e.auras = []; e.cc = {}; if (!R.w.ents.includes(e)) R.w.ents.push(e); };
  function monIn(m, at) {
    if (!Array.isArray(m)) return;
    const w = R.w, nid = num(m[0], 0, 1e7), x = num(m[1], -1e5, 1e5), z = num(m[2], -1e5, 1e5), max = num(m[5], 1, 2e7), hp = num(m[4], 0, 2e7);
    if (nid == null || x == null || z == null || max == null || hp == null || R.dead.has(nid)) return;
    let e = R.byNid.get(nid);
    if (!e) { if (nid < 1000 || R.byNid.size > 700 || !(e = addIn(nid, m[12], x / 100, z / 100))) return; }
    if (!e.alive) { if (nid >= 1000) return; rise(e); }        // we thought so, at the very moment the monsters changed hands; the host knows better
    const fl = m[6] | 0;
    track(e, at, x / 100, z / 100, num(m[3], -1000, 1000, 0) / 100);
    e.maxHp = max; e.hp = Math.min(max, hp);
    e.evading = !!(fl & FL.evading); e.fled = !!(fl & FL.fled); e.enraged = !!(fl & FL.enraged); e.hardEnraged = !!(fl & FL.hard); e.stealthed = !!(fl & FL.stealth); e.isSplit = !!(fl & FL.split); e.noLoot = !!(fl & FL.add);
    if (nid < 1000) e.summoned = !!(fl & FL.summoned);
    if (fl & FL.fight) e.lastCombatAt = w.t;
    e.casting = castIn(e, m[7]); e.cc = ccIn(m[8]); e.auras = list(m[9], 40).map(a => auraIn(a, e)).filter(Boolean);
    e.enrageAt = m[10] ? w.t + num(m[10], 0, 3.6e6, 0) / 1000 : 0;
    e.autoTarget = local(m[11]);
  }
  // Something the host's monsters called up, or split into.
  function addIn(nid, d, x, z) {
    if (!d || typeof d !== 'object') return null;
    const def = entry(W.MONSTER, d.d) || { id: word(d.d) || 'add', name: plain(d.n, 40) || 'Something', family: 'beast', levels: [1, 1], abilities: [], model: MODELS.has(d.m) ? d.m : 'mon_rat', cc: {} };
    const level = num(d.l, 1, 60, 1), st = F.monsterStats(def, level, { rank: 'normal', dungeon: true });
    const e = F.makeMonster(R.w, def, { x, z, level, dungeon: true, rank: ['normal', 'champion', 'boss'].includes(d.r) ? d.r : 'normal', champion: !!d.c, dmgMult: num((num(d.h, 0, 5000, st.hit)) / st.hit, 0.05, 6, 1) });
    if (d.n) e.name = plain(d.n, 40) || e.name;
    e.scale = num(d.s, 0.1, 8, 1); e.nid = nid; e.puppet = true; e.summoned = true; e.noLoot = true; R.byNid.set(nid, e);
    return e;
  }
  function died(nid, by) {
    if (typeof nid !== 'number' || R.dead.has(nid)) return;
    const e = R.byNid.get(nid); if (!e && nid >= 1000) return;
    R.dead.set(nid, { at: now(), by: typeof by === 'string' ? by.slice(0, 12) : null });
    if (!e || !e.alive) return;
    e.hp = 0; e.alive = false; e.casting = null; e.auras = []; e.cc = {}; e.diedAt = R.w.t;
    if (R.silent) { e.despawn = true; R.byNid.delete(nid); if (e.monId === G.inst.finalBoss) G.dungeonCleared = true; F.prune(R.w, o => o !== e); return; }
    R.deaths.push([e, by]);
  }
  // Does this death pay us (experience, loot, quests)? If we were there or had a hand in it, and only the first time.
  function credit(e) {
    const mem = memory.get(R.id), h = G.hero, was = mem.kills.has(e.nid);
    mem.kills.add(e.nid);
    return !was && (e.hitByMe || R.roster.length < 2 || Math.hypot(e.x - h.x, e.z - h.z) <= SHARE.near);
  }

  // ---- the other players
  function profileIn(s, u) {
    if (!Array.isArray(u) || R.w !== G.world) return;
    const i = num(u[0], 0, 9999), kind = u[1], key = `${s}.${i}`; if (i == null || !['h', 'a', 'p'].includes(kind) || (kind === 'h') !== (i === 0)) return;
    const sig = JSON.stringify(u), was = R.units.get(key);
    if (was && was.prof === sig) return;
    if (!was && [...R.units.keys()].filter(k => k.startsWith(s + '.')).length >= SHARE.units) return;
    const name = plain(u[3], 24) || 'Somebody', level = Math.round(num(u[4], 1, W.MAX_LEVEL, 1)), at = was || G.hero;
    let e;
    if (kind === 'p') {
      if (was) { was.prof = sig; was.name = name; return; }
      e = C.spawnFighter(R.w, 'wrangler', { team: F.TEAM.players, x: at.x, y: at.y, name, level, slots: {} });
      F.dress(e, { kind: 'pet', model: u[5] === 'loot_crate' ? 'loot_crate' : 'fix_cart', scale: num(u[6], 0.3, 2, 1) });
      e.isPet = true; e.classId = null; e.abilities = []; e.stationary = !!u[7]; e.ownerId = R.units.get(`${s}.0`)?.id ?? null; e.owner = e.ownerId; e.basic = null;
    } else {
      if (!entry(CLASSES, u[2]) || (was && was.classId !== u[2])) return;
      const look = Net.decodeLook(u[6], u[7], u[8]) || {};
      const fresh = F.makeHero(R.w, u[2], { x: at.x, z: at.z, name, kind: 'ally', level, equip: look });
      e = fresh;
      if (was) {        // new gear or a level: the same fighter goes on
        if (level > was.level && was.alive) G.fx.push({ type: 'levelup', id: was.id, level, x: was.x, z: was.z, t: G.time + 1e-4 });
        F.refreshHero(was, level, look); was.gear = { ...look }; was.lookRev = (was.lookRev || 0) + 1;
        F.prune(R.w, o => o !== fresh); e = was; e.name = name;
      }
      e.partyId = kind === 'h' ? idOf(s) : `${idOf(s)}:${i}`; e.real = kind === 'h';
      e.race = entry(W.RACE, u[5]) ? u[5] : null; e.res.max = num(u[9], 0, 5000, e.res.max);
    }
    e.puppet = true; e.uref = key; e.prof = sig; e.unitAt ??= now();
    if (!was) { R.units.set(key, e); if (kind === 'p') { const o = R.units.get(`${s}.0`); if (o && !e.stationary) o.petId = e.id; } }
  }
  function unitIn(s, u, at) {
    if (!Array.isArray(u)) return;
    const key = `${s}.${num(u[0], 0, 9999)}`, e = R.units.get(key), x = num(u[1], -1e5, 1e5), z = num(u[2], -1e5, 1e5); if (!e || x == null || z == null) return;
    const w = R.w, fl = u[6] | 0, alive = !!(fl & FL.alive), first = !e.trail;
    track(e, at, x / 100, z / 100, num(u[3], -1000, 1000, 0) / 100);
    if (first) { e.x = x / 100; e.z = z / 100; }
    e.unitAt = now();
    if (e.alive && !alive) { e.alive = false; e.diedAt = w.t; e.casting = null; w.fx.push({ type: 'death', id: e.id, killer: null, x: e.x, z: e.z, puppet: true }); if (e.real) { say(`${e.name} is down. Stand by them and press E to help them up.`, 'warn'); } }
    else if (!e.alive && alive) { e.alive = true; e.diedAt = null; }
    e.maxHp = num(u[5], 1, 200000, e.maxHp); e.hp = Math.min(e.maxHp, num(u[4], 0, 200000, 0));
    e.stealthed = !!(fl & FL.stealth); if (fl & FL.fight) e.lastCombatAt = w.t;
    e.casting = castIn(e, u[7]); e.cc = ccIn(u[8]); e.auras = list(u[9], 24).map(a => auraIn(a, e)).filter(Boolean);
    e.autoTarget = local(u[10]); e.res.cur = num(u[11], 0, e.res.max, 0); e.power = num(u[12], 0.05, F.levelScale(e.level) * 5, e.power);
    if (e.ps) e.ps.wbUntil = u[13] ? w.t + num(u[13], 0, 15000, 0) / 1000 : 0;
  }

  // ---- where a puppet is: between the last two places its owner named, a little in the past
  function track(e, at, x, z, f) { const l = e.trail ||= []; if (l.length && at <= l.at(-1)[0]) return; l.push([at, x, z, f]); if (l.length > 8) l.shift(); e.last = [x, z]; }
  function glide(e, s) {
    const l = e.trail, pl = R.players.get(s); if (!l?.length || !pl) return;
    const t = now() - pl.off - (line?.isDirect(idOf(s)) ? SHARE.lag : SHARE.lagSlow);
    let i = l.length - 1; while (i > 0 && l[i][0] > t) i--;
    const a = l[i], b = l[i + 1], x0 = e.x, z0 = e.z;
    if (!b || t <= a[0]) { e.x = a[1]; e.z = a[2]; e.face = a[3]; }
    else {
      const far = Math.hypot(b[1] - a[1], b[2] - a[2]) > 7, start = Math.max(a[0], b[0] - 260), k = far ? 1 : Math.max(0, Math.min(1, (t - start) / Math.max(1, b[0] - start)));     // a pause before the last place: it set off just now, not back then
      e.x = a[1] + (b[1] - a[1]) * k; e.z = a[2] + (b[2] - a[2]) * k;
      const d = Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3])); e.face = a[3] + d * k;
    }
    e.moving = Math.hypot(e.x - x0, e.z - z0) > 0.004;
  }

  // ---------------------------------------------------------------- what is seen and heard: the fx of whatever we own, played again by the others
  const FX = {
    dmg: ['amount', 'crit', 'ability', 'direct', 'pre'], heal: ['amount', 'pre'], cc: ['kind', 'dur', 'dr'], text: ['text'], cast: ['ability'], use: ['ability', 'flight', 'look'], summon: [], resurrect: [], ccEnd: ['kind', 'why'],
    proc: ['power', 'ability', 'aura'], rope: ['x1', 'z1', 'x2', 'z2', 'dur'], arc: ['arc', 'range', 'x', 'z', 'face', 'fire', 'halfAngle', 'windup'], flask: ['x', 'z', 'r', 'item'], consumable: ['item', 'effect', 'name'],
    regen: ['amount'],      // new ones at the end: a type goes over the wire as its place in this list
  };
  const TYPES = Object.keys(FX);
  function eventOut(ev) {
    const f = FX[ev.type]; if (!f || ev.away) return;
    const e = C.byId(R.w, ev.type === 'rope' ? ev.src : ev.id); if (!e || e.puppet) return;       // its owner tells
    const o = f.map(k => { const v = ev[k]; return typeof v === 'number' ? Math.round(v * 100) / 100 : v ?? 0; });
    R.events.push([now(), R.ev++, TYPES.indexOf(ev.type), refOf(e), ev.src != null ? refOf(C.byId(R.w, ev.src)) : null, ev.tgt != null ? refOf(C.byId(R.w, ev.tgt)) : null, ...o]);
    if (R.events.length > 160) R.events.shift();
  }
  function eventIn(s, v) {
    const type = TYPES[num(v[1], 0, 99, 99) | 0]; if (!type || R.silent) return;
    const w = R.w, e = entOf(v[2]), src = entOf(v[3]), tgt = entOf(v[4]);
    if (!e || !e.puppet || (typeof v[2] === 'number' ? s !== R.host : slotOfRef(v[2]) !== s)) return;
    const ev = { type, id: e.id, away: true, x: e.x, z: e.z };
    if (src) ev.src = src.id; if (tgt) ev.tgt = tgt.id;
    FX[type].forEach((k, i) => {
      const x = v[5 + i];
      ev[k] = k === 'text' || k === 'name' ? plain(x, 48) : ['crit', 'direct', 'pre', 'fire'].includes(k) ? !!x : typeof x === 'number' ? num(x, -1e6, 1e6, 0) : word(x);
    });
    if (type === 'dmg' || type === 'heal') {
      if (ev.pre && src && !src.puppet) return;                 // our own blow: its number is already up
      if (type === 'dmg') { e.lastCombatAt = w.t; if (src) src.lastCombatAt = w.t; if (src && !src.puppet && src.res.type === 'rage') src.res.cur = Math.min(src.res.max, src.res.cur + ev.amount * COMBAT.rageFromDealt); }
      if (src?.puppet && ev.direct) { src.swing = Math.max(src.swing || 0, 0.3); }
    }
    if (type === 'use') { e.swing = Math.max(e.swing || 0, 0.35); if (ev.flight) ev.flight = Math.min(5, ev.flight); if (!ev.look) delete ev.look; }
    if (type === 'rope') { ev.id = w.nextId++; ev.src = e.id; const dur = num(ev.dur, 0, 8, 0); if (Math.hypot(ev.x1 - ev.x2, ev.z1 - ev.z2) < 14) w.barriers.push({ id: ev.id, src: e.id, team: e.team, x1: ev.x1, y1: ev.z1, x2: ev.x2, y2: ev.z2, until: w.t + dur, taunt: 4, snare: { kind: 'snare', duration: 2, slow: 0.4 }, taunted: false, snared: {} }); }
    if (type === 'arc') { ev.range = num(ev.range, 0, 30, 6); if (!ev.halfAngle) delete ev.halfAngle; if (!ev.windup) delete ev.windup; e.swing = Math.max(e.swing || 0, 0.4); }
    if (type === 'summon') return;                              // it turns up by itself with the next profile
    w.fx.push(ev);
  }

  // ---------------------------------------------------------------- around the fight
  // somebody new on the list (a wave of a dungeon job): the host's, like the others
  function meetNew() {
    for (const e of R.w.ents) if (e.kind === 'monster' && e.nid != null && !e.known) {
      e.known = true; if (R.byNid.get(e.nid) === e) continue;
      if (R.dead.has(e.nid)) { e.alive = false; e.despawn = true; continue; }
      R.byNid.set(e.nid, e); e.baseHp ??= e.maxHp; if (!R.hosting) e.puppet = true;
    }
  }
  function before() {
    if (!live()) { if (R && !R.joining && G.mode !== 'dungeon') R = null; return; }
    const w = R.w;
    jobs();
    for (const [id, p] of R.inbox.splice(0)) { guard(id, () => read(id, p)); if (!live() || R.joining) return; }
    meetNew();
    for (const e of w.ents) {
      if (!e.puppet) continue;
      glide(e, e.uref ? slotOfRef(e.uref) : R.host);
      if (e.auras.length) e.auras = e.auras.filter(a => a.until > w.t);
      if (e.casting && e.casting.endsAt < w.t - 0.4) e.casting = null;
    }
    // somebody whose line went dead is not there to be hit, or to wait for (their place is kept a little longer: SHARE.gone)
    for (const p of others()) { const pl = R.players.get(p.s); if (pl && now() - pl.seen > SHARE.still) for (const [k, e] of R.units) if (k.startsWith(p.s + '.')) { if (k.endsWith('.0')) pl.ghost = e; forget(k, e); } }
    // a pet or a hired hand its owner no longer sends has left
    for (const [k, e] of R.units) if (!k.endsWith('.0') && now() - (e.unitAt ?? now()) > 2500) forget(k, e);
    for (const [e, by] of R.deaths.splice(0)) { e.unpaid = !credit(e); w.fx.push({ type: 'death', id: e.id, killer: local(by), x: e.x, z: e.z, away: true }); }
    // down with nobody left who could help (a line that is quiet for a moment is not a groupmate who left: the host strikes those off)
    if (R.down && !G.hero.alive && !others().length) return release();
    if (R.hosting && !G.hero.alive) {
      const all = others().every(p => { const h = R.units.get(p.s + '.0') || player(p.s).ghost; return !!h && !h.alive; });
      if (!all || R.roster.length < 2) R.wipeAt = 0; else if (!R.wipeAt) R.wipeAt = w.t + SHARE.wipe; else if (w.t > R.wipeAt) { R.wipeAt = 0; wipe(); }
    }
  }
  // after F.stepWorld: what we saw happen to our own, and the deaths among the monsters we run
  function after() {
    if (!live()) { if (solo?.w === G.world) for (const ev of G.world.fx) if (ev.type === 'death') { const e = C.byId(G.world, ev.id); if (e?.kind === 'monster' && e.nid != null) solo.dead.add(e.nid); } return; }
    const w = R.w;
    for (const ev of w.fx) {
      if (ev.type === 'death' && !ev.away && !ev.puppet) { const e = C.byId(w, ev.id); if (e?.kind === 'monster') { if (e.nid == null) { e.nid = 1000 + (R.epoch % 1000) * 1000 + R.nextAdd++; } if (R.hosting) R.dead.set(e.nid, { at: now(), by: refOf(C.byId(w, ev.killer)) }); e.unpaid = !credit(e); } }
      else if (R.roster.length > 1) eventOut(ev);
    }
    if (R.roster.length > 1) pump();
  }
  // Our hero fell. True: stay down and wait for a hand; false: nobody is here, the usual end.
  function down(killer) {
    if (!live() || R.roster.length < 2 || R.joining) return false;
    if (!others().some(p => R.units.has(p.s + '.0'))) return false;
    R.down = { killer, at: now() }; G.inst.deaths++;
    G.moveTo = null; G.pending = null; G.target = null; G.channel = null; G.stopFishing?.(null); G.stopEating?.(null);
    say(`You are down${killer ? ` (${killer.name})` : ''}. A groupmate can help you up: they stand by you and press E. Or press E yourself to give up: you wake outside and your bag stays behind.`, 'warn');
    return true;
  }
  function release() { const k = R?.down?.killer; if (R) R.down = null; G.giveUp(k); }
  // The dead teammate nearest to our hero: for Second Shift and for a hand up (hired help too).
  const fallen = (r = 15) => G.world.ents.filter(e => e.kind === 'ally' && !e.alive && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) <= r).sort((a, b) => F.dist(a, G.hero) - F.dist(b, G.hero))[0] || null;
  function things(out) {
    const h = G.hero;
    if (R?.down && h && !h.alive) { out.length = 0; out.push({ id: 'release', kind: 'release', share: true, label: 'Give up: wake outside, your bag stays behind', x: h.x, z: h.z }); return; }
    if (R && h?.alive) for (const e of R.units.values()) if (e.real && !e.alive) out.push({ id: 'help:' + e.uref, kind: 'helpup', share: true, unit: e.uref, label: `Help ${e.name} up`, x: e.x, z: e.z });
  }
  function use(it) {
    if (it.kind === 'release') { if (now() - R.down.at < 2000) return false; release(); return true; }      // you were still hammering that key
    const h = G.hero, e = R?.units.get(it.unit), w = G.world;
    if (!e || e.alive || !h.alive || h.casting?.ab === HELP) return false;
    if (C.isHardCC(w, h)) { say('You cannot do that while you are held.', 'warn'); return false; }
    if (h.casting) C.cancelCast(w, h, 'moved');                // a friend on the floor comes before the snack
    h.stealthed = false; h.move = null; G.moveTo = null; G.pending = null; G.stopEating?.(null);
    h.casting = { ab: HELP, targetId: e.id, endsAt: w.t + HELP.cast }; h.face = Math.atan2(e.x - h.x, e.z - h.z);
    w.fx.push({ type: 'cast', id: h.id, ability: HELP.id, x: h.x, z: h.z });
    return true;
  }

  // ---------------------------------------------------------------- a page nobody looks at
  // Its frames stop, so it gives the monsters away and then keeps its own hero going a few times a second.
  // The page is closing: the others get the monsters and hear goodbye. Should it come back, this dungeon is our own.
  function quit() {
    if (!live()) return;
    const mates = [...R.units.values()], w = R.w;
    bye();
    for (const e of w.ents) if (e.kind === 'monster') mine(e);
    for (const h of w.hazards) h.puppet = false;
    F.prune(w, e => !mates.includes(e));
  }
  function hide(on) {
    hidden = !!on; lastBg = now();
    if (hidden && live() && R.hosting && R.roster.length > 1) handOver();
    pump(true);
  }
  function startTimer() {
    if (!timers || timer) return;
    timer = setInterval(alive, 50);
  }
  function alive() {
    pump();
    if (!hidden || !live() || R.roster.length < 2) { lastBg = now(); return; }
    const t = now(), n = Math.min(90, Math.floor((t - lastBg) * 0.06)); if (n < 6) return;
    lastBg = t; for (let i = 0; i < n && live(); i++) G.step(1 / 60);
  }
  if (timers) startTimer();

  const S = {
    door, entered, before, after, pump, offers, join, dismiss, goBack, down, release, things, use, fallen, hide, mayHire,
    leave: bye, quit, where, opened: id => { if (R) memory.get(R.id)?.chests.add(id); },
    plug(l) { link = l; wire(); }, act,
    // For whoever scripts a boss or a dungeon: only the host runs it (hosting is true when you are alone), and
    // extra(name, read, write) carries a small piece of plain data from the host to the others every 1.5 s;
    // onReset(fn): everybody fell, the fight starts over.
    get hosting() { return !live() || R.hosting; }, get sharing() { return live() && R.roster.length > 1; }, get run() { return R; },
    extra(name, read, write) { const o = R || solo; if (o) o.extras[name] = { read, write }; }, onReset(f) { const o = R || solo; if (o) (o.resets ||= []).push(f); },
    tell, hear(name, f) { hears.set(name, f); }, wake: e => act('wake', G.hero, e),
    get players() { return R ? R.roster.map(p => ({ id: p.id, place: p.s, host: p.s === R.host, me: p.s === R.slot, ent: p.s === R.slot ? G.hero : R.units.get(p.s + '.0') || null, direct: !!line?.isDirect(p.id) })) : []; },
    stop() { clearInterval(timer); timer = 0; bye(); line?.close(); line = null; lineCh = null; },
  };
  return S;
}
