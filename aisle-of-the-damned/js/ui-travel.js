// Aisle of the Damned: what you see of js/travel.js. The stables and the horse under a rider, the stable's window, the
// veil and the bar of a ride, the card for a place you have just found, the recall button, and the Runaway Trolley.
//
// PLACEHOLDER ART: the trolley is a few boxes and cylinders built here, no GLB. Codex owns the models: a real one
// (suggested file assets/models/mount_trolley.glb, about 1.1 m long, its handle toward local -z where the rider stands,
// wheels on y = 0) can replace makeTrolley() without anything else changing.
import * as THREE from 'three';
import { makeHorse } from './horse-model.js';
import { makeStable } from './horse-stable.js';
import { hashStr } from './rng.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, id, html = '', cls = '') => { const e = document.createElement(tag); e.id = id; e.className = cls; e.innerHTML = html; return e; };
const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const SHOE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 21.5H9V18C7.4 16.2 6.9 13.6 6.9 11C6.9 7.6 9 5.6 12 5.6S17.1 7.6 17.1 11C17.1 13.6 16.6 16.2 15 18V21.5H18.8V18.9C20.6 16.8 21.2 14 21.2 11C21.2 5.4 17.4 2 12 2S2.8 5.4 2.8 11C2.8 14 3.4 16.8 5.2 18.9Z" fill="currentColor"/></svg>';
const HOME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 9.2 5.2 3.4H18.8L20.4 9.2A2.8 2.8 0 0 1 14.9 9.6 2.9 2.9 0 0 1 9.1 9.6 2.8 2.8 0 0 1 3.6 9.2Z" fill="currentColor"/><path d="M5 12.6V21H10V15H14V21H19V12.6A4.6 4.6 0 0 1 14.9 12 4.6 4.6 0 0 1 9.1 12 4.6 4.6 0 0 1 5 12.6Z" fill="currentColor"/></svg>';
const coatOf = place => hashStr('horse' + place) % 4;

function makeTrolley() {
  const g = new THREE.Group(); g.name = 'trolley'; g.userData.own = true;
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 0.7, roughness: 0.35 });
  const red = new THREE.MeshStandardMaterial({ color: '#d62b22', roughness: 0.55 });
  const black = new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.8 });
  const bar = (w, h, d, x, y, z, m = steel) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  // the basket: a wire frame (edges only, so you see through it)
  const W = 0.62, L = 0.95, y0 = 0.42, H = 0.5, t = 0.025;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(t, H, t, sx * W / 2, y0 + H / 2, sz * L / 2);
  for (const y of [y0, y0 + H, y0 + H * 0.5]) { for (const sz of [-1, 1]) bar(W, t, t, 0, y, sz * L / 2); for (const sx of [-1, 1]) bar(t, t, L, sx * W / 2, y, 0); }
  for (let i = -2; i <= 2; i++) bar(t * 0.8, t * 0.8, L, i * W / 6, y0, 0);
  // the chassis, the push handle (red plastic, toward the rider at -z) and four castors
  for (const sx of [-1, 1]) bar(t * 1.6, t * 1.6, L * 1.05, sx * W * 0.42, 0.14, 0);
  for (const sx of [-1, 1]) bar(t, 0.42, t, sx * W / 2, y0 + H + 0.12, -L / 2 - 0.08).rotation.x = 0.35;
  bar(W + 0.06, 0.06, 0.06, 0, y0 + H + 0.32, -L / 2 - 0.15, red);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), black); w.rotation.z = Math.PI / 2; w.position.set(sx * W * 0.42, 0.07, sz * L * 0.44); g.add(w); }
  // a sad leek in the basket, for scale and tone
  const leek = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#d8e6b0', roughness: 0.7 })); leek.position.set(0.1, y0 + 0.28, 0.15); leek.rotation.z = 0.9; g.add(leek);
  return g;
}

export function init({ G, Net, openPanel, closePanels, coins, root, heightAt, night, objOf, play, keyOf, warm, covered }) {
  const T = G.travelState, body = $('#stable'), hud = $('#hud');
  G.rideWait = covered;
  // ---------- on the screen
  const veil = el('div', 'ride-veil'); document.body.appendChild(veil);
  const bar = el('div', 'ridebar', `<i class="rb-shoe">${SHOE}</i><div class="rb-txt"><b></b><div class="rb-road"><i></i><em>${SHOE}</em></div></div><button type="button">Skip <kbd></kbd></button>`, 'hidden'); hud.appendChild(bar);
  bar.querySelector('button').onclick = () => G.skipRide();
  const cast = el('div', 'recallbar', '<i></i><span></span>', 'bar cast hidden'); hud.appendChild(cast);
  const card = el('div', 'pathcard', '', 'hidden'); card.setAttribute('role', 'status'); hud.appendChild(card);
  const home = el('button', 'recall', `<i>${HOME}</i><span></span><kbd></kbd>`); home.type = 'button'; $('#menubar').prepend(home);
  home.onclick = () => { recall(); home.blur(); };
  const recall = () => { const was = G.recallState().casting; G.recall(); if (!was) play?.('cast_charge'); };
  let cardT = 0, hudAt = 0;
  function overlay(dt) {
    const v = T.veil.toFixed(3); if (veil._v !== v) { veil._v = v; veil.style.opacity = v; veil.style.display = +v ? 'block' : 'none'; }
    const R = G.rideState(), on = !!R; if (bar._on !== on) { bar._on = on; bar.classList.toggle('hidden', !on); hud.classList.toggle('onhorse', on); if (on) { text(bar.querySelector('b'), 'Riding to ' + nameOf(R.to)); text(bar.querySelector('kbd'), keyOf('interact')); } }
    if (on) bar.style.setProperty('--part', (R.part * 100).toFixed(1) + '%');
    const c = G.recallState(); cast.classList.toggle('hidden', !c.casting); if (c.casting) { cast.firstChild.style.width = (c.part * 100).toFixed(1) + '%'; text(cast.lastChild, 'Going home... stand still'); }
    if (T.found) { const f = T.found; T.found = null; card.innerHTML = `<i>${SHOE}</i><div><small>Horse path found</small><b>${esc(f.name)}</b><span>${esc(f.zone === f.name ? '' : f.zone + ' · ')}${f.levels ? `levels ${f.levels.join('-')}` : 'every level'}</span><p>Every stable will ride you here from now on.</p></div>`; card.classList.remove('hidden', 'out'); cardT = 6.5; play?.('quest_complete'); }
    if (cardT > 0 && (cardT -= dt) <= 0.6) { card.classList.add('out'); if (cardT <= 0) card.classList.add('hidden'); }
    if ((hudAt -= dt) > 0) return; hudAt = 0.2;
    const left = Math.ceil(c.left), out = ['field', 'town', 'dungeon'].includes(G.mode), off = left > 0 || !out || !!G.pvp?.active || on || !G.hero?.alive;
    home.classList.toggle('off', off); home.classList.toggle('casting', c.casting);
    text(home.children[1], c.casting ? 'Stop' : left > 0 ? left >= 60 ? Math.ceil(left / 60) + ' min' : left + ' s' : 'Home'); text(home.children[2], keyOf('recall'));
    home.style.setProperty('--left', (100 * Math.min(1, left / 600)).toFixed(1) + '%');
    home.title = left > 0 ? `Recall: ready again in ${left >= 60 ? Math.ceil(left / 60) + ' minutes' : left + ' seconds'}` : 'Recall to your shop: stand still for 6 seconds, out of any fight. Once every 10 minutes.';
  }
  const rows = () => G.horseBoard(), nameOf = to => rows().find(r => r.to === to)?.name || to;

  // ---------- the window
  const panel = $('#panel-stable'); let sig = '', busy = false;
  const low = r => r.levels?.[0] ?? 0;            // Brindlemarket has no levels
  const row = (r, gold) => {
    const where = r.zone === r.name ? '' : esc(r.zone) + ' · ', mark = r.right ? '<em class="right">Right for your level</em>' : r.toward ? `<em class="near">Nearest to ${esc(r.toward.name)}, right for your level</em>` : '';
    return `<div class="st-row${r.known ? '' : ' unknown'}${r.right || r.toward ? ' mark' : ''}"><i>${SHOE}</i><span><b>${esc(r.name)}</b>${mark}<small>${where}${r.levels ? `levels ${r.levels.join('-')}` : 'every level'}${r.known ? ` · ${r.roads} road${r.roads === 1 ? '' : 's'}` : ''}</small></span>${r.known ? `<button type="button" data-to="${r.to}"${r.fare > gold || busy ? ' disabled' : ''}>Ride<small>${r.fare ? coins ? coins(r.fare) : r.fare + 'g' : 'free'}</small></button>` : '<small class="st-no">Walk there once</small>'}</div>`;
  };
  function render() {
    if (!panel || panel.classList.contains('hidden')) return;
    const s = G.stableNear(6); if (!s) { panel.classList.add('hidden'); return; }
    const list = rows().filter(r => r.to !== s.place), gold = G.char.gold, k = JSON.stringify([s.id, list, gold, busy]); if (k === sig) return; sig = k;
    text($('#stablename'), s.name);
    const known = list.filter(r => r.known), first = known.filter(r => r.right || r.toward), rest = known.filter(r => !first.includes(r)).sort((a, b) => low(a) - low(b) || a.roads - b.roads), away = list.filter(r => !r.known).sort((a, b) => b.right - a.right || low(a) - low(b));
    const part = (h, l) => (l.length ? `<h4>${h}</h4>${l.map(r => row(r, gold)).join('')}` : ''), y = body.querySelector('.st-list')?.scrollTop || 0;
    body.innerHTML = `<p class="hint">Four legs, no wheels, no returns. The horse knows every road you have walked.</p><div class="st-list">${part('For your level', first)}${part('Places you know', rest)}${part('Not found yet', away)}</div><button type="button" class="st-map">Pick on the world map</button>`;
    body.querySelector('.st-list').scrollTop = y;
  }
  body?.addEventListener('click', ev => {
    if (ev.target.closest('.st-map')) { closePanels(['stable']); openPanel('map'); return; }
    const b = ev.target.closest('button[data-to]'); if (b) ride(b.dataset.to);
  });
  async function ride(to) {
    if (busy) return; busy = true; sig = ''; render();
    try { const r = await G.rideTo(to); if (!r.ok) G.say(r.reason, 'warn'); else { closePanels(['stable', 'map']); play?.('buff_speed'); } } finally { busy = false; sig = ''; render(); }
  }
  // the world map beside a stable: a click on a place you know is a ride there
  const pick = z => { if (!G.stableNear() || G.stableNear().place === z || !G.knowsPlace(z)) return false; ride(z); return true; };
  const mapNote = () => (G.stableNear() ? 'You are at a stable: click a place with a horseshoe to ride there.' : '');
  // what a key does on a horse: true when it is used up
  function key(act, k, repeat) {
    if (act === 'interact' || k === 'escape' || k === 'space' || k === ' ') { if (!repeat && G.rideState().part > 0) G.skipRide(); return true; }
    return /^(skill|quick|pet|legendary|mount|target|recall|rotate|autorun)/.test(act || '');
  }

  // ---------- in the world
  let stand = null, standOf = null, standIn = null, horse = null, gait = 0, trolley = null;
  const others = new Map(), P = new THREE.Vector3();
  function stable(dt) {
    const s = G.stableHere(), z = root(), k = s?.place || null;
    if (stand && (k !== standOf || z !== standIn)) { stand.userData.free(); stand.removeFromParent(); stand = null; }
    if (!s || !z) return;
    if (!stand) { stand = makeStable(coatOf(k)); standOf = k; standIn = z; stand.position.set(s.x, 0, s.z); const [x, , t] = [s.site[0], 0, s.site[2]]; stand.position.set(x, heightAt(x, s.site[1]), s.site[1]); stand.rotation.y = t; z.add(stand); warm?.(stand); }
    const h = G.hero, near = !!h && Math.hypot(h.x - stand.position.x, h.z - stand.position.z) < 45, R = T.ride;
    stand.userData.tick(near ? dt : 0, night(), !(R && R.i === 0 && R.leg === 0));
  }
  // a horse under whoever rides: the hero by the metres of the ride, other players by how they move
  function under(o, h, dt, metres, v) { if (h.parent !== o) o.add(h); h.userData.pose(dt, metres, v); o.userData.ride = h.userData.seat; }
  function sync(o, dt = 1 / 60) {
    if (G.ui === 'stable') { G.ui = null; sig = ''; openPanel('stable'); }
    overlay(dt); render(); stable(dt);
    const R = G.rideState();
    if (R && o) {
      if (!horse) { horse = makeHorse(coatOf(T.ride.places[0])); warm?.(horse); gait = R.gait; }
      let d = R.gait - gait; if (d < 0) d += 1000; gait = R.gait; under(o, horse, dt, Math.min(d, 3), R.v);
    } else if (horse && !R) { const p = horse.parent; if (p) p.userData.ride = null; horse.removeFromParent(); horse.userData.free(); horse = null; }
    for (const m of G.others || []) if (m.ride && !others.has(m.id) && others.size < 6 && objOf('o' + m.id)) others.set(m.id, { h: makeHorse(hashStr(m.id) % 4), x: null, z: 0, v: 0 });
    for (const [id, p] of others) {
      const m = G.others.find(q => q.id === id), q = objOf('o' + id);
      if (!m?.ride || !q) { if (p.h.parent) p.h.parent.userData.ride = null; p.h.removeFromParent(); p.h.userData.free(); others.delete(id); continue; }
      q.getWorldPosition(P); let d = p.x == null ? 0 : Math.hypot(P.x - p.x, P.z - p.z); p.x = P.x; p.z = P.z; if (d > 4) d = 0; p.v += (d / Math.max(dt, 1e-3) - p.v) * Math.min(1, dt * 4); under(q, p.h, dt, d, p.v);
    }
    const riding = !!G.riding?.();
    if (!o) return;
    if (riding && (!trolley || trolley.parent !== o)) { trolley ||= makeTrolley(); o.add(trolley); trolley.position.set(0, 0, 0.62); }
    if (trolley) trolley.visible = riding && trolley.parent === o;
    // the rider leans on the handle and bobs a little with the castors
    if (riding && trolley) trolley.position.y = G.hero?.moving ? Math.abs(Math.sin(G.time * 18)) * 0.025 : 0;
  }
  return { sync, render, pick, mapNote, key, recall, stable: () => stand, horse: () => horse };
}
