// The vendor: sell on the left tray, buy on the right. The camera turns so the vendor stays in view.
import { h, icon } from './dom.js';
import { GEAR } from '../data/gear.js';
import { RARITY } from '../data/fish.js';
import { ISLAND_BY_ID } from '../data/islands.js';
import { fmtMoney, fmtKg, clamp } from '../core/util.js';
import { STATS, picture, tempts } from './cooler.js';

// turn the player so `target` sits in the free part of the screen (ndc x), used while a side panel is open
export function watch(ctx, target, ndc, near = 0) {
  const c = ctx.camera, p = ctx.player.pos, tan = Math.tan(c.fov * Math.PI / 360) * c.aspect;
  if (!p || !target) return () => {};
  return dt => {
    const wide = c.aspect > 1.1, dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz) || 1;
    if (d < near) return;
    const want = Math.atan2(-dx, -dz) + (wide ? -Math.atan(ndc * tan) : 0);
    let e = want - ctx.player.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    const k = 1 - Math.exp(-7 * dt); ctx.player.yaw += e * k;
    ctx.player.pitch += ((wide ? -0.03 : -0.32) - (d < 2 ? 0.05 : 0) - ctx.player.pitch) * k;
  };
}

export function openShop(ctx, ui) {
  const st = ctx.state, isl = ISLAND_BY_ID[ctx.world.current?.id] || ISLAND_BY_ID[st.data.island];
  if (!isl) { ui.toast('Nobody is selling anything out here'); return; }
  // with a boat of your own they stop talking about getting you one
  const hellos = st.data.phase === 2 ? isl.greetings.filter(g => !/boat|skiff|cruiser|trawler|hull|sandbar/i.test(g)) : isl.greetings;
  let line = hellos[(st.data.flags.greet = (st.data.flags.greet ?? -1) + 1) % hellos.length], tab = st.data.cooler.length ? 'sell' : 'buy';
  const speech = h('p', 'speech'), say = t => { line = t; };
  const statBars = (g, cur) => h('div', 'stats', STATS[g.kind].map(([k, l, f, max]) => {
    const a = cur.stats[k] / max, b = g.stats[k] / max, up = b > a + 1e-6, same = Math.abs(a - b) < 1e-6;
    return h('div', 'stat', h('span', '', l), h('i', { class: 'meter ' + (up ? 'up' : same ? '' : 'down'), style: `--a:${clamp(Math.min(a, b)) * 100}%;--b:${clamp(Math.max(a, b)) * 100}%` }), h('b', { class: up ? 'up' : same ? '' : 'down' }, f(g.stats[k])));
  }));
  const face = h('img', { class: 'face', alt: '' });
  // drawn once per island and cached by the vendors module; the frame waits quietly until it arrives
  import('../characters/vendors.js').then(m => m.vendorPortrait(ctx, isl.id, { w: 320, h: 400 })).then(url => { if (url) { face.onload = () => face.classList.add('on'); face.src = url; } }).catch(e => console.warn('vendor portrait', e));
  ui.openPanel({
    lead: h('div', 'face-frame', face),
    id: 'vendor', title: isl.vendorName, sub: isl.vendorTitle, className: 'p-shop side', tick: watch(ctx, ctx.world.current?.vendor, 0.64),
    render(body) {
      const d = st.data, total = st.coolerValue();
      ui.head.append(h('span', 'head-stat money big', fmtMoney(d.money)));
      const p = st.passageStatus(isl.id);
      const gear = GEAR.filter(g => g.at === isl.index && g.price > 0);
      const row = g => {
        const own = st.owns(g.id), on = d.equipped[g.kind] === g.id, can = d.money >= g.price, cur = st.gear(g.kind);
        return h('article', 'ware' + (own ? ' own' : ''), h('div', 'ware-pic', ui.studio.thumb('gear', g.id, { w: 240, h: 150 })),
          h('div', 'ware-mid', h('h4', '', g.name, g.best && !own ? h('em', '', 'needed for the boat') : null), h('p', '', g.kind === 'bait' ? tempts(ctx, g.id, isl.id) + '.' : g.desc)),
          statBars(g, cur),
          own ? h('button', { class: 'btn ' + (on ? 'quiet' : ''), disabled: on, 'data-focus': g.id, onclick() { st.equip(g.id); ui.refresh(); } }, on ? 'In use' : 'Use')
            : h('button', { class: 'btn price' + (can ? ' primary' : ''), disabled: !can, 'data-focus': g.id, onclick() { const r = st.buyGear(g.id); if (r.ok) { say(g.best ? 'Now that is a proper bit of kit. Best I have got.' : 'Good choice. Mind the hook.'); ui.toast(`${g.name} is yours, and on the line`, 'good'); } else ui.toast(r.reason, 'bad'); ui.refresh(); } }, fmtMoney(g.price)));
      };
      const sell = h('div', 'shop-sell' + (tab === 'sell' ? ' show' : ''),
        h('div', 'shop-h', h('h3', '', 'Your catch'), h('small', '', `${d.cooler.length} of ${st.coolerCap()}`)),
        h('div', { class: 'sell-list', 'data-scroll': 'sell' }, d.cooler.length ? d.cooler.map((c, i) => h('button', { class: 'sell-row', 'data-focus': 's' + i, style: `--r:${RARITY[c.rarity]?.color}`, onclick() { st.sell(i); ui.refresh(); } }, picture(ui, c, 132, 76), h('span', '', h('b', '', c.name), h('small', '', fmtKg(c.kg))), h('strong', '', fmtMoney(c.value)))).reverse()
          : h('p', 'empty-note', 'Your cooler is empty. The fish are that way.')),
        h('button', { class: 'btn wide' + (d.cooler.length ? ' primary' : ''), disabled: !d.cooler.length, 'data-focus': 'all', onclick() { const n = d.cooler.length, v = st.sellAll(); say(v > 200 * (isl.index + 1) ? 'Well, look at you. That is a real haul.' : 'Fresh enough. Here is your money.'); ui.toast(`Sold ${n} for ${fmtMoney(v)}`, 'good'); ui.refresh(); } }, d.cooler.length ? `Sell all for ${fmtMoney(total)}` : 'Nothing to sell'),
        h('div', 'food', icon('food'), h('span', '', h('b', '', isl.food.name), h('small', '', `Fills ${isl.food.restore}. You are at ${Math.round(d.hunger)}.`)),
          h('button', { class: 'btn', 'data-focus': 'food', disabled: d.money < isl.food.price || d.hunger > 97, onclick() { const r = st.buyFood(); if (r.ok) say('Eat it while it is hot.'); else ui.toast(r.reason, 'bad'); ui.refresh(); } }, fmtMoney(isl.food.price))));
      const need = p?.missing.length || 0;
      const buy = h('div', { class: 'shop-buy' + (tab === 'buy' ? ' show' : ''), 'data-scroll': 'buy' },
        [['rod', 'Rods'], ['reel', 'Reels'], ['bait', 'Bait']].map(([k, l]) => [h('h3', '', l, h('small', '', `using ${st.gear(k).name}`)), ...gear.filter(g => g.kind === k).map(row)]),
        p && d.phase !== 2 ? h('p', 'shop-note', p.done ? `You already have passage to ${ISLAND_BY_ID[p.to]?.name || 'the Open Blue'}.` : need ? `Own the best rod, reel and bait here and ${p.to === 'open' ? 'a hull of your own is for sale at the dock' : `the ${p.boat} at the dock is for sale`}. ${need} to go.` : `You have the full set. ${p.to === 'open' ? 'Your own hull' : `The ${p.boat}`} is waiting at the end of the dock for ${fmtMoney(p.price)}.`) : null);
      const T = (id, l) => h('button', { class: tab === id ? 'on' : '', onclick() { tab = id; ui.refresh(); } }, l);
      body.append(h('div', 'seg shop-tabs', T('sell', `Sell (${d.cooler.length})`), T('buy', 'Buy tackle')), sell, buy);
      speech.textContent = line;
    },
    onClose() { speech.remove(); },
  });
  ui.root.append(speech);
}
