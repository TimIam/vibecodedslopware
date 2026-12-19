// Your gelt. The server keeps the balance (dreidel_* functions in the shared Supabase project);
// this browser keeps only a secret player id. If the server cannot be reached the wallet runs
// locally in this browser instead (marked offline) so the game still works.
import { getClient, SUPABASE_URL, SUPABASE_KEY } from './net.js';
import { priceOf } from './catalog.js';

let pid;
try { pid = localStorage.getItem('dreidel-pid'); if (!/^[0-9a-f-]{36}$/.test(pid || '')) { pid = crypto.randomUUID(); localStorage.setItem('dreidel-pid', pid); } } catch (e) { pid = crypto.randomUUID(); }

export let offline = false;
let me = null;
export const profile = () => me;

async function rpc(fn, args) {
  const client = await getClient();
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(error.message || String(error));
  return data;
}

// ---- local fallback, same rules as the server ----
const today = () => new Date().toISOString().slice(0, 10);
function lget() { try { return JSON.parse(localStorage.getItem('dreidel-local') || 'null'); } catch (e) { return null; } }
function lput(r) { try { localStorage.setItem('dreidel-local', JSON.stringify(r)); } catch (e) {} }
function ljson(r, bonus = false) {
  const nb = new Date(); nb.setUTCHours(24, 0, 0, 0);
  return { pub: 'local', name: r.name, gelt: r.gelt, stake: r.stake, bonus, owned: r.owned, equip: r.equip, won: r.won, next_bonus: nb.toISOString(), handout_ok: r.gelt + r.stake < 100 && (!r.last_handout || Date.now() - r.last_handout > 1800000) };
}
const local = {
  me(name) {
    let r = lget() || { name, gelt: 0, stake: 0, owned: ['dreidel:maple', 'menorah:clay', 'table:pine'], equip: { dreidel: 'maple', menorah: 'clay', table: 'pine' }, won: 0, last_bonus: null };
    r.name = name; let b = false;
    if (r.last_bonus !== today()) { r.gelt += 1000; r.last_bonus = today(); b = true; }
    lput(r); return ljson(r, b);
  },
  buyin(a) { const r = lget(); if (r.gelt < a) throw new Error('not enough gelt'); r.gelt -= a; r.stake += a; lput(r); return ljson(r); },
  cashout(a) { const r = lget(); const amt = Math.max(0, Math.min(a, r.stake * 10)); r.won += Math.max(0, amt - r.stake); r.gelt += amt; r.stake = 0; lput(r); return { credited: amt, me: ljson(r) }; },
  buy(it) { const r = lget(), p = priceOf(it); if (p == null || r.owned.includes(it) || r.gelt < p) throw new Error('cannot buy'); r.gelt -= p; r.owned.push(it); const [k, id] = it.split(':'); r.equip[k] = id; lput(r); return ljson(r); },
  equip(it) { const r = lget(); if (!r.owned.includes(it)) throw new Error('not owned'); const [k, id] = it.split(':'); r.equip[k] = id; lput(r); return ljson(r); },
  handout() { const r = lget(); const j = ljson(r); if (!j.handout_ok) throw new Error('not yet'); r.gelt += 250; r.last_handout = Date.now(); lput(r); return ljson(r); },
};

async function call(fn, args, fallback) {
  if (offline) return fallback();
  return rpc(fn, args);
}

export async function signIn(name) {
  try { me = await rpc('dreidel_me', { p_pid: pid, p_name: name }); offline = false; }
  catch (e) { console.warn('wallet offline', e); offline = true; me = local.me(name); }
  await settlePending();
  return me;
}
export async function buyin(amount) { me = await call('dreidel_buyin', { p_pid: pid, p_amount: amount }, () => local.buyin(amount)); return me; }
export async function cashout(amount) {
  const r = await call('dreidel_cashout', { p_pid: pid, p_amount: Math.max(0, Math.floor(amount)) }, () => local.cashout(amount));
  me = r.me; clearPending(); return r;
}
export async function buy(full) { me = await call('dreidel_buy', { p_pid: pid, p_item: full }, () => local.buy(full)); return me; }
export async function equip(full) { me = await call('dreidel_equip', { p_pid: pid, p_item: full }, () => local.equip(full)); return me; }
export async function handout() { me = await call('dreidel_handout', { p_pid: pid }, () => local.handout()); return me; }
export async function leaderboard() { if (offline) return []; return rpc('dreidel_leaderboard', {}); }

// Gelt sitting at a table is remembered here, so closing the tab mid-game does not lose it.
export function setPending(amount) { try { localStorage.setItem('dreidel-pending', JSON.stringify({ amount, at: Date.now() })); } catch (e) {} }
export function clearPending() { try { localStorage.removeItem('dreidel-pending'); } catch (e) {} }
async function settlePending() {
  let p = null; try { p = JSON.parse(localStorage.getItem('dreidel-pending') || 'null'); } catch (e) {}
  if (!p && !(me && me.stake > 0)) return;
  try { const r = await cashout(p ? p.amount : 0); if (r.credited > 0) me.returned = r.credited; } catch (e) { console.warn(e); }
}
// Leaving the page: cash out with a request that survives the tab closing.
export function cashoutOnExit(amount) {
  setPending(amount);
  if (offline) { try { local.cashout(amount); clearPending(); } catch (e) {} return; }
  try {
    fetch(SUPABASE_URL + '/rest/v1/rpc/dreidel_cashout', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
      body: JSON.stringify({ p_pid: pid, p_amount: Math.max(0, Math.floor(amount)) }),
    }).then(r => { if (r.ok) clearPending(); }).catch(() => {});
  } catch (e) {}
}
