// The shipyard: pay money and materials, watch the ship grow.
import * as THREE from 'three';
import { fmtMoney } from '../core/util.js';
import { HULLS, HULL_INDEX, MODULES, MODULE_BY_ID, hullOf, nextHull, nextGoal, lacking, canPay, status, topSpeed } from './sea-data.js';
import { ICON, costHTML } from './sea-hud.js';
export { HULLS, MODULES, nextGoal };

export function pay(ctx, cost) {
  const d = ctx.state.data; if (!canPay(d, cost)) return false;
  if (cost.money && !ctx.state.spend(cost.money)) return false;
  for (const [k, n] of Object.entries(cost)) if (k !== 'money') d.materials[k] -= n;
  ctx.state.save(); return true;
}

export function createShipyard(ctx, sea) {
  let orbit = 0, busy = false, tilt = 0.26, spinHold = 0; const at = new THREE.Vector3(), eye = new THREE.Vector3(); let flash = 0;
  async function apply(sort, thing) {
    if (busy) return; const d = ctx.state.data, t = { ...thing, type: sort };
    if (status(d, t) || !pay(ctx, thing.cost)) { sea.hud.done(status(d, t) || 'Not enough yet'); return; }
    busy = true; const v = sea.vessel;
    if (sort === 'module') d.modules.push(thing.id); else d.boat = thing.id;
    ctx.state.save(); ctx.events.emit('inventory'); ctx.events.emit('sfx', { name: 'build' });
    const work = async () => { await v.setBoat(d.boat, d.modules); v.topSpeed = topSpeed(d); sea.resettle(); };
    try {
      if (sort === 'hull') { await sea.fade(work); sea.hud.banner(thing.title, thing.blurb, 4200); ctx.events.emit('sfx', { name: 'horn' }); }
      else { await work(); }
      flash = 1; for (let i = 0; i < (sort === 'hull' ? 6 : 2); i++) v.spray?.burst(v.pos.x + (Math.random() - 0.5) * v.width, v.pos.y + 0.4, v.pos.z + (Math.random() - 0.5) * v.length * 0.8, 22, 2.6);
    } finally { busy = false; }
    ctx.events.emit('ship:built', { sort, id: thing.id, boat: d.boat, modules: [...d.modules] });
    if (sort === 'module') sea.hud.done(`${thing.name} fitted. ${thing.perk}.`);
    if (d.boat === 'flagship' && MODULES.every(m => d.modules.includes(m.id)) && !d.flags.shipComplete) { d.flags.shipComplete = true; ctx.state.save(); sea.hud.banner('She is finished', 'Every plank, every engine, every ridiculous carving. All yours.', 6000); ctx.events.emit('ship:complete'); }
    sea.hud.refresh();
  }
  const card = (m, d) => {
    const have = d.modules.includes(m.id), why = have ? '' : status(d, { ...m, type: 'module' }), far = m.at > (HULL_INDEX[d.boat] ?? 0), e = document.createElement('div');
    e.className = `sea-card${have ? ' have' : ''}${far ? ' far' : ''}`; e.innerHTML = `${ICON[m.id]}<div><b>${m.name}</b><em>${m.perk}</em></div>`;
    if (have) e.insertAdjacentHTML('beforeend', '<span>Fitted</span>');
    else { const b = document.createElement('button'); b.textContent = far ? HULLS[m.at].name : 'Fit'; b.disabled = !!why; b.title = why; b.onclick = () => apply('module', m); e.append(b); e.insertAdjacentHTML('beforeend', costHTML(d, m.cost)); }
    return e;
  };
  function render(s) {
    const d = ctx.state.data, h = hullOf(d), n = nextHull(d), i = HULL_INDEX[h.id], page = document.createElement('div'); page.className = 'sea-page';
    page.innerHTML = `<h2>${h.title}</h2><p>${h.blurb}</p><div class="sea-steps">${HULLS.map((_, q) => `<i class="${q <= i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="sea-stats"><div><b>${Math.round(topSpeed(d) * 1.94)} kn</b>top speed</div><div><b>${ctx.state.coolerCap()}</b>cooler spaces</div><div><b>${fmtMoney(d.money)}</b>in hand</div></div>`;
    const x = document.createElement('button'); x.className = 'sea-x quiet'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close'); x.onclick = () => sea.closeSheet(); page.append(x);
    if (n) { const c = document.createElement('div'), why = status(d, { ...n, type: 'hull' }); c.className = 'sea-hull'; c.innerHTML = `<b>${n.title}</b><p>${n.blurb}</p>${costHTML(d, n.cost)}`; const b = document.createElement('button'); b.textContent = why || `Lay down the ${n.name}`; b.disabled = !!why; b.onclick = () => apply('hull', n); c.append(b); page.append(c); }
    const groups = [['Fittings', m => m.at <= i], ['For later hulls', m => m.at > i]];
    for (const [t, f] of groups) { const l = MODULES.filter(f).sort((a, b) => d.modules.includes(a.id) - d.modules.includes(b.id)); if (!l.length) continue; const e = document.createElement('h3'); e.textContent = t; page.append(e, ...l.map(m => card(m, d))); }
    s.append(page);
  }
  return {
    open() { sea.openSheet('yard', render); orbit = sea.vessel.yaw + 0.7; },
    // a slow turn around the ship, drag to look
    camera(dt) {
      const v = sea.vessel, L = v.length, l = ctx.input.look, cam = ctx.camera, w = innerWidth > 900 ? 0.17 : 0; if (l.x || l.y) { orbit -= l.x * 0.005; tilt = Math.min(1, Math.max(0.06, tilt + l.y * 0.004)); spinHold = 3; } else if ((spinHold -= dt) < 0) orbit += dt * 0.13;
      flash = Math.max(0, flash - dt * 0.8); const d = (6.5 + L * 1.25) * (1 - flash * 0.06);
      at.set(v.pos.x, 1 + L * 0.13, v.pos.z); eye.set(at.x + Math.sin(orbit) * Math.cos(tilt) * d, at.y + Math.sin(tilt) * d + 0.6, at.z + Math.cos(orbit) * Math.cos(tilt) * d); eye.y = Math.max(eye.y, ctx.water.heightAt(eye.x, eye.z) + 0.8);
      cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(at); cam.rotateY(-w); // slide the ship left of the panel
    },
    fit: id => apply('module', MODULE_BY_ID[id]), hull: () => { const n = nextHull(ctx.state.data); return n && apply('hull', n); },
  };
}
