// Field guide: every species, by water. Unmet ones stay silhouettes. The chosen fish swims in a viewer you can turn.
import { h } from './dom.js';
import { FISH, FISH_BY_ID, RARITY } from '../data/fish.js';
import { GEAR_BY_ID } from '../data/gear.js';
import { ISLANDS, OPEN_SEA, locationInfo } from '../data/islands.js';
import { fmtKg, fmtLen, clamp } from '../core/util.js';
import { TRAY } from './studio.js';

let lastTab = null, lastId = null;
export function openGuide(ctx, ui, id) {
  const st = ctx.state, places = [...ISLANDS, OPEN_SEA], log = st.data.log;
  let tab = id ? FISH_BY_ID[id].island : lastTab || (places.some(p => p.id === st.data.island) ? st.data.island : 'castaway'), sel = id || null;
  const view = h('canvas', { class: 'view3d', 'aria-label': 'Turn the fish by dragging' });
  let fish = null, made = null, yaw = 0.25, vy = 0, pitch = 0.08, drag = null, idle = 0, box = null;
  view.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; idle = 0; try { view.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
  view.addEventListener('pointermove', e => { if (!drag) return; vy = (e.clientX - drag.x) * 0.0095; yaw += vy; pitch = clamp(pitch + (e.clientY - drag.y) * 0.005, -0.7, 0.9); drag = { x: e.clientX, y: e.clientY }; });
  for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, () => { drag = null; });
  const pick = i => { sel = lastId = i; ui.refresh(); if (matchMedia('(max-width: 760px)').matches) ui.root.querySelector('.p-guide .panel-body')?.scrollTo({ top: 0 }); };
  ui.openPanel({
    id: 'guide', title: 'Field guide', className: 'p-guide', keepMode: ctx.mode === 'title',
    render(body) {
      const list = FISH.filter(f => f.island === tab); if (!list.some(f => f.id === sel)) sel = list.some(f => f.id === lastId) ? lastId : (list.find(f => log[f.id]) || list[0]).id;
      lastTab = tab; const f = FISH_BY_ID[sel], e = log[f.id], r = RARITY[f.rarity];
      const got = FISH.filter(x => log[x.id]).length;
      ui.head.append(h('span', 'head-stat', `${got} of ${FISH.length} species`));
      const range = (v, [a, b]) => clamp((v - a) / (b - a)) * 100;
      const bar = (label, [a, b], fmt, best) => h('div', 'range', h('span', '', label), h('i', '', best !== undefined ? h('u', { style: `left:${range(best, [a, b])}%` }) : null), h('small', '', e ? `${fmt(a)} to ${fmt(b)}` : '?'), h('b', '', best !== undefined ? fmt(best) : ''));
      body.append(
        h('nav', 'guide-tabs', places.map(p => { const all = FISH.filter(x => x.island === p.id), n = all.filter(x => log[x.id]).length; return h('button', { class: tab === p.id ? 'on' : '', 'data-focus': 't' + p.id, onclick() { tab = p.id; sel = null; ui.refresh(); } }, p.name, h('small', '', `${n}/${all.length}`)); })),
        h('div', 'guide-page',
          h('div', 'guide-view' + (e ? '' : ' unk'), view, h('div', 'guide-name', h('h3', '', e ? f.name : 'Not caught yet'), h('p', '', e ? h('i', '', f.sci) : null, h('em', { style: `color:${r.color}` }, r.label))), e ? h('span', 'turn', 'Drag to turn') : null),
          h('div', 'guide-facts',
            h('p', 'guide-blurb', e ? f.blurb : `Something ${f.m[1] > 1.6 ? 'very large' : f.m[1] > 0.8 ? 'heavy' : 'small'} lives around ${locationInfo(f.island).name}. Catch one to fill this page.`),
            bar('Weight', f.kg, fmtKg, e?.kg), bar('Length', f.m, fmtLen, e?.m),
            h('div', 'range txt', h('span', '', 'Takes'), h('p', '', f.baits.map(b => st.owns(b) || e ? GEAR_BY_ID[b].name : 'a bait you do not own').filter((x, i, a) => a.indexOf(x) === i).join(', '))),
            e ? h('div', 'range txt', h('span', '', 'Caught'), h('p', '', `${e.n} ${e.n === 1 ? 'time' : 'times'}`)) : null)),
        h('div', { class: 'species', 'data-scroll': 'species' }, list.map(x => h('button', { class: 'sp' + (x.id === sel ? ' on' : '') + (log[x.id] ? '' : ' unk'), style: `--r:${RARITY[x.rarity].color}`, 'data-focus': x.id, onclick: () => pick(x.id) }, ui.studio.thumb('fish', x.id, { w: 280, h: 140, silhouette: !log[x.id] }), h('span', '', log[x.id] ? x.name : 'Unknown')))));
    },
    tick(dt) {
      if (made !== sel) { fish?.dispose?.(); fish = null; made = sel; box = null; yaw = 0.25; pitch = 0.08; try { fish = ui.studio.make(sel); } catch (e) { console.warn('guide', sel, e); } }
      if (!fish || !view.isConnected) return;
      const pr = Math.min(2, devicePixelRatio || 1), w = Math.round(view.clientWidth * pr), hh = Math.round(view.clientHeight * pr);
      if (view.width !== w || view.height !== hh) { view.width = w; view.height = hh; }
      idle += dt; if (!drag) { yaw += vy; vy *= Math.exp(-4 * dt); if (idle > 4) yaw += dt * 0.22; }
      fish.update?.(dt, { speed: 0.55, turn: 0, thrash: 0 });
      if (fish.built === false) { view.getContext('2d').clearRect(0, 0, view.width, view.height); return; } // still being built
      const THREE = ctx.THREE; if (!box) { const l = fish.length || 1, b = new THREE.Box3().setFromObject(fish.object), s = b.getSize(new THREE.Vector3()); box = isFinite(s.y) && s.y < l * 1.2 ? b : new THREE.Box3(new THREE.Vector3(-l / 8, -l / 4, -l / 2), new THREE.Vector3(l / 8, l / 4, l / 2)); }
      if (w > 8 && hh > 8) ui.studio.shoot(fish.object, view, { yaw, pitch, box, fit: 1.04, lower: 0.16, silhouette: !log[sel], bg: log[sel] ? TRAY : '#1b464f' });
    },
    onClose() { fish?.dispose?.(); },
  });
}
