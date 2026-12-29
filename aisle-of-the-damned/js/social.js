// Aisle of the Damned: playing together. Groups of real players, whispers, party and syndicate chat, friends, the
// ignore list and syndicates (player organisations). The server owns all of it (20261222190000_aotd_social.sql); this
// module keeps a copy, puts the group into G.party and says what changed. No DOM: the window, the invite cards and the
// player menu are js/ui-social.js, the commands js/ui-chat.js.
//
// The copy comes from one read, my_social: on joining, every POLL seconds, and whenever the server says "sync" on this
// character's private topic. Whispers, party and syndicate lines arrive on that topic too, already signed by the server.
// Group members tell each other their health on the group's topic once a second (only for the frames: nothing trusts it).
//
// Computer companions share the six places with real members. They fight on this client only, and out in the fields a real
// member's monsters are their own. In a dungeon the group fights together: js/dungeon-share.js, over the group's channel.
export const GROUP = 6, POLL = 45, FRESH = 20;      // FRESH: seconds without a word before a member counts as away
export const RANKS = ['Associate', 'Partner', 'Chair'];
const EMPTY = () => ({ group: null, invites: [], friends: [], ignored: [], syndicate: null, offers: [], cost: 100 });
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);

// "/w Two Words hello": a name may hold spaces, so the longest known name at the front wins, else the first word.
// Quotes always work: /w "Two Words" hello. Returns [name, rest].
export function splitName(text, known = []) {
  text = String(text || '').trim();
  const q = /^"([^"]+)"\s*([\s\S]*)$/.exec(text); if (q) return [q[1].trim(), q[2]];
  const low = text.toLowerCase();
  const hit = known.filter(n => low === n.toLowerCase() || low.startsWith(n.toLowerCase() + ' ')).sort((a, b) => b.length - a.length)[0];
  if (hit) return [hit, text.slice(hit.length).trim()];
  const m = /^(\S*)\s*([\s\S]*)$/.exec(text); return [m[1], m[2]];
}
// me, then the real members in the order they joined, then as many companions as still fit
export function mergeParty(party, group, myId, vitals = new Map()) {
  const self = party.find(p => p.me), real = (group?.members || []).filter(m => m.id !== myId)
    .map(m => ({ id: m.id, name: m.name, cls: m.class, race: m.race, level: vitals.get(m.id)?.level || m.level, real: true, online: m.online, zone: m.zone, leader: group.leader_id === m.id }));
  const bots = party.filter(p => !p.me && !p.real);
  return { party: [self, ...real, ...bots].filter(Boolean).slice(0, GROUP), left: bots.slice(Math.max(0, GROUP - 1 - real.length)) };
}
// What to tell the player about the difference between two answers of my_social. was null: they just arrived.
// gone: who was said to be going, and who sends them: member id -> { by: id } (by themselves: they leave; see 'bye' below).
// The server only says that the group changed, so without a word it is "left".
export function news(was, now, myId, gone = new Map()) {
  const out = [], say = (msg, kind = 'party') => out.push([msg, kind]);
  const others = g => (g?.members || []).filter(m => m.id !== myId), ids = l => new Set(l.map(x => x.id));
  const a = others(was?.group), b = others(now.group), A = ids(a), B = ids(b);
  if (!was) { if (b.length) say(`You are in a group with ${list(b.map(m => m.name))}.`); }
  else if (a.length && !b.length) {
    const nameOf = id => was.group.members.find(m => m.id === id)?.name || 'The leader', me = gone.get(myId), other = a.length === 1 && gone.get(a[0].id);
    if (me) say(me.by === myId ? 'You left the group.' : `${nameOf(me.by)} removed you from the group.`, me.by === myId ? 'party' : 'removed');
    else if (other) say(other.by === myId ? `You removed ${a[0].name} from your group.` : `${a[0].name} left your group.`);
    else say(a.length > 1 ? 'You are no longer in the group.' : 'Your group has broken up.');
  } else if (a.length && was.group.id !== now.group.id) say(`You joined a group with ${list(b.map(m => m.name))}.`);
  else {
    if (!a.length && b.length > 1) say(`You joined a group with ${list(b.map(m => m.name))}.`);
    else for (const m of b) if (!A.has(m.id)) say(`${m.name} joined your group.`);
    for (const m of a) if (!B.has(m.id)) {
      const g = gone.get(m.id), by = g && g.by !== m.id && (g.by === myId ? 'You' : was.group.members.find(p => p.id === g.by)?.name);
      say(by ? `${by} removed ${m.name} from your group.` : `${m.name} left your group.`);
    }
    if (a.length && was.group.leader_id !== now.group.leader_id) say(now.group.leader_id === myId ? 'You lead the group now.' : `${b.find(m => m.id === now.group.leader_id)?.name || 'Somebody else'} leads the group now.`);
  }
  const s = was?.syndicate, t = now.syndicate;
  if (!was) { if (t?.notice) say(`<${t.tag}> ${t.notice}`, 'syndicate'); }
  else if (s && !t) say(`You are no longer in ${s.name}.`, 'syndicate');
  else if (t && s?.id !== t.id) say(`You are now in ${t.name}.${t.notice ? ` Notice: ${t.notice}` : ''}`, 'syndicate');
  else if (t) {
    const S = new Map(s.members.map(m => [m.id, m])), T = ids(t.members);
    for (const m of t.members) if (!S.has(m.id)) say(`${m.name} joined ${t.name}.`, 'syndicate');
    for (const m of s.members) if (!T.has(m.id)) say(`${m.name} left ${t.name}.`, 'syndicate');
    for (const m of t.members) if (S.has(m.id) && S.get(m.id).rank !== m.rank) say(m.id === myId ? `You are now ${RANKS[m.rank]} of ${t.name}.` : `${m.name} is now ${RANKS[m.rank]}.`, 'syndicate');
    if (s.notice !== t.notice && t.notice) say(`Notice: ${t.notice}`, 'syndicate');
  }
  return out;
}

export function createSocial(G, Net, { onChat = () => { }, now = () => Date.now(), every = (f, ms) => setInterval(f, ms) } = {}) {
  let d = EMPTY(), loaded = false, mine = null, groupCh = null, groupId = null, timers = [], busy = null, again = false, lastPoll = 0, who = null, queued = 0, told = 0, grown;
  const vitals = new Map(), here = new Map(), subs = new Set(), gone = new Map();
  const say = (m, k = 'sys') => G.say(m, k), changed = () => { S.rev++; for (const f of subs) f(); };
  const me = () => Net.selfId();
  const S = {
    rev: 0, removed: null, get channel() { return groupCh; }, get data() { return d; }, get live() { return !!Net.canSocial?.(); }, get loaded() { return loaded; },
    get group() { return d.group; }, get syndicate() { return d.syndicate; }, me,
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    // ---------------------------------------------------------------- the copy
    start() {
      S.stop();
      if (!S.live) return;
      who = me();
      try { mine = Net.openMyChannel(); mine?.on('social', hear); } catch (e) { console.warn('[aotd] private channel:', e?.message || e); }
      timers = [every(S.tick, 1000)];
      return S.refresh();
    },
    stop() { for (const t of timers) clearInterval(t); timers = []; mine?.close(); mine = null; closeGroup(); d = EMPTY(); loaded = false; vitals.clear(); here.clear(); },
    // One read at a time; a wish for another while it is under way is granted once, after it.
    refresh() {
      if (!S.live) return Promise.resolve(false);
      if (busy) { again = true; return busy; }
      lastPoll = now();
      const asked = who;
      busy = Net.social('mySocial').then(r => { if (r.ok && r.data && asked === who) take(r.data); return r.ok; }).finally(() => { busy = null; if (again) { again = false; S.refresh(); } });
      return busy;
    },
    tick() {
      if (!S.live || who !== me()) return;
      if (now() - lastPoll > POLL * 1000) S.refresh();
      const h = G.hero;
      if (groupCh && h) groupCh.send('vit', { hp: Math.max(0, Math.round(h.hp)), max: Math.round(h.maxHp), l: G.char.level, a: zone(), x: Math.round(h.x), z: Math.round(h.z), ...(h.res ? { r: Math.round(h.res.cur), rm: Math.round(h.res.max) } : {}), ...(h.alive === false || h.ghost || G.char.ghost ? { d: 1 } : {}), ...(now() - told >= 5000 && (told = now()) && (grown = G.growth?.tell()) ? { g: grown } : {}) });      // g: what the agents near us have earned (js/growth.js)
      G.waypoints?.beat();
      // invites run out by themselves
      const n = d.invites.length + d.offers.length;
      d.invites = d.invites.filter(i => i.until > now()); d.offers = d.offers.filter(i => i.until > now());
      if (d.invites.length + d.offers.length !== n) changed();
      greet();
    },
    // ---------------------------------------------------------------- who is who
    known() { return [...new Set([...Net.players?.() || [], ...d.friends, ...d.ignored, ...(d.syndicate?.members || []), ...(d.group?.members || [])].map(p => p.name))]; },
    find(name) {
      const low = String(name || '').trim().toLowerCase();
      const p = [...Net.players?.() || [], ...(d.group?.members || []), ...(d.syndicate?.members || []), ...d.friends, ...d.ignored].find(p => p.name.toLowerCase() === low && p.id !== me());
      return p ? { id: p.id, name: p.name, cls: p.cls || p.class, level: p.level, race: p.race, ...(p.agent ? { agent: true } : {}) } : null;
    },
    online: p => Net.isHere?.(p.id) || !!p.online,
    members: () => (d.group?.members || []).filter(m => m.id !== me()),
    inGroup: id => S.members().some(m => m.id === id),
    leads: () => !d.group || d.group.leader_id === me() || !S.online(d.group.members.find(m => m.id === d.group.leader_id) || {}),
    rank: () => d.syndicate?.members.find(m => m.id === me())?.rank ?? -1,
    isFriend: id => d.friends.some(f => f.id === id), ignores: id => d.ignored.some(f => f.id === id) || !!G.agents?.muted(id),
    // a line that came to you alone and not over the network: an agent's (js/agents-play.js)
    heard: m => onChat(m),
    // a member for the party frames
    frame(m) {
      const v = vitals.get(m.id), old = !v || now() - v.t > FRESH * 1000;
      return { id: m.id, name: m.name, cls: m.class, level: v?.level || m.level, hp: old ? 1 : v.hp, max: old ? 1 : v.max, away: old, online: S.online(m), zone: v?.zone || m.zone, x: old ? null : v.x, z: old ? null : v.z, leader: d.group?.leader_id === m.id,
        dead: !old && (v.dead || v.hp <= 0), res: old ? null : v.res, resMax: old ? null : v.resMax };
    },
    // ---------------------------------------------------------------- doing things. Each says why when it cannot.
    async invite(p) {
      if (p.agent) return G.agents.invite(p);
      if (S.inGroup(p.id)) { say(`${p.name} is already in your group.`, 'warn'); return false; }
      if (S.members().length >= GROUP - 1) { say(`A group holds ${GROUP}.`, 'warn'); return false; }
      const r = await act('inviteToGroup', p.id);
      if (r) { say(`You invited ${p.name} to your group.`); await S.refresh(); }
      return !!r;
    },
    async answer(inv, yes) {
      d.invites = d.invites.filter(i => i !== inv); d.offers = d.offers.filter(i => i !== inv); changed();
      const r = inv.group_id ? await act(yes ? 'acceptInvite' : 'declineInvite', inv.group_id) : await act('syndicateAnswer', inv.syndicate_id, !!yes);
      await S.refresh(); return !!r;
    },
    async leave() { const undo = bye(me()), r = await act('leaveGroup'); if (!r) undo(); await S.refresh(); return !!r || !S.group; },
    async kick(p) { if (!p?.id || p.id === me()) return false; const undo = bye(p.id), r = await act('leaveGroup', p.id); if (!r) undo(); await S.refresh(); return !!r; },      // (no id would mean yourself)
    async lead(p) { const r = await act('passLead', p.id); await S.refresh(); return !!r; },
    async contact(name, kind) {
      const a = S.find(name); if (a?.agent) {      // agents are not in the server's books: ignoring one is for this visit, and friends they cannot be
        if (kind === 'friend') { say(`${a.name} is an agent, a computer player: they cannot be on your friends list.`, 'warn'); return false; }
        G.agents.mute(a.id, kind === 'ignore'); say(kind === 'ignore' ? `You are ignoring ${a.name}.` : `You hear ${a.name} again.`); changed(); return true;
      }
      const r = await act('setContact', name, kind); if (!r) return false;
      say(kind === 'friend' ? `${r.name} is on your friends list.` : kind === 'ignore' ? `You are ignoring ${r.name}. You will not see what they say, and they cannot whisper or invite you.` : `${r.name} is off your list.`);
      await S.refresh(); return true;
    },
    // whisper | party | syndicate. Returns the line as the server took it, or null.
    async send(chan, text, to = null) {
      const agent = chan === 'whisper' && G.agents?.whisper(to, text); if (agent) return { to: agent, text };
      return act('sendChat', chan, text, to);
    },
    found: (name, tag) => withGold('foundSyndicate', name, tag),
    async recruit(p) { if (p.agent) { say(`${p.name} is an agent, a computer player: a syndicate is for people.`, 'warn'); return false; } const r = await act('syndicateInvite', p.id); if (r) say(`You invited ${p.name} to ${d.syndicate?.name || 'your syndicate'}.`, 'syndicate'); return !!r; },
    async setRank(p, rank) { const r = await act('syndicateRank', p.id, rank); await S.refresh(); return !!r; },
    async notice(text) { const r = await act('syndicateNotice', text); await S.refresh(); return !!r; },
    async bank(amount) { const r = await withGold('syndicateBank', amount); if (r) say(amount > 0 ? `You paid ${amount}g into the treasury.` : `You took ${-amount}g out of the treasury.`, 'gold'); return !!r; },
    async quit(p = null) { const r = await withGold('syndicateLeave', p?.id ?? null); if (r?.paid) say(`${r.paid}g from the treasury came to you.`, 'gold'); return !!r; },
  };
  const zone = () => (G.mode === 'field' ? G.zoneId : G.mode);
  // Who goes, said to the group just before the server is asked: only so that everybody reads "Ann removed Bob" and not
  // "Bob left". It changes nothing by itself, and counts only when the server's next answer is without them.
  function bye(id) { const was = gone.get(id); gone.set(id, { by: me(), t: now() }); groupCh?.send('bye', { id }); return () => { if (was) gone.set(id, was); else gone.delete(id); }; }
  async function act(fn, ...args) {
    if (!S.live) { say('You are playing offline. That needs the live server.', 'warn'); return null; }
    const r = await Net.social(fn, ...args);
    if (r.ok) return r.data ?? {};
    const m = String(r.error || 'The server did not answer.'); say(m[0].toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.'), 'warn');
    return null;
  }
  // The purse is the server's: hand in what was earned first, and read it back after.
  async function withGold(fn, ...args) {
    if (S.live) await G.syncServer?.();
    const r = await act(fn, ...args);
    if (S.live) { await G.syncServer?.(); await S.refresh(); }
    return r;
  }
  function take(next) {
    const was = loaded ? d : null, until = i => ({ ...i, until: now() + i.left * 1000 });
    d = { ...EMPTY(), ...next, invites: (next.invites || []).map(until), offers: (next.offers || []).map(until) };
    if (d.group && d.group.members.length < 2) d.group = null;      // only an invite nobody has taken yet
    loaded = true;
    for (const [id, g] of gone) if (now() - g.t > 15000) gone.delete(id);
    for (const [m, k] of news(was, d, me(), gone)) { if (k === 'removed') S.removed = { text: m, at: now() }; say(m, k === 'removed' ? 'warn' : k); }
    { const still = new Set((d.group?.members || []).map(m => m.id)); for (const id of gone.keys()) if (!still.has(id)) gone.delete(id); }
    const keep = new Set(S.members().map(m => m.id)); for (const id of vitals.keys()) if (!keep.has(id)) vitals.delete(id);
    const r = mergeParty(G.party, d.group, me(), vitals);
    G.party = r.party;
    for (const p of r.left) { G.dropAlly?.(p.id); say(`${p.name} made room for a real player.`); }
    if (!d.group) closeGroup(); else if (groupId !== d.group.id) openGroup(d.group.id);
    changed();
  }
  function closeGroup() { groupCh?.close(); groupCh = groupId = null; vitals.clear(); }
  function openGroup(id) {
    closeGroup(); groupId = id;
    try {
      groupCh = Net.openGroupChannel(id);
      groupCh?.on('order', m => G.orders?.hear(m));      // marks and orders (js/orders.js)
      groupCh?.on('way', m => G.waypoints?.hear(m));      // waypoints on the local map (js/waypoints.js)
      groupCh?.on('vit', m => {
        if (!S.inGroup(m?.c) || ![m.hp, m.max, m.l].every(Number.isFinite) || m.max <= 0) return;
        vitals.set(m.c, { hp: Math.max(0, Math.min(m.hp, m.max)), max: m.max, level: Math.max(1, Math.min(25, m.l | 0)), zone: String(m.a || '').slice(0, 40), x: +m.x || 0, z: +m.z || 0, t: now(), dead: !!m.d,
          ...(Number.isFinite(m.r) && m.rm > 0 ? { res: Math.max(0, Math.min(m.r, m.rm)), resMax: m.rm } : { res: null, resMax: null }) });
        const p = G.party.find(p => p.id === m.c); if (p) p.level = vitals.get(m.c).level;
        if (m.g) G.growth?.heard(m.g, S.members().find(p => p.id === m.c).level);      // by the level the server says they are
      });
      groupCh?.on('bye', m => { if (S.inGroup(m?.c) && (m.id === m.c || m.c === d.group.leader_id || !S.online(d.group.members.find(p => p.id === d.group.leader_id) || {}))) gone.set(m.id, { by: m.c, t: now() }); });
    } catch (e) { console.warn('[aotd] group channel:', e?.message || e); }
  }
  // the private topic
  function hear(m) {
    if (m?.k === 'sync') { if (!queued) queued = setTimeout(() => { queued = 0; S.refresh(); }, 120); return; }
    if (m?.k === 'note') { say(String(m.m).slice(0, 200)); if (/declined/.test(m.m)) S.refresh(); return; }
    if (m?.k === 'trade') { G.trade?.hint(); return; }
    if (m?.k !== 'chat' || S.ignores(m.id)) return;
    onChat({ id: m.id, from: String(m.n || 'Somebody').slice(0, 16), text: String(m.m || '').slice(0, 200), chan: m.ch });
  }
  // friends and syndicate members coming and going, once they have been so for two looks in a row
  function greet() {
    if (!loaded) return;
    const seen = new Map([...d.syndicate?.members || [], ...d.friends].filter(p => p.id !== me()).map(p => [p.id, p]));
    for (const id of here.keys()) if (!seen.has(id)) here.delete(id);
    for (const [id, p] of seen) {
      const on = !!Net.isHere?.(id), h = here.get(id);
      if (!h) { here.set(id, { on, n: 0 }); continue; }
      if (h.on === on) { h.n = 0; continue; }
      if (++h.n < 3) continue;
      h.on = on; h.n = 0; p.online = on;
      say(`${p.name} ${on ? 'has come online' : 'has gone offline'}.`, S.isFriend(id) ? 'sys' : 'syndicate');
      changed();
    }
  }
  return S;
}
