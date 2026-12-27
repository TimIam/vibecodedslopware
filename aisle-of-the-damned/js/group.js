// Aisle of the Damned: the group you are in, as one list, whoever is in it. Real players (js/social.js, the server's), and
// the ones the computer plays: hired companions and agents (js/agents-play.js), which are in your group on this client only.
// Here is who may do what, the words for it, and doing it. Nothing is new underneath: a real player goes through S.kick,
// S.leave and S.lead, a computer-run one through G.leaveParty. No DOM: the frames are js/ui-group.js.
//
//   G.crew = createCrew(G, S, { ask, seen })
//     ask(title, body, yes, label)   the confirm window (it starts on Cancel). Only real players are worth a question.
//     seen(id)                       the figure of a player near you ({ x, z }), or null
//   .list()  .may(m)  .canInvite()  .remove(id)  .leave()  .lead(id)
import { GROUP } from './social.js';

export const FAR = 60;          // metres: further off than this and nobody can heal them
export const WORDS = { invite: 'Invite', leave: 'Leave group', target: 'Target', whisper: 'Whisper', follow: 'Follow', unfollow: 'Stop following', lead: 'Make leader', remove: 'Remove from group' };
const INDOORS = new Set(['shop', 'visit', 'loft', 'yard']);
const names = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);

/** What a member's frame says about them: { key, text }. key: here | far | zone | away | dead | offline | waiting. */
export function stateOf(m, zoneName = z => z) {
  if (m.kind === 'player' && !m.online) return { key: 'offline', text: 'Offline' };
  if (m.dead) return { key: 'dead', text: 'Dead' };
  if (m.waiting) return { key: 'waiting', text: m.waiting };
  if (m.kind === 'player' && !m.sameZone) return { key: 'zone', text: m.zone === 'dungeon' ? 'In a dungeon' : m.zone === 'duel' ? 'In a duel' : INDOORS.has(m.zone) ? 'Indoors' : zoneName(m.zone) || 'Somewhere else' };
  if (m.away) return { key: 'away', text: 'No signal' };
  if (m.dist > FAR) return { key: 'far', text: `${Math.round(m.dist)} m away` };
  return { key: 'here', text: '' };
}
/** What you may do with a member. you: { leads, live }. */
export function mayDo(m, you) {
  const real = m.kind === 'player';
  return { target: true, whisper: m.kind === 'agent' || (real && you.live && m.online && !m.ignored), follow: real && !!m.near, lead: real && you.live && you.leads && m.online && !m.leader, remove: real ? you.live && you.leads : true };
}
/** The question before you leave, or null when nobody real is left behind. */
export function leaveQuestion(real, leads, dungeon) {
  if (!real.length) return null;
  return `You leave ${names(real)}.${leads && real.length > 1 ? ' Somebody else becomes the leader.' : ''}${dungeon ? ' You stay in this dungeon, on your own.' : ''} To come back you need an invite.`;
}

export function createCrew(G, S, { ask = (t, b, yes) => yes(), seen = () => null } = {}) {
  let busy = false;
  const say = (m, k = 'party') => G.say(m, k), zone = () => (G.mode === 'field' ? G.zoneId : G.mode);
  const bots = () => G.party.filter(p => !p.me && !p.real), kind = p => (p.real ? 'player' : G.agents?.get?.(p.id) ? 'agent' : 'hired');
  const far = p => (p && G.hero ? Math.hypot(p.x - G.hero.x, p.z - G.hero.z) : 0);
  const once = async f => { if (busy) return false; busy = true; try { return await f(); } finally { busy = false; } };
  const C = {
    /** Everybody but you, in the order of the frames: { id, name, cls, level, kind, ent, hp, max, res, resMax, leader, online, dead, away, zone, sameZone, dist, waiting }. */
    list() {
      const ents = G.world?.ents || [], real = new Map(S.members().map(m => [m.id, m]));
      return G.party.filter(p => !p.me).map(p => {
        const k = kind(p), ent = ents.find(e => e.kind === 'ally' && e.partyId === p.id && !!e.real === !!p.real) || null, o = { id: p.id, name: p.name, cls: p.cls, level: p.level, kind: k, ent };
        if (k !== 'player') return { ...o, online: true, sameZone: true, dead: !!ent && !ent.alive, dist: far(ent), hp: ent ? ent.hp : 1, max: ent ? ent.maxHp : 1, res: ent?.res?.cur ?? null, resMax: ent?.res?.max ?? null,
          waiting: ent ? null : G.mode === 'field' ? 'On the way' : 'Waiting outside' };
        const m = real.get(p.id), f = m ? S.frame(m) : { away: true, online: false, hp: 1, max: 1 }, same = !!ent || f.zone === zone(), at = ent || seen(p.id) || (f.x == null ? null : f);
        return { ...o, level: f.level || p.level, online: !!ent || f.online, leader: !!f.leader, ignored: S.ignores?.(p.id), away: !ent && f.away, dead: ent ? !ent.alive : f.dead, zone: f.zone, sameZone: same, dist: same ? far(at) : 0,
          near: !!ent || !!seen(p.id), hp: ent ? ent.hp : f.hp, max: ent ? ent.maxHp : f.max, res: f.res, resMax: f.resMax };
      });
    },
    get(id) { return C.list().find(m => m.id === id) || null; },
    get size() { return G.party.length; }, get on() { return G.party.length > 1; }, get leads() { return !!S.leads(); }, get mine() { return !!S.group && S.group.leader_id === S.me(); },
    may: m => mayDo(m, { leads: !!S.leads(), live: S.live }),
    // A real player takes a place from a companion, so for them only the real members count.
    canInvite: () => !!S.leads() && (G.party.length < GROUP || (S.live && S.members().length < GROUP - 1)),

    /** What a click on them does: your target when they are here, else who /follow, /wave and the like go to. */
    select(id) {
      const m = C.get(id); if (!m) return;
      G.selectTarget(m.ent?.alive ? m.ent : null); if (!m.ent?.alive) G.picked = { id: m.id, name: m.name };
    },
    remove(id) {
      const m = C.get(id);
      if (!m) { say('They are not in your group.', 'warn'); return false; }
      if (m.kind !== 'player') { G.leaveParty(id); say(`${m.name} left your group.`); return true; }
      if (!C.may(m).remove) { say('Only the group leader can do that.', 'warn'); return false; }
      ask(`Remove ${m.name}?`, `${m.name} leaves the group and is told that you removed them.${G.mode === 'dungeon' && m.ent ? ' They go on in this dungeon without you.' : ''}`, () => C.kick(m), 'Remove');
      return true;
    },
    /** Without the question: the answer to it, and /kick. While it was open they may have left, or the lead may have changed. */
    kick: p => once(async () => {
      if (!S.inGroup(p.id)) { say(`${p.name} is not in your group.`, 'warn'); return false; }
      return S.kick(p);
    }),
    leave() {
      if (!C.on) { say('You are not in a group.', 'warn'); return false; }
      const real = S.members().map(m => m.name), q = leaveQuestion(real, C.mine, G.mode === 'dungeon');
      if (q) ask('Leave the group?', q, () => C.quit(), 'Leave'); else C.quit();
      return true;
    },
    /** Without the question. The real group first: when the server cannot be reached, nothing has changed. */
    quit: () => once(async () => {
      if (!C.on) { say('You are not in a group.', 'warn'); return false; }
      const real = !!S.group;
      if (real && !await S.leave()) return false;
      const l = bots(); for (const p of l) G.leaveParty(p.id);
      if (!real) say(`You left the group.${l.length ? ` ${names(l.map(p => p.name))} went home.` : ''}`); else if (l.length) say(`${names(l.map(p => p.name))} went home.`);
      return true;
    }),
    lead: id => once(async () => {
      const m = C.get(id);
      if (!m || m.kind !== 'player') { say(m ? `${m.name} would rather follow.` : 'They are not in your group.', 'warn'); return false; }
      return S.lead(m);
    }),
  };
  return C;
}
