// Aisle of the Damned: what you see of js/travel.js. The Loading Dock window (Overnight Shipping) and the Runaway
// Trolley under the hero.
//
// PLACEHOLDER ART: the trolley is a few boxes and cylinders built here, no GLB. Codex owns the models: a real one
// (suggested file assets/models/mount_trolley.glb, about 1.1 m long, its handle toward local -z where the rider stands,
// wheels on y = 0) can replace makeTrolley() without anything else changing.
import * as THREE from 'three';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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

export function init({ G, Net, openPanel, coins }) {
  const panel = $('#panel-dock'), body = $('#dock');
  let trolley = null, sig = '';
  function render() {
    if (!panel || panel.classList.contains('hidden')) return;
    const d = G.dockHere?.(), list = G.dockList?.() || [], online = Net.isOnline();
    const s = JSON.stringify([d?.id, list, G.char?.gold, online, G.inCombat?.()]);
    if (s === sig) return; sig = s;
    $('#dockname').textContent = d ? d.name : 'Loading Dock';
    body.innerHTML = online
      ? `<p class="hint">Overnight Shipping only runs in the local world for now. The live servers check every step you take and have no rule yet for a person in a crate, so the clerk keeps the vans in the yard. Ride a trolley (X) instead.</p>`
      : `<p class="hint">Docks you have stamped: talk to the clerk at any town's Loading Dock to add it. The fare grows with the roads you skip.</p>
        ${list.length ? `<div class="dock-list">${list.map(o => `<div class="dock-row"><span><b>${esc(o.name)}</b><small>${o.roads} road${o.roads === 1 ? '' : 's'}</small></span><button data-to="${o.to}"${o.fare > G.char.gold ? ' disabled' : ''}>${coins(o.fare)}</button></div>`).join('')}</div>`
          : '<p class="dock-empty">Nowhere else on your route card yet. Every town has a dock: stamp a second one and come back.</p>'}`;
  }
  body?.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-to]'); if (!b) return;
    const r = G.shipTo(b.dataset.to);
    if (!r.ok) G.say?.(r.reason, 'warn'); else panel.classList.add('hidden');
    sig = '';
  });
  function sync(heroObj) {
    if (G.ui === 'dock') { G.ui = null; openPanel(); sig = ''; }
    render();
    const riding = !!G.riding?.();
    if (!heroObj) return;
    if (riding && (!trolley || trolley.parent !== heroObj)) { trolley ||= makeTrolley(); heroObj.add(trolley); trolley.position.set(0, 0, 0.62); }
    if (trolley) trolley.visible = riding && trolley.parent === heroObj;
    // the rider leans on the handle and bobs a little with the castors
    if (riding && trolley) trolley.position.y = G.hero?.moving ? Math.abs(Math.sin(G.time * 18)) * 0.025 : 0;
  }
  return { sync, render };
}
