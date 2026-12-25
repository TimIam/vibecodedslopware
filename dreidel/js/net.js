// Online tables over Supabase Realtime, the same public project the other multiplayer games use.
// A lobby channel carries table adverts (each table's host posts one every few seconds); each table
// is its own channel, where presence says who is sitting there and broadcast carries the game.
// Dreidel is turn based, so there is no need for direct peer connections.
const SUPABASE_URL = 'https://dgpfngeqozrbwmjgnzuw.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_IEQdSVT6rLr4hyEmQYuHmQ_lTPZruXC';
export { SUPABASE_URL };
const LIBS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm', 'https://esm.sh/@supabase/supabase-js@2.45.4?bundle'];

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(n => ALPHABET[n % ALPHABET.length]).join('');
export const cleanName = s => String(s || '').replace(/[^A-Za-z0-9 .!?'-]/g, '').trim().slice(0, 16);

let clientP = null;
async function loadLib() {
  let err = null;
  for (const u of LIBS) { try { return await import(u); } catch (e) { err = e; } }
  throw Object.assign(new Error('Could not load the online library (an ad blocker or firewall may be in the way).'), { cause: err });
}
export const getClient = () => clientP || (clientP = loadLib()
  .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 20 }, timeout: 20000 } }))
  .catch(e => { clientP = null; throw e; }));

function subscribed(ch) {
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('Timed out joining the channel.')), 15000);
    ch.subscribe(status => {
      if (status === 'SUBSCRIBED') { clearTimeout(to); res(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(to); rej(new Error('Could not reach the game server (' + status + ').')); }
    });
  });
}

export async function openLobby(onAd) {
  const client = await getClient();
  const ch = client.channel('dreidel:lobby', { config: { broadcast: { self: false } } });
  ch.on('broadcast', { event: 'ad' }, ({ payload }) => onAd(payload));
  await subscribed(ch);
  return {
    ad(p) { ch.send({ type: 'broadcast', event: 'ad', payload: p }).catch(() => {}); },
    close() { client.removeChannel(ch); },
  };
}

// me: { cid, name, joined }. cbs.members(list) and cbs.msg({k, f, to, d}).
export async function openTable(code, me, cbs) {
  const client = await getClient();
  const ch = client.channel('dreidel:t:' + code, { config: { presence: { key: me.cid }, broadcast: { self: false } } });
  let closed = false;
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState();
    const list = Object.entries(st).map(([cid, metas]) => ({ cid, ...(metas[0] || {}) }));
    cbs.members(list);
  });
  ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (!payload.to || payload.to === me.cid) cbs.msg(payload); });
  await subscribed(ch);
  await ch.track({ name: me.name, joined: me.joined });
  return {
    online: true,
    send(k, d, to) { if (!closed) ch.send({ type: 'broadcast', event: 'm', payload: { k, f: me.cid, to, d } }).catch(() => {}); },
    close() { closed = true; try { ch.untrack(); } catch (e) {} client.removeChannel(ch); },
  };
}

// A table with nobody else at it: messages go nowhere, the page is always the host.
export function localTable() {
  return { online: false, send() {}, close() {} };
}

export const hostOf = members => members.slice().sort((a, b) => (a.joined - b.joined) || (a.cid < b.cid ? -1 : 1))[0];
