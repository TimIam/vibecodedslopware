// Invite-only races on the same public Supabase Realtime service as Mostly Sword.
// The host owns the roster and countdown. Each player simulates their own ski.
// These are friendly games, not a trusted leaderboard or an anti-cheat protocol.
const URL = 'https://dgpfngeqozrbwmjgnzuw.supabase.co';
const KEY = 'sb_publishable_IEQdSVT6rLr4hyEmQYuHmQ_lTPZruXC';
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const token = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => alphabet[b % 32]).join('');
const validId = id => typeof id === 'string' && /^[2-9A-HJ-NP-Z]{12}$/.test(id);
const clean = name => typeof name === 'string' && name.replace(/[^a-zA-Z0-9 ._'-]/g, '').trim().slice(0, 14) || 'Rider';
const track = n => Number.isInteger(n) && n >= 0 && n < 10;
const now = () => performance.now();

export async function connect({ code = '', name, onLobby, onStart, onState, onClose }) {
  code = code.trim().toUpperCase();
  const isHost = !code;
  if (isHost) code = token(6);
  if (!/^[2-9A-HJ-NP-Z]{6}$/.test(code)) throw new Error('Check the six-character room code.');

  // Load only for online play. Use the root path even on archived game builds.
  const { createClient } = await import('/mostly-sword/vendor/realtime.js');
  const client = createClient(URL, KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 35 } }
  });
  const channel = client.channel('waverace:v2:' + code, { config: { broadcast: { self: false } } });
  const id = token(12);
  let players = isHost ? [{ id, name: clean(name) }] : [];
  let closed = false, online = false, ready = false, since = now(), pingAt = 0, latency = 0;
  let heat = 0, racing = false, seq = 0;
  const lastSeen = new Map(), received = new Map();
  const roster = () => players.map(({ id, name }) => ({ id, name }));
  const seated = rider => players.some(p => p.id === rider);
  let accept, reject;
  const joined = new Promise((yes, no) => { accept = yes; reject = no; });

  function post(type, fields) {
    if (closed || !online) return;
    channel.send({ type: 'broadcast', event: 'race', payload: { id, type, ...fields } }).catch(() => {});
  }

  function leave(reason) {
    if (closed) return;
    if (ready) post('bye');
    closed = true;
    clearInterval(timer);
    globalThis.removeEventListener?.('pagehide', hide);
    client.removeChannel(channel).finally(() => client.realtime.disconnect()).catch(() => {});
    if (!ready) reject(new Error(reason));
    else if (reason) onClose?.(reason);
  }
  function hide() { leave('Room closed.'); }

  function launch(trackIndex, delay, mode, seed) {
    racing = true;
    received.clear();
    onStart?.({ players: roster(), trackIndex, delay, mode, seed });
  }

  const room = {
    code, id, isHost,
    start(trackIndex, mode=1) {
      if (closed || !isHost || players.length < 2 || !track(trackIndex)) return false;
      const seed=crypto.getRandomValues(new Uint32Array(1))[0];
      post('start', { heat: ++heat, trackIndex, mode, seed });
      launch(trackIndex, 3500, mode, seed);
      return true;
    },
    send(state) {
      if (racing && players.length > 1) post('frame', { heat, seq: ++seq, state });
    },
    leave() { leave(); }
  };

  function updateLobby() {
    if (isHost && players.length > 1) post('lobby', { players });
    if (!ready) {
      ready = true;
      accept(room);
    }
    onLobby?.(roster());
  }

  function remove(peer) {
    players = players.filter(p => p.id !== peer);
    lastSeen.delete(peer);
    if (players.length === 1) racing = false;
    updateLobby();
  }

  function receive(m) {
    if (closed || !validId(m?.id) || m.id === id || (m.to && m.to !== id)) return;
    const peer = m.id;
    const time = now();
    if (isHost && m.type === 'join') {
      if (!seated(peer)) {
        if (racing || players.length >= 4) return post(racing ? 'busy' : 'full', { to: peer });
        players.push({ id: peer, name: clean(m.name) });
        lastSeen.set(peer, time);
        updateLobby();
      } else post('lobby', { players, to: peer });
      return;
    }
    if (!isHost && (!ready || peer === players[0].id)) {
      if (!ready && m.to === id && m.type === 'busy') return leave('This race has already started.');
      if (!ready && m.to === id && m.type === 'full') return leave('All four seats are taken.');
      if (m.type === 'lobby') {
        const list = m.players;
        if (!Array.isArray(list) || list.length < 2 || list.length > 4 || list[0]?.id !== peer ||
            !list.every(p => validId(p?.id)) || new Set(list.map(p => p.id)).size !== list.length) return;
        if (!list.some(p => p.id === id)) {
          if (ready) leave('You lost your place in the room.');
          return;
        }
        if (!ready) latency = (time - pingAt) / 2;
        lastSeen.set(peer, time);
        players = list.map(p => ({ id: p.id, name: clean(p.name) }));
        updateLobby();
        return;
      }
    }
    if (!ready || !seated(peer)) return;
    lastSeen.set(peer, time);
    if (isHost) {
      if (m.type === 'bye') return remove(peer);
      if (m.type === 'ping') return post('pong', { to: peer, sent: m.sent });
    } else if (peer === players[0].id) {
      if (m.type === 'bye') return leave('The host closed the room.');
      // Half the round trip approximates the start packet's transit time.
      // Both clocks remain monotonic even when players' wall clocks disagree.
      if (m.type === 'pong' && m.sent === pingAt) latency = (time - pingAt) / 2;
      if (m.type === 'start' && Number.isSafeInteger(m.heat) && m.heat > heat && track(m.trackIndex) && [0,1,2].includes(m.mode) && Number.isInteger(m.seed)) {
        heat = m.heat;
        return launch(m.trackIndex, 3500 - Math.min(500, latency), m.mode, m.seed);
      }
    }
    if (m.type === 'frame' && racing && m.heat === heat && Number.isSafeInteger(m.seq) &&
        m.seq > (received.get(peer) ?? 0) && m.state && typeof m.state === 'object') {
      received.set(peer, m.seq);
      onState?.(peer, m.state);
    }
  }

  function ping() {
    pingAt = now();
    if (!ready) post('join', { name: clean(name) });
    else post('ping', { sent: pingAt, to: players[0].id });
  }
  const timer = setInterval(() => {
    const time = now();
    if (!online) {
      if (time - since > 12000) leave('Could not reach the room server.');
      return;
    }
    if (!ready && time - since > 8000) return leave('No host answered. Check your room code.');
    if (!isHost && time - pingAt > (ready ? 2000 : 900)) ping();
    for (const [peer, seen] of lastSeen) {
      if (time - seen < 12000) continue;
      if (isHost) remove(peer);
      else if (peer === players[0].id) return leave('The host disconnected.');
    }
  }, 300);
  globalThis.addEventListener?.('pagehide', hide);
  channel.on('broadcast', { event: 'race' }, ({ payload }) => receive(payload));
  channel.subscribe(status => {
    if (closed) return;
    if (status === 'SUBSCRIBED') {
      online = true;
      since = now();
      if (isHost) updateLobby();
      else ping();
    } else if (['CLOSED', 'TIMED_OUT', 'CHANNEL_ERROR'].includes(status)) {
      online = false;
      leave('Room connection lost. Please reconnect.');
    }
  });
  return joined;
}
