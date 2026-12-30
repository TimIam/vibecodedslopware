// Aisle of the Damned: the 2D side of Fishing and Cooking. The panel over the action bar while a line is out (what is
// happening, what water this is, the 'Reel in!' button with its closing window), the button that hangs over the
// bobber, the eating bar, the Fishing and Cooking pages of the craft window, and the words on fish and dishes.
// The rules are js/items.js; G.fishing and G.eating are js/game.js; the rod and the bobber are js/fishing-view.js.
import * as THREE from 'three';
import * as I from './items.js';
import * as Craft from './crafting.js';
import * as W from './world.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const WATER = { river: 'Running water', lake: 'Still water' };
const MAX = I.MAX_GATHER_SKILL;
const bobSvg = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2V9" stroke="#2b2a30" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="23" r="14" fill="#fff" stroke="#170e08" stroke-width="2.4"/><path d="M10 23A14 14 0 0 1 38 23Z" fill="#e8281e" stroke="#170e08" stroke-width="2.4"/><path d="M14 18Q17 12 23 11.4" stroke="#fff" stroke-width="2.4" fill="none" opacity=".7" stroke-linecap="round"/><path d="M3 40Q9 35 15 40T27 40T39 40T51 40" stroke="#7fd0e8" stroke-width="3.4" fill="none"/></svg>';

// ---------------------------------------------------------------- the panel, the bobber's button, the eating bar
// project(x, y, z) -> [sx, sy, onScreen]; bobber(out) -> the bobber's place on the water or null (js/fishing-view.js)
export function init({ G, UI, project, bobber }) {
  const hud = document.querySelector('#hud'), layer = document.querySelector('#labels');
  const box = el('div', 'hidden', `<i class="fb-ico">${bobSvg}</i><div class="fb-t"><b></b><small></small></div><button type="button"></button><div class="fb-bar" role="presentation"><i></i><span></span></div>`);
  box.id = 'fishbox'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Fishing');
  const eat = el('div', 'hidden', '<i class="eb-ico"></i><div class="bar cast"><i></i><span></span></div>'); eat.id = 'eatbar';
  const live = el('div', 'fb-live'); live.setAttribute('aria-live', 'assertive');      // a screen reader hears the bite too
  hud.append(box, eat, live);
  const bob = el('button', 'hidden'); bob.id = 'bobprompt'; bob.type = 'button'; layer.after(bob);
  const title = box.querySelector('b'), sub = box.querySelector('small'), btn = box.querySelector('button'), bar = box.querySelector('.fb-bar'), barI = bar.querySelector('i'), barS = bar.querySelector('span');
  const eatI = eat.querySelector('.bar i'), eatS = eat.querySelector('.bar span'), eatIco = eat.querySelector('.eb-ico');
  const reel = ev => { ev.preventDefault(); ev.stopPropagation(); if (G.fishing) G.reelIn(); btn.blur(); bob.blur(); };
  // pointerdown, not click: the window is two and a half seconds and a click waits for the finger to come up
  btn.addEventListener('pointerdown', reel); bob.addEventListener('pointerdown', reel);
  btn.addEventListener('keydown', ev => { if (ev.key === 'Enter') reel(ev); });
  const text = (node, s) => { if (node._t !== s) { node._t = s; node.textContent = s; } };
  const html = (node, s) => { if (node._t !== s) { node._t = s; node.innerHTML = s; } };
  const v = new THREE.Vector3();
  let phase = '', eating = null;
  // every frame: the closing window moves smoothly and the bobber's button stays on the bobber
  function frame() {
    const F = G.fishing, E = G.eating;
    if (!F && !E && !phase && !eating) return;
    const ph = F?.phase || '';
    if (ph !== phase) {
      phase = ph; box.classList.toggle('hidden', !F); box.dataset.phase = ph; hud.classList.toggle('isfishing', !!F);
      if (F) {
        const key = `<kbd>${esc(UI.Keys.label('interact'))}</kbd>`, water = WATER[F.water] || WATER.lake;
        text(title, ph === 'bite' ? 'You have a bite!' : ph === 'reel' ? 'Reeling it in' : 'Line is in the water');
        html(sub, `${water}, tier ${F.tier} · Fishing ${G.char.prof.secondary.fishing || 0}`);
        html(btn, ph === 'bite' ? `Reel in! ${key}` : ph === 'reel' ? 'Reeling...' : `Reel in ${key}`); btn.disabled = ph === 'reel';
        html(bob, `<b>!</b>Reel in ${key}`);
        text(live, ph === 'bite' ? 'A bite. Reel in now.' : '');
      }
    }
    let on = false;
    if (F) {
      const left = ph === 'bite' ? Math.max(0, F.until - G.time) : 0;
      if (ph === 'bite') { barI.style.transform = `scaleX(${Math.min(1, left / I.FISHING.biteSecs).toFixed(3)})`; text(barS, `${left.toFixed(1)} s`); }
      else { barI.style.transform = `scaleX(${ph === 'reel' ? 1 : 0})`; text(barS, ph === 'reel' ? '' : 'Wait for the bobber to go under. Walking off pulls the line in.'); }
      if (ph === 'bite' && bobber(v)) { const [x, y, ok] = project(v.x, v.y + 0.75, v.z); on = ok; if (ok) bob.style.transform = `translate(${Math.min(innerWidth - 74, Math.max(74, x)).toFixed(1)}px, ${Math.max(44, y).toFixed(1)}px) translate(-50%, -100%)`; }
    }
    if (bob._on !== on) { bob._on = on; bob.classList.toggle('hidden', !on); }
    const mark = E ? E.id + ':' + E.startedAt : null;
    if (mark !== eating) { eating = mark; eat.classList.toggle('hidden', !E); if (E) eatIco.innerHTML = UI.itemIcon({ type: 'consumable', id: E.id }); }
    if (E) { const tot = Math.max(0.1, E.until - (E.from ?? E.startedAt)), left = Math.max(0, E.until - G.time); eatI.style.width = (100 * (1 - left / tot)).toFixed(1) + '%'; text(eatS, `Eating ${E.name} ${left.toFixed(1)} s`); }
  }
  return { frame, box };
}

// ---------------------------------------------------------------- the words on a fish and a dish
const WANTS = { junk: 'Nobody orders this. Any vendor gives a coin for it.', river: 'Shoppers buy it from a fridge or a shelf. Goes in a fry.', lake: 'Shoppers buy it from a fridge or a shelf. Goes in a stew.', prize: 'Shoppers pay well for it. Goes in a supper.', trophy: 'Shoppers pay the most for it. Goes in a feast.' };
const KIND = { junk: 'Junk', river: 'River fish', lake: 'Lake fish', prize: 'Prize fish', trophy: 'Trophy fish' };
const FISH_COLOR = { junk: '#9d9d9d', river: '#fff', lake: '#fff', prize: '#7ab8ff', trophy: '#ffb040' };
export function fishLines(it) {
  const m = I.MATERIALS[it.id], used = I.RECIPES.filter(r => r.profession === 'cooking' && r.output.kind === 'dish' && r.mats.some(x => x.id === it.id)).map(r => r.name);
  const lines = [{ text: it.name + ((it.qty || 1) > 1 ? ` x${it.qty}` : ''), color: FISH_COLOR[m.fish] || '#fff' }, { text: `${KIND[m.fish] || 'Catch'} · tier ${m.tier}`, color: '#ccc' }, { text: I.FISH_CLASSES[m.fish].text, cls: 'dim' }, { text: WANTS[m.fish] }];
  if (used.length) lines.push({ text: `Cooks into: ${used.join(', ')}`, color: '#9eff9e' });
  return lines;
}

// ---------------------------------------------------------------- the craft window's pages
export const PAGES = ['craft', 'cooking', 'fishing', 'farming'];      // farming: js/ui-farm.js
export function tabsHtml(p, page, UI, more = '') {
  const name = { craft: p.primary ? I.PROFESSIONS[p.primary].name : 'Primary craft', cooking: 'Cooking', fishing: 'Fishing', farming: 'Farming' };
  const lvl = { craft: p.primary ? p.primarySkill : '', cooking: p.known.includes('cooking') ? p.secondary.cooking || 0 : 'learn', fishing: p.known.includes('fishing') ? p.secondary.fishing || 0 : 'learn', farming: p.known.includes('farming') ? p.secondary.farming || 0 : 'learn' };
  return `<div class="ctabs" role="tablist">${PAGES.map(id => `<button role="tab" data-page="${id}" aria-selected="${page === id}" class="${page === id ? 'cur' : ''}"><i>${id === 'craft' && !p.primary ? UI.menuIcon('craft') : UI.profIcon(id === 'craft' ? p.primary : id)}</i>${esc(name[id])}${lvl[id] === '' ? '' : ` <em>${lvl[id]}</em>`}</button>`).join('')}${more}</div>`;
}
export const skillBar = (name, v) => `<div class="skillline"><span>${name} skill</span><div class="bar"><i style="width:${(100 * v / MAX).toFixed(1)}%"></i><span>${v} / ${MAX}</span></div></div>`;
const learnBox = (id, icon, words) => `<div class="learnbox"><i>${icon}</i><div><p>${words}</p><button class="primary" data-sec="${id}">Learn ${I.PROFESSIONS[id].name}</button></div></div>`;
const xpOf = (kind, level, G) => { const x = W.xpForWork(kind, level, G.char.level); return x ? `Pays ${x} XP.` : 'Below what still teaches you anything: no XP.'; };

// the right-hand side for a cooking recipe: what it does instead of the odds of doing it well
export function dishDetail(r, G, UI) {
  if (r.trade) return `<p class="trade-note">Boxed lunches for somebody's crew: any vendor buys them back for <b>${I.MATERIALS[r.output.id].fair}g</b>, ${I.tradeProfit(r)}g more than the shopping cost. All of it comes off a supplier's shelf; each order takes ${I.TRADE.secs} s. ${xpOf('craft', r.level, G)}</p>`;
  const m = I.CONSUMABLE_USE.meal;
  return `<h4>On the plate</h4><p class="dishtext">${esc(I.dishText(r.output.id))}</p><p class="trade-note">One meal at a time, and none in a fight. Being Well Fed lasts ${Math.round(m.duration / 60)} minutes; a new dish replaces it. ${xpOf('cook', r.level, G)} A dish is a dish: no quality roll. Or sell it: shoppers pay about <b>${I.DISHES[r.output.id].fair}g</b>.</p>`;
}
export const cookingIntro = UI => learnBox('cooking', UI.profIcon('cooking'), 'Cooking turns fish, herbs, mushrooms and what your yard grows into meals. A meal gives back a good part of your health over a few seconds and leaves you <b>Well Fed</b>: fifteen minutes of extra power or stamina. It sits beside your primary craft and costs you nothing to learn.');

export function fishingPage(G, UI) {
  const p = G.char.prof, known = Craft.knows(p, 'fishing'), skill = p.secondary.fishing || 0, w = G.waterNear?.(), key = `<kbd>${esc(UI.Keys.label('interact'))}</kbd>`;
  const need = w ? I.gatherSkill(w.tier) : 0;
  let here;
  if (!w) here = '<p class="trade-note">You are not by the water. Rivers, lakes and ponds are marked blue on the map; the town has a river of its own.</p>';
  else {
    const odds = I.fishOdds(w.tier, w.water, Math.max(skill, need)), tot = Object.values(odds).reduce((a, b) => a + b, 0), top = Math.max(...Object.values(odds)), short = known && skill < need;
    here = `<h4>This water: ${esc((WATER[w.water] || WATER.lake).toLowerCase())}, tier ${w.tier}</h4>${short ? `<p class="fishneed">It takes Fishing ${need} to get a bite here. You have ${skill}.</p>` : ''}
      <div class="fishodds">${Object.entries(odds).map(([c, v]) => { const id = I.fishOf(w.tier, c), m = I.MATERIALS[id]; return `<div data-fish="${id}"><i>${UI.itemIcon({ type: 'mat', id }, { source: 'fishing' })}</i><span><b>${esc(m.name)}</b><small>${KIND[c]} · ${m.fair}g</small></span><u><s style="width:${(100 * v / top).toFixed(0)}%"></s></u><em>${(100 * v / tot).toFixed(v / tot < 0.1 ? 1 : 0)}%</em></div>`; }).join('')}</div>`;
  }
  const how = `<ol class="fishhow"><li>Stand by any water and press ${key} to cast.</li><li>Watch the bobber. A bite comes in ${I.FISHING.waitMin} to ${I.FISHING.waitMax} seconds.</li><li>When it goes under, press ${key} again within ${I.FISHING.biteSecs} seconds.</li></ol>
    <p class="trade-note">Every catch and its skill come from the water: tier 1 asks for nothing, each tier after it ${I.gatherSkill(2)} more. Skill over that means less junk and more prizes. Sell fish from a fridge or a shelf, or cook them.</p>`;
  return `${known ? skillBar('Fishing', skill) : learnBox('fishing', UI.profIcon('fishing'), 'Fishing works anywhere there is water. No rod to buy: somebody left a mop handle. It sits beside your primary craft and costs you nothing to learn.')}<div class="fishcols"><div>${how}</div><div>${here}</div></div>`;
}
