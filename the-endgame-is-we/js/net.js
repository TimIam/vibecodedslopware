// The Endgame is We: finding each other. (Puck Around & Find Out's rooms, with room for two and a second line for
// sending a whole world across.) Supabase Realtime says who is in the room and carries the handshake; the game itself
// runs over a direct WebRTC line between the two of you, or through the same relay, slower, when no direct line can be
// opened. Nothing is stored anywhere. The host is whoever has been in the room longest.
const SUPABASE_URL = 'https://dgpfngeqozrbwmjgnzuw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IEQdSVT6rLr4hyEmQYuHmQ_lTPZruXC';
const LIBS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm', 'https://esm.sh/@supabase/supabase-js@2.45.4?bundle'];
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

// Invite codes: five characters, none that read alike (no I, L, O, 0 or 1).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(n => ALPHABET[n % ALPHABET.length]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const cleanName = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 .!?'-]/g, '').trim().slice(0, 26);

let clientP = null;
async function loadLib() {
  let err = null;
  for (const u of LIBS) { try { return await import(u); } catch (e) { err = e; console.warn('could not load', u, e); } }
  throw Object.assign(new Error('Could not download the multiplayer library. An ad blocker or firewall may be in the way.'), { cause: err });
}
export const getClient = () => clientP || (clientP = loadLib()
  .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 40 }, timeout: 20000 } }))
  .catch(e => { clientP = null; throw e; }));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// The relay for players who cannot reach each other directly. Without it (local dev, or the keys
// unset) direct connections still work for most home networks.
let iceP = null;
const getIce = () => iceP || (iceP = Promise.race([
  fetch('/api/turn').then(r => (r.ok ? r.json() : null)).then(j => STUN.concat(j && Array.isArray(j.iceServers) ? j.iceServers : [])).catch(() => STUN),
  sleep(2500).then(() => STUN),
]));

export async function openRoom(code, name, pub) {
  const client = await getClient();
  const me = 'p' + Math.random().toString(36).slice(2, 10);
  const ch = client.channel('egwe:' + code.toLowerCase(), { config: { presence: { key: me, enabled: true }, broadcast: { self: false } } });
  const cbs = {};
  const on = (k, f) => { (cbs[k] || (cbs[k] = [])).push(f); };
  const emit = (k, ...a) => { for (const f of cbs[k] || []) { try { f(...a); } catch (e) { console.error(e); } } };
  const members = new Map(), links = new Map(), retried = new Set(), relayAt = {};
  let hostId = null, left = false, tracked = false;

  const send = (k, d, to) => { if (!left) ch.send({ type: 'broadcast', event: 'm', payload: { k, f: me, to, d } }).catch(() => {}); };
  const relay = (key, gap, k, d, to) => { const now = performance.now(); if (now - (relayAt[key] || 0) < gap) return; relayAt[key] = now; send(k, d, to); };
  const direct = (id, str) => { const l = links.get(id); if (!l || !l.open || l.dc.bufferedAmount > 60000) return false; try { l.dc.send(str); return true; } catch (e) { return false; } };
  // Quick, loss-tolerant messages: the direct line when there is one, otherwise the relay at a gentler rate.
  const fast = (k, d, to) => { if (!direct(to, JSON.stringify({ k, d }))) relay(k + to, 66, k, d, to); };
  const fastAll = (k, d) => {
    const str = JSON.stringify({ k, d });
    const need = [];
    for (const id of members.keys()) if (id !== me && !direct(id, str)) need.push(id);
    if (need.length === 1) relay(k, 85, k, d, need[0]);
    else if (need.length > 1) relay(k, 85, k, d);
  };

  // Something large that must arrive whole (a world): in pieces, down the reliable line if there is one, else the relay.
  const parts = new Map(); let bigN = 0;
  async function big(k, d, to) {
    const str = JSON.stringify({ k, d }), l = links.get(to), n = ++bigN, dc = l && l.open && l.rc && l.rc.readyState === 'open' ? l.rc : null, size = dc ? 14000 : 60000, of = Math.ceil(str.length / size);
    for (let i = 0; i < of && !left; i++) {
      const s = str.slice(i * size, (i + 1) * size);
      if (dc) { while (dc.bufferedAmount > 400000) await sleep(20); try { dc.send(JSON.stringify({ k: '~', n, i, of, s })); } catch (e) { return; } }
      else { ch.send({ type: 'broadcast', event: 'm', payload: { k: '~', f: me, to, n, i, of, s } }).catch(() => {}); await sleep(60); }
    }
  }
  function piece(m) {
    if (!Number.isInteger(m.of) || m.of < 1 || m.of > 400 || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.of || typeof m.s !== 'string') return;
    const id = m.f; let p = parts.get(id);
    if (!p || p.n !== m.n || p.of !== m.of) { if (p && m.n < p.n) return; parts.set(id, p = { n: m.n, of: m.of, got: 0, a: [] }); }
    if (p.a[m.i] != null) return;
    p.a[m.i] = m.s;
    if (++p.got === p.of) { parts.delete(id); try { const w = JSON.parse(p.a.join('')); handle({ k: w.k, d: w.d, f: id, to: me }, true); } catch (e) { console.warn('pieces', e); } }
  }

  function handle(m, fromDirect = false) {
    if (!m || typeof m.k !== 'string' || (m.to && m.to !== me)) return;
    if (m.k === 'rtc') return onRtc(m.f, m.d);
    if (m.k === '~') return piece(m);
    if (!fromDirect && (m.k === 'fr' || m.k === 'in') && links.get(m.f)?.open) return;
    emit('msg', m.k, m.d, m.f);
  }
  ch.on('broadcast', { event: 'm' }, ({ payload }) => handle(payload, false));

  // ---- direct lines: every guest calls the host
  function closeLink(id) {
    const l = links.get(id);
    if (!l) return;
    links.delete(id); l.open = false; clearTimeout(l.timer);
    try { l.dc && l.dc.close(); } catch (e) {}
    try { l.pc.close(); } catch (e) {}
    emit('link', id, false);
  }
  async function makeLink(id, caller) {
    if (typeof RTCPeerConnection !== 'function') return null;      // no WebRTC here: the relay carries everything
    const l = { id, pc: null, dc: null, open: false, queue: [], tries: 0, timer: 0 };
    links.set(id, l);
    const ice = await getIce();
    if (left || links.get(id) !== l) return null;
    const pc = l.pc = new RTCPeerConnection({ iceServers: ice });
    pc.onicecandidate = e => { if (e.candidate) send('rtc', { ice: e.candidate.toJSON() }, id); };
    const wireBig = rc => { l.rc = rc; rc.onmessage = e => { try { const m = JSON.parse(e.data); m.f = id; m.to = me; handle(m, true); } catch (err) {} }; };
    const wire = dc => {
      l.dc = dc;
      dc.onopen = () => { l.open = true; clearTimeout(l.timer); emit('link', id, true); };
      dc.onclose = () => { if (l.open) { l.open = false; emit('link', id, false); } };
      dc.onmessage = e => { try { const m = JSON.parse(e.data); m.f = id; m.to = me; handle(m, true); } catch (err) {} };
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState !== 'failed' || links.get(id) !== l) return;
      closeLink(id);
      if (caller && !left && hostId === id) setTimeout(() => { if (!left && hostId === id && !links.has(id) && members.has(id)) makeLink(id, true); }, 1500);
    };
    if (caller) {
      wire(pc.createDataChannel('g', { ordered: false, maxRetransmits: 0 })); wireBig(pc.createDataChannel('big'));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      send('rtc', { sdp: pc.localDescription.toJSON() }, id);
      // no answer or no route: try once more from scratch, then leave it to the relay
      l.timer = setTimeout(() => { if (!l.open && links.get(id) === l) { closeLink(id); if (!left && hostId === id && members.has(id) && !retried.has(id)) { retried.add(id); makeLink(id, true); } } }, 12000);
    } else pc.ondatachannel = e => e.channel.label === 'big' ? wireBig(e.channel) : wire(e.channel);
    return l;
  }
  async function onRtc(from, d) {
    if (!d || left) return;
    try {
      let l = links.get(from);
      if (d.sdp && d.sdp.type === 'offer') {
        if (hostId !== me) return;
        if (l) closeLink(from);
        l = await makeLink(from, false);
        if (!l) return;
        await l.pc.setRemoteDescription(d.sdp);
        const ans = await l.pc.createAnswer();
        await l.pc.setLocalDescription(ans);
        send('rtc', { sdp: l.pc.localDescription.toJSON() }, from);
        for (const c of l.queue.splice(0)) await l.pc.addIceCandidate(c).catch(() => {});
      } else if (d.sdp && l && l.pc) {
        await l.pc.setRemoteDescription(d.sdp);
        for (const c of l.queue.splice(0)) await l.pc.addIceCandidate(c).catch(() => {});
      } else if (d.ice && l) {
        if (l.pc && l.pc.remoteDescription) await l.pc.addIceCandidate(d.ice).catch(() => {}); else l.queue.push(d.ice);
      }
    } catch (e) { console.warn('rtc', e); }
  }

  // ---- who is here
  function sync() {
    const state = ch.presenceState();
    members.clear();
    for (const [key, metas] of Object.entries(state)) {
      const m = metas[metas.length - 1];
      if (m && Number.isFinite(m.jt)) members.set(key, { id: key, nm: cleanName(m.nm) || 'THE BOSS', jt: m.jt, pb: typeof m.pb === 'string' && /^[0-9a-f-]{36}$/.test(m.pb) ? m.pb : null });
    }
    if (!tracked || !members.has(me)) return;      // not on the roll ourselves yet
    const first = [...members.values()].sort((a, b) => a.jt - b.jt || (a.id < b.id ? -1 : 1))[0];
    if (first.id !== hostId) { hostId = first.id; retried.clear(); for (const id of [...links.keys()]) closeLink(id); emit('host', hostId); }
    for (const id of [...links.keys()]) if (!members.has(id)) closeLink(id);
    if (hostId !== me && !links.has(hostId)) makeLink(hostId, true).catch(e => { console.warn('direct link', e); closeLink(hostId); });
    emit('members');
  }
  let firstSync = null; const synced = new Promise(r => { firstSync = r; });
  ch.on('presence', { event: 'sync' }, () => { firstSync(); sync(); });

  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('Could not reach the room server. Check your connection and try again.')), 20000);
    ch.subscribe((s, err) => {
      if (s === 'SUBSCRIBED') { clearTimeout(t); res(); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { if (tracked) emit('down'); else { clearTimeout(t); rej(new Error('The room server said no' + (err ? ': ' + err.message : '') + '.')); } }
      else if (s === 'CLOSED' && tracked && !left) emit('down');
    });
  });
  // Join time decides who hosts. Clocks differ between computers, so never claim to be earlier than
  // anyone already here.
  await Promise.race([synced, sleep(1500)]);
  let jt = Date.now();
  for (const metas of Object.values(ch.presenceState())) for (const m of metas) if (Number.isFinite(m.jt) && m.jt >= jt) jt = m.jt + 1;
  tracked = true;
  await ch.track({ nm: cleanName(name) || 'THE BOSS', jt, pb: pub || null });
  sync();

  return {
    me, code, members, on, send, fast, fastAll, big,
    get hostId() { return hostId; },
    get isHost() { return hostId === me; },
    linked: id => !!(links.get(id) && links.get(id).open),
    async leave() {
      if (left) return;
      left = true;
      for (const id of [...links.keys()]) closeLink(id);
      try { await ch.untrack(); } catch (e) {}
      try { await client.removeChannel(ch); } catch (e) {}
    },
  };
}

// Matchmaking: everyone looking for a game sits in one presence channel. Sorted by arrival, players
// pair off first with second, third with fourth. The earlier of a pair picks a room code and invites
// the other; once the other says yes, both leave the queue and meet in that room.
export async function openQueue(onMatch, onCount) {
  const client = await getClient();
  const me = 'q' + Math.random().toString(36).slice(2, 10);
  const ch = client.channel('egwe-queue', { config: { presence: { key: me, enabled: true }, broadcast: { self: false } } });
  let left = false, done = false, jt = 0, pending = null, timer = 0;
  const say = m => { if (!left) ch.send({ type: 'broadcast', event: 'q', payload: { ...m, f: me } }).catch(() => {}); };
  const leave = async () => { if (left) return; left = true; clearInterval(timer); try { await ch.untrack(); } catch (e) {} try { await client.removeChannel(ch); } catch (e) {} };
  const finish = code => { done = true; leave(); onMatch(code); };
  function pair() {
    if (done || left || !jt) return;
    const list = Object.entries(ch.presenceState()).map(([id, metas]) => ({ id, jt: (metas[metas.length - 1] || {}).jt })).filter(m => Number.isFinite(m.jt))
      .sort((a, b) => a.jt - b.jt || (a.id < b.id ? -1 : 1));
    const i = list.findIndex(m => m.id === me);
    if (i < 0) return;
    if (onCount) onCount(list.length);
    const other = i % 2 === 0 ? list[i + 1] : null;
    if (!other) return;
    const now = performance.now();
    if (!pending || pending.to !== other.id || now - pending.at > 6000) pending = { to: other.id, code: newCode(), at: now };
    say({ k: 'inv', to: other.id, code: pending.code });
  }
  ch.on('presence', { event: 'sync' }, pair);
  ch.on('broadcast', { event: 'q' }, ({ payload: m }) => {
    if (!m || m.to !== me || done || left || typeof m.code !== 'string') return;
    if (m.k === 'inv') { say({ k: 'ok', to: m.f, code: m.code }); finish(cleanCode(m.code)); }
    else if (m.k === 'ok' && pending && m.code === pending.code) finish(pending.code);
  });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('Could not reach the matchmaking server. Check your connection and try again.')), 20000);
    ch.subscribe(s => { if (s === 'SUBSCRIBED') { clearTimeout(t); res(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); rej(new Error('The matchmaking server said no.')); } });
  });
  await sleep(600);
  jt = Date.now();
  for (const metas of Object.values(ch.presenceState())) for (const m of metas) if (Number.isFinite(m.jt) && m.jt >= jt) jt = m.jt + 1;
  await ch.track({ jt });
  timer = setInterval(pair, 1500);
  return { leave };
}
