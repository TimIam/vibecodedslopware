import { validInjuries } from './injuries.js';
import { CATCH } from './footwork.js';
import { createClient } from '../vendor/realtime.js';
import { packState, unpackState } from './packets.js';
import { openPeerLink } from './peer.js';
import { clamp, neutral } from './arena.js';

// This is the same public Realtime project used by the site's other multiplayer games.
const url = 'https://dgpfngeqozrbwmjgnzuw.supabase.co';
const key = 'sb_publishable_IEQdSVT6rLr4hyEmQYuHmQ_lTPZruXC';
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const makeCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => alphabet[b % alphabet.length]).join('');
export const validCode = (s) => /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(s);
function controls(data) {
  const result = neutral();
  for (const [k, limit] of [
    ['fwd', 1],
    ['side', 1],
    ['yaw', 1.75],
    ['offYaw', 1.75],
    ['offPitch', 1.25],
    ['pitch', 1.25]
  ]) {
    result[k] = Number.isFinite(data?.[k]) ? clamp(data[k], -limit, limit) : 0;
  }
  for (const k of ['guard', 'paired', 'short', 'offhand', 'thrust', 'run', 'crouch'])
    result[k] = data?.[k] === true;
  for (const k of ['leftId', 'rightId', 'swapId', 'boutId', 'clientTick'])
    result[k] = Number.isSafeInteger(data?.[k]) && data[k] > 0 ? data[k] : 0;
  result.jumpId = Number.isSafeInteger(data?.jumpId) && data.jumpId > 0 ? data.jumpId : 0;
  result.jumpPower = Number.isFinite(data?.jumpPower) ? clamp(data.jumpPower, 0, 1) : 0;
  return result;
}
function validGrip(a) {
  const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  return (
    a &&
    ['sleeve', 'forearm', 'wrist', 'gear'].includes(a.part) &&
    ['L', 'R'].includes(a.side) &&
    vector(a.from) &&
    vector(a.span) &&
    Number.isFinite(a.progress) &&
    a.progress >= 0 &&
    a.progress <= 1 &&
    Number.isFinite(a.t) &&
    a.t >= 0 &&
    a.t <= 1 &&
    vector(a.point) &&
    vector(a.offset) &&
    Number.isFinite(a.yaw) &&
    Number.isFinite(a.pitch) &&
    [-1, 0, 1, 2].includes(a.weapon)
  );
}
function isState(s) {
  const bounded = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  const item = (w) => Number.isInteger(w) && w >= 0 && w < 3;
  return (
    s?.solo === false &&
    Number.isSafeInteger(s.inputAck) &&
    s.inputAck >= 0 &&
    s.scouting === false &&
    Number.isSafeInteger(s.boutId) &&
    s.boutId > 0 &&
    [-1, 0, 1].includes(s.winner) &&
    Number.isInteger(s.round) &&
    bounded(s.round, 1, 3) &&
    Array.isArray(s.score) &&
    s.score.length === 2 &&
    s.score.every((v) => Number.isInteger(v) && bounded(v, 0, 2)) &&
    Array.isArray(s.p) &&
    s.p.length === 2 &&
    s.p.every(
      (p) =>
        p &&
        item(p.weapon) &&
        validInjuries(p) &&
        [p.right, p.left].every((w) => w === -1 || item(w)) &&
        [p.gripL, p.gripR, p.offhand, p.paired].every((flag) => typeof flag === 'boolean') &&
        ['L', 'R'].every((side) =>
          p['grip' + side] ? validGrip(p['grab' + side]) : p['grab' + side] === null
        ) &&
        (p.reaction === null ||
          (Number.isInteger(p.reaction?.region) &&
            bounded(p.reaction.region, 0, 5) &&
            bounded(p.reaction.age, 0, 0.7) &&
            bounded(p.reaction.strength, 0, 1) &&
            ['x', 'y', 'z', 'side', 'forward'].every((k) => bounded(p.reaction[k], -1.001, 1.001)))) &&
        Number.isInteger(p.armor) &&
        bounded(p.armor, 0, 2) &&
        bounded(p.catchTime, 0, CATCH) &&
        [-1, 1].includes(p.catchFoot) &&
        bounded(p.catchX, -1, 1) &&
        bounded(p.catchZ, -1, 1) &&
        [0, 1].includes(p.rollIntent) &&
        [-1, 1].includes(p.rollSide) &&
        Array.isArray(p.wounds) &&
        p.wounds.length === 6 &&
        p.wounds.every((w) => bounded(w, 0, 100)) &&
        [
          'x',
          'z',
          'face',
          'vx',
          'vz',
          'yaw',
          'pitch',
          'walk',
          'stun',
          'recoil',
          'down',
          'extension',
          'torso',
          'offYaw',
          'offPitch',
          'offTorso',
          'wy',
          'wp',
          'vy',
          'torsoSpeed',
          'offWY',
          'offWP',
          'offTorsoSpeed',
          'bind',
          'landing',
          'thrustTime',
          'fatigue',
          'cooldown',
          'recovery',
          'height',
          'bend'
        ].every((k) => Number.isFinite(p[k])) &&
        bounded(p.hp, 0, 100) &&
        bounded(p.balance, 0, 100)
    ) &&
    Array.isArray(s.loot) &&
    s.loot.length <= 4 &&
    s.loot.every((p) => p && (item(p.w) || p.w === -1) && bounded(p.x, -8, 8) && bounded(p.z, -8, 8)) &&
    (s.event === null ||
      (Number.isSafeInteger(s.event?.n) &&
        ['fall', 'hit', 'equip', 'clash'].includes(s.event.type) &&
        (!['fall', 'hit'].includes(s.event.type) ||
          (Number.isInteger(s.event.region) &&
            bounded(s.event.region, 0, 5) &&
            ['cut', 'impact', 'puncture'].includes(s.event.kind) &&
            ['plate', 'cloth'].includes(s.event.surface))) &&
        (s.event.normal === undefined ||
          (Array.isArray(s.event.normal) &&
            s.event.normal.length === 3 &&
            s.event.normal.every(Number.isFinite))) &&
        Array.isArray(s.event.pos) &&
        s.event.pos.length === 3 &&
        s.event.pos.every(Number.isFinite)))
  );
}
// Start the existing room socket while the player reads or enters the code.
function roomClient() {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 35 } }
  });
}
let warmClient;
export function warmLobby() {
  if (warmClient) return;
  warmClient = roomClient();
  warmClient.realtime.connect();
}
export function leaveLobby() {
  warmClient?.realtime.disconnect();
  warmClient = null;
}
export function openRoom(code, host, callbacks, armor = 1) {
  const validArmor = (value) => ([0, 1, 2].includes(value) ? value : 1);
  const client = warmClient || roomClient();
  warmClient = null;
  const channel = client.channel('mostly-sword:v10:' + code, { config: { broadcast: { self: false } } });
  const id = crypto.randomUUID();
  let peer = '',
    connected = false,
    closed = false,
    lastSeen = 0,
    since = performance.now();
  let sequence = 0,
    lastFrame = -1,
    link,
    pingAt = 0,
    rtt = null;
  function relay(packet) {
    if (connected && !closed)
      channel.send({ type: 'broadcast', event: 'duel', payload: packet }).catch(() => {});
  }
const round4 = (n) => Math.round(n * 10000) / 10000;
function compactInput(data) {
  if (!data || typeof data !== 'object') return data;
  return {
    ...data,
    fwd: round4(data.fwd || 0),
    side: round4(data.side || 0),
    yaw: round4(data.yaw || 0),
    offYaw: round4(data.offYaw || 0),
    offPitch: round4(data.offPitch || 0),
    pitch: round4(data.pitch || 0),
    jumpPower: round4(data.jumpPower || 0)
  };
}
  function send(type, value, to = peer) {
    if (closed) return;
    const payload = type === 'state' ? packState(value) : type === 'input' ? compactInput(value) : value;
    const packet = { id, to, type, value: payload, seq: ++sequence };
    if (
      peer &&
      ['input', 'state', 'ping', 'pong', 'bye'].includes(type) &&
      link?.write(packet) &&
      type !== 'bye'
    )
      return;
    relay(packet);
  }
  function close() {
    if (closed) return;
    send('bye');
    closed = true;
    clearInterval(timer);
    link?.close();
    client
      .removeChannel(channel)
      .finally(() => client.realtime.disconnect())
      .catch(() => {});
  }
  function fail(reason) {
    if (!closed) {
      close();
      callbacks.error(reason);
    }
  }
  function startLink() {
    if (closed || (link && !link.closed)) return;
    try {
      link = openPeerLink(
        !host,
        (data) => send('rtc', data),
        (packet) => receive({ ...packet, id: peer, to: id })
      );
    } catch {
      link = null;
    }
  }
  function receive(m) {
    if (closed || !m || typeof m.id !== 'string' || m.id === id || (m.to && m.to !== id)) return;
    if (host && m.type === 'knock') {
      if (peer && peer !== m.id) {
        send('full', null, m.id);
        return;
      }
      const fresh = !peer;
      peer = m.id;
      lastSeen = performance.now();
      send('seat', armor);
      if (fresh) {
        callbacks.start(validArmor(m.value));
      }
      return;
    }
    if (!host && !peer && m.type === 'full') {
      fail('That duel already has two fighters.');
      return;
    }
    if (!host && !peer && m.type === 'seat') {
      peer = m.id;
      lastSeen = performance.now();
      callbacks.start(validArmor(m.value));
      // Some browsers start a networking process the first time WebRTC is
      // used. Let the relay deliver the first playable frame before doing so.
      requestAnimationFrame(() => requestAnimationFrame(startLink));
      setTimeout(startLink, 1500);
      return;
    }
    if (!peer || m.id !== peer || m.to !== id) return;
    lastSeen = performance.now();
    if (m.type === 'rtc') {
      startLink();
      link?.signal(m.value);
      return;
    }
    if (m.type === 'bye') {
      fail('The other fighter left the room.');
      return;
    }
    if (m.type === 'ping') {
      send('pong', m.value);
      return;
    }
    if (m.type === 'pong' && m.value === pingAt) {
      rtt = Math.round(lastSeen - pingAt);
      return;
    }
    // Control traffic uses a separate ordering domain. A delayed relay ping
    // cannot invalidate a newer direct-path gameplay frame, or vice versa.
    if (!Number.isSafeInteger(m.seq) || m.seq <= lastFrame) return;
    if (host && m.type === 'input') {
      lastFrame = m.seq;
      callbacks.input(controls(m.value));
    }
    if (!host && m.type === 'state') {
      const state = unpackState(m.value);
      if (isState(state)) {
        lastFrame = m.seq;
        callbacks.state(state);
      }
    }
  }
  channel.on('broadcast', { event: 'duel' }, ({ payload }) => receive(payload));
  channel.subscribe((status) => {
    if (closed) return;
    if (status === 'SUBSCRIBED') {
      connected = true;
      since = performance.now();
      if (!peer) {
        callbacks.ready();
        if (!host) send('knock', armor, '');
      }
    } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
      connected = false;
      if (!link?.open) fail('Room connection lost. Open a new duel to reconnect.');
    }
  });
  const timer = setInterval(() => {
    const now = performance.now();
    if (peer) {
      link?.check(now);
      if (now - lastSeen > 15000) fail('The other fighter disconnected.');
      else if (now - pingAt >= 1000) {
        pingAt = now;
        send('ping', now);
      }
    } else if (!connected && now - since > 16000) fail('Could not reach the room server.');
    else if (!host && connected) {
      if (now - since > 9000) fail('No host answered that code. Check the code and try again.');
      else send('knock', armor, '');
    }
  }, 350);
  return {
    close,
    send,
    get fast() {
      return Boolean(link?.open);
    },
    get rtt() {
      return rtt;
    }
  };
}
