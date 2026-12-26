// Aisle of the Damned: the windows and HUD of the siege endgame (docs/SIEGE.md). Built here, so index.html needs only
// css/siege.css:
//   the portal window   five doors: the four siege zones and the Understock, and the way home when you are inside one
//   the war strip       under the quest arrow, in a siege zone: the keep, its flag, gate, inner door and lord, lock and warband
//   the war table       all four keeps, what they are worth and the rules in short. Click the strip or the keeps badge
//   the flag designer   two colours, a pattern and an emblem
//   the merchant        Lost Lanyards for gear
//   createSiegeUI({ G, W, D, I, itemCard, hideCard, online }) -> { tick(dt), open(what), close(what?), isOpen(what?), mini(cx, dirOf, scale, R) }
// itemCard(ev, item, { price, label }) shows an item's card beside ev.currentTarget (main.js itemTip), hideCard() puts it away.
// Everything that changes the world is G.siege.* (js/siege/siege.js); this file asks, draws and says why not.
import * as UI from '../ui.js';
import { SIEGE_ZONES, DEPTHS, KEEPS, KEEP_IDS, WINGS, PORTAL, RULES, CURRENCY, FLAG, DEFAULT_FLAG, SIEGE_LEVEL, isSiege, validFlag } from './data.js';
import { REASON_TEXT, owns } from './rules.js';
import { flagUrl, flagOf, holderOf, newsOf, clock } from './flag-pic.js';
import { drawFlag } from './art/flag.js';
import * as Loot from './loot.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = v => Math.round((v || 0) * 100);
const DOOR = { gate: 'Gate', inner: 'Inner door' }, NEAR = 26;      // metres from a door at which the strip shows it large
const TITLES = { portal: PORTAL.name, war: 'The war table', flag: 'Your flag', merchant: 'The Lost Property Desk' };
const NAMES = { colors: ['Black', 'White', 'Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Brown', 'Grey'] };
const title = s => s[0].toUpperCase() + s.slice(1);
const flagImg = (f, cls = '') => `<img class="sg-flag ${cls}" src="${flagUrl(f)}" alt="" draggable="false">`;
// A time that runs down: only its digits are written again each second, so nothing under the pointer is rebuilt.
const until = t => `<span class="sg-clock" data-until="${t}">${clock(t - Date.now())}</span>`;

export function createSiegeUI({ G, W, D, I, itemCard, hideCard = UI.hideTip, online = () => false }) {
  const S = () => G.siege, keepOf = id => S()?.state?.keeps?.[id], who = () => S()?.who?.() || { id: null, syndicate: null };
  const mine = k => owns(k, who()), held = () => S()?.held?.() || [], zoneName = id => W.ZONE[id]?.name || (id === DEPTHS.id ? DEPTHS.name : id);
  const pvp = () => S()?.state?.ruleset === 'pvp';
  const why = r => { const t = REASON_TEXT[r?.reason] || r?.reason || r?.error || 'It did not work. Nobody wrote down why.'; return title(/[.!?]$/.test(t) ? t : t + '.'); };

  // ---------------------------------------------------------------- the four windows
  const wins = {}, notes = {}, drawn = new WeakMap();
  let anchor = null, busy = false, pressed = false, draft = null, forMe = true;
  const put = (el, html) => { if (drawn.get(el) === html) return false; const a = el.contains(document.activeElement) ? document.activeElement.dataset : null, sel = a && Object.entries(a).filter(([k]) => /^(do|id|k|v)$/.test(k)).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join(''); el.innerHTML = html; drawn.set(el, html); if (sel) el.querySelector(sel)?.focus({ preventScroll: true }); return true; };
  for (const id of Object.keys(TITLES)) {
    const el = document.createElement('div'); el.id = 'panel-siege-' + id; el.className = 'panel siege-panel front hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', TITLES[id]);
    el.innerHTML = `<header><h3>${esc(TITLES[id])}</h3><b class="x" title="Close" role="button" tabindex="0" aria-label="Close">&times;</b></header><div class="sg-body"></div><p class="sg-note" role="status"></p>`;
    const x = el.querySelector('.x'); x.onclick = () => close(id); x.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); close(id); } };
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-do]'); if (b && !b.disabled && !busy) act(b.dataset, id); });
    el.addEventListener('pointerdown', () => { pressed = true; for (const w of Object.values(wins)) w.style.zIndex = w === el ? 28 : 27; });
    document.body.appendChild(el); wins[id] = el;
  }
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { pressed = false; }), true);      // a press never loses its button to a refresh
  const isOpen = id => (id ? !wins[id].classList.contains('hidden') : Object.values(wins).some(w => !w.classList.contains('hidden')));
  function open(id) {
    if (!wins[id]) return;
    if (id === 'flag') draft = { ...(validFlag(S()?.flag?.()) ? S().flag() : DEFAULT_FLAG) };
    if (id === 'portal' || id === 'merchant') anchor = { id, zone: G.zoneId, mode: G.mode, x: G.hero?.x || 0, z: G.hero?.z || 0 };
    for (const o of Object.keys(wins)) if (o !== id && isOpen(o)) close(o, true);      // one at a time: they all stand in the middle
    notes[id] = ''; const was = isOpen(id); wins[id].classList.remove('hidden'); wins[id].style.zIndex = 28; render(id, true);
    if (!was) UI.emit('open', { id: 'siege-' + id });
  }
  // Escape (main.js): true when there was a window to close.
  function close(id, quiet) {
    let was = false;
    for (const o of id ? [id] : Object.keys(wins)) if (isOpen(o)) { was = true; wins[o].classList.add('hidden'); if (!quiet) UI.emit('close', { id: 'siege-' + o }); }
    if (was) hideCard(); return was;
  }
  const say = (id, text) => { notes[id] = text; wins[id].querySelector('.sg-note').textContent = text; };
  async function run(id, fn, done) {
    busy = true; wins[id].classList.add('busy'); say(id, '');
    let r; try { r = await fn(); } catch (e) { console.error(e); r = { ok: false, reason: 'That did not go through. Try again.' }; }
    busy = false; wins[id].classList.remove('busy');
    if (r?.ok === false || r === false) say(id, why(r)); else done?.(r);
    if (isOpen(id)) render(id, true);
  }
  function act(d, id) {
    switch (d.do) {
      case 'go': return run('portal', () => S().travel(d.id), () => close());
      case 'flag': return open('flag');
      case 'war': return open('war');
      case 'pick': draft[d.k] = +d.v; return render('flag', true);
      case 'swap': [draft.a, draft.b] = [draft.b, draft.a]; return render('flag', true);
      case 'save': return run('flag', () => S().setFlag({ ...draft }), () => say('flag', 'Flag changed. It is being sewn onto everything you hold.'));
      case 'mine': forMe = d.v === '1'; hideCard(); return render('merchant', true);
      case 'buy': return run('merchant', () => (S().buy ? S().buy(d.id) : online() ? { ok: false, reason: 'The desk is not serving yet.' } : Loot.buyWithLanyards(G, d.id)), r => say('merchant', `${r?.item?.name || stock().find(o => String(o.id) === d.id)?.item?.name || 'It'} is in your bag. No refunds, no receipts.`));
    }
  }

  // ---------------------------------------------------------------- what stands where
  const newsText = k => {
    const n = newsOf(k);
    if (n.kind === 'raid') return `<b class="bad">Warband at the gate</b> ${n.strength} of ${n.max} left, ${until(n.until)}`;
    if (n.kind === 'warning') return `<b class="bad">Warband on its way</b> ${until(n.until)}`;
    if (n.kind === 'lock') return `<span class="fine">Locked</span> ${until(n.until)}`;
    return mine(k) ? '<span class="good">Yours to hold</span>' : k?.owner ? 'Can be attacked' : 'Open to anybody with a ram';
  };
  function portalHtml() {
    const inside = isSiege(G.zoneId) && G.mode === 'field', n = held().length, down = !!S().open?.(), low = (G.char?.level || 1) < SIEGE_LEVEL;
    const door = (id, look, html, o = {}) => `<button class="sg-door ${look}" data-do="go" data-id="${id}"${o.off ? ' disabled' : ''}${o.color ? ` style="--k:${o.color}"` : ''}>${html}</button>`;
    return `<p class="hint">${S().closed ? 'The siege endgame has not opened on this server yet.' : low ? `It opens for level ${SIEGE_LEVEL}. You are level ${G.char?.level || 1}. It can wait.` : inside ? 'The other side of the same mouth. It leads on, or back.' : 'Deliveries used to come out of it. Now it only takes.'}</p><div class="sg-doors">${SIEGE_ZONES.map(z => {
      const k = keepOf(z.id), at = inside && G.zoneId === z.id;
      return door(z.id, 'zone', `${flagImg(flagOf(k))}<span class="sg-dt"><b>${esc(z.name)}</b><em>${esc(KEEPS[z.id].name)}, held by ${esc(holderOf(k).replace(/^The/, 'the').replace(/^Monsters/, 'monsters'))}</em><small>${at ? 'You are here.' : newsText(k)}</small></span>`, { off: at || low, color: KEEPS[z.id].color });
    }).join('')}</div>
      ${door(DEPTHS.id, `depths${down ? ' open' : ''}`, `<i class="sg-pips">${KEEP_IDS.map(id => `<u class="${held().includes(id) ? 'on' : ''}" style="--k:${KEEPS[id].color}"></u>`).join('')}</i><span class="sg-dt"><b>${esc(DEPTHS.name)}</b><em>${esc(DEPTHS.text)}</em><small>${G.zoneId === DEPTHS.id && inside ? 'You are here.' : down ? '<span class="good">Open.</span> All four keeps are held.' : `Shut. ${n} of ${KEEP_IDS.length} keeps held.`}</small></span>`, { off: !down || low || G.zoneId === DEPTHS.id })}
      <div class="sg-foot">${inside ? `<button class="primary" data-do="go" data-id="home">Home, to ${esc(zoneName(PORTAL.zone))}</button>` : '<span></span>'}<button data-do="war">The war table</button></div>`;
  }
  const bonusLines = b => [['Damage', `+${pct(b.damage)}%`], ['Health', `+${pct(b.health)}%`], [CURRENCY.plural, `+${pct(b.lanyards)}%`]];
  function warHtml() {
    const b = S().bonus?.() || { keeps: 0 }, R = RULES, bar = (d, name) => `<span class="sg-mini${d.hp <= 0 ? ' gone' : ''}" title="${name}: ${UI.num(d.hp)} of ${UI.num(d.max)}"><i style="width:${100 * d.hp / d.max}%"></i><em>${name}</em></span>`;
    return `<div class="sg-keeps">${KEEP_IDS.map(id => { const k = keepOf(id); return k ? `<div class="sg-keep${mine(k) ? ' mine' : ''}" style="--k:${KEEPS[id].color}">${flagImg(flagOf(k))}<div><b>${esc(KEEPS[id].name)}</b><em>${esc(zoneName(id))}</em><small>${esc(holderOf(k))}</small><small>${newsText(k)}</small></div><div class="sg-minis">${bar(k.doors.gate, 'Gate')}${bar(k.doors.inner, 'Inner')}${bar(k.lord, k.owner ? 'Steward' : 'Lord')}</div></div>` : ''; }).join('')}</div>
      <h4>What they are worth</h4><div class="sg-worth">${bonusLines(b).map(([n, v]) => `<span><b>${v}</b>${esc(n)}</span>`).join('')}<span><b>${held().length} / 4</b>keeps held</span></div>
      <p class="hint">Each keep adds ${pct(R.bonus.damage)}% damage, ${pct(R.bonus.health)}% health and ${pct(R.bonus.lanyards)}% ${esc(CURRENCY.plural)}. Four of them open the Understock.</p>
      <h4>How it is done</h4><ol class="sg-rules">
        <li>Break the gate. Then the guards. Then the inner door. Then whoever lives behind it.</li>
        <li>Stand at the flag for ${R.holdSecs} seconds without wandering off. The keep is yours, and shut to everybody for ${R.lockSecs / 60} minutes.</li>
        ${pvp() ? '<li>A keep belongs to a syndicate. Without one you can break a door, but not keep the building.</li><li>When the lock runs out, anybody may come. They have read this list too.</li>'
        : `<li>It then belongs to every player on this server, including the ones who were fishing.</li><li>Warbands come for held keeps. Kill ${R.raidStrength} raiders within ${R.raidSecs / 60} minutes, or it goes back to the monsters.</li>`}
        <li>Holders mend doors for ${R.repair.gold} gold a go. Leave a monster keep alone for ${R.resetSecs / 60} minutes and it mends itself, for free.</li></ol>
      <div class="sg-foot"><span></span><button data-do="flag">Design your flag</button></div>`;
  }
  // Who may change the flag: online the Chair of a syndicate, offline whoever is there.
  function flagRight() {
    if (!online()) return { ok: true, text: 'Nobody else is here to object, so this is up to you.' };
    const y = G.social?.syndicate; if (!y) return { ok: false, text: 'A flag belongs to a syndicate, and you are not in one. You can still try colours on.' };
    return G.social.rank?.() === 2 ? { ok: true, text: `You are the Chair of ${y.name}. This flies wherever it holds a keep.` } : { ok: false, text: `Only the Chair of ${y.name} can change the flag. You can have opinions.` };
  }
  function flagHtml() {
    const f = draft ||= { ...DEFAULT_FLAG }, may = flagRight(), now = S()?.flag?.(), same = validFlag(now) && ['a', 'b', 'pattern', 'emblem'].every(k => now[k] === f[k]);
    const swatches = k => `<div class="sg-pick" role="group" aria-label="${k === 'a' ? 'First' : 'Second'} colour">${FLAG.colors.map((c, i) => `<button class="sg-sw" data-do="pick" data-k="${k}" data-v="${i}" style="--c:${c}" aria-pressed="${f[k] === i}" aria-label="${NAMES.colors[i] || i}" title="${NAMES.colors[i] || ''}"></button>`).join('')}</div>`;
    const minis = (k, list) => `<div class="sg-pick" role="group" aria-label="${title(k)}">${list.map((n, i) => `<button class="sg-mf" data-do="pick" data-k="${k}" data-v="${i}" aria-pressed="${f[k] === i}" aria-label="${title(n)}" title="${title(n)}">${flagImg({ ...f, emblem: k === 'pattern' ? 0 : i, ...(k === 'pattern' ? { pattern: i } : { pattern: 0 }) })}</button>`).join('')}</div>`;
    return `<div class="sg-design"><div class="sg-show"><canvas width="432" height="288" aria-label="Your flag"></canvas><i></i><p>${esc(may.text)}</p></div>
      <div><h4>First colour</h4>${swatches('a')}<h4>Second colour</h4>${swatches('b')}<h4>Pattern</h4>${minis('pattern', FLAG.patterns)}<h4>Emblem</h4>${minis('emblem', FLAG.emblems)}</div></div>
      <div class="sg-foot"><button data-do="swap">Swap colours</button><button class="primary" data-do="save"${may.ok && !same ? '' : ' disabled'}>${same ? 'This is your flag' : 'Fly this flag'}</button></div>`;
  }
  const items = new Map();
  const stock = () => (Loot.MERCHANT_STOCK || []).map(o => { if (typeof o.item === 'function' && !items.has(o.id)) items.set(o.id, o.item()); return { ...o, item: items.get(o.id) || o.item }; }).filter(o => o.item);
  const lanyards = () => (G.char?.bag?.slots || []).reduce((n, it) => n + (it?.id === CURRENCY.id ? it.qty || 1 : 0), 0);
  const fits = it => it.type !== 'gear' || D.canEquip(G.char.cls, it);
  function shopHtml() {
    const have = lanyards(), all = stock(), list = forMe ? all.filter(o => fits(o.item)) : all, cls = G.classes?.[G.char.cls]?.name || G.char.cls;
    return `<div class="sg-purse"><i>${UI.itemIcon({ type: 'mat', id: CURRENCY.id, rarity: 'rare', name: CURRENCY.name })}</i><b>${UI.num(have)}</b> ${esc(have === 1 ? CURRENCY.name : CURRENCY.plural)}<span class="sg-seg"><button class="${forMe ? 'on' : ''}" data-do="mine" data-v="1" aria-pressed="${forMe}">For a ${esc(cls)}</button><button class="${forMe ? '' : 'on'}" data-do="mine" data-v="0" aria-pressed="${!forMe}">Everything</button></span></div>
      <p class="hint">Staff who went down and did not clock out. Bring back the lanyards; the gear is no use to them.</p>
      <div class="sg-stock">${list.map(o => `<div class="sg-row${UI.rarityClass(o.item)}" data-offer="${esc(o.id)}"><span class="itag sm has${UI.rarityClass(o.item)}">${UI.itemTile(o.item)}</span><span class="sg-in"><b class="r-${o.item.rarity || 'common'}">${esc(o.item.name)}</b><small>${esc([o.item.slot && title(String(o.item.slot).replace(/_/g, ' ')), o.item.ilvl && `item level ${o.item.ilvl}`, !fits(o.item) && 'not for your class'].filter(Boolean).join(' \u00b7 '))}</small></span><span class="sg-cost${have < o.cost ? ' short' : ''}">${UI.num(o.cost)}<small>${esc(o.cost === 1 ? CURRENCY.name : CURRENCY.plural)}</small></span><button data-do="buy" data-id="${esc(o.id)}"${have < o.cost ? ` disabled title="You are ${UI.num(o.cost - have)} short"` : ''}>Buy</button></div>`).join('') || `<p class="hint">${all.length ? 'Nothing here fits you. The merchant is sorry, in a general way.' : 'The shelves are bare today.'}</p>`}</div>`;
  }
  const HTML = { portal: portalHtml, war: warHtml, flag: flagHtml, merchant: shopHtml };
  function render(id, force) {
    if (!S()?.state || !G.char || (pressed && !force)) return;
    const el = wins[id], body = el.querySelector('.sg-body'), stockTop = body.querySelector('.sg-stock')?.scrollTop || 0;
    // the clocks tick by themselves: leave their digits out of what counts as a change
    const html = HTML[id](); if (el._sig === html.replace(/(class="sg-clock"[^>]*>)[^<]*/g, '$1')) return; el._sig = html.replace(/(class="sg-clock"[^>]*>)[^<]*/g, '$1');
    if (!put(body, html)) return;
    if (id === 'flag') { const c = body.querySelector('canvas'); drawFlag(c.getContext('2d'), c.width, c.height, draft); }
    if (id === 'merchant') {
      hideCard(); body.querySelector('.sg-stock').scrollTop = stockTop; const all = stock();
      body.querySelectorAll('[data-offer]').forEach(row => {
        const o = all.find(x => String(x.id) === row.dataset.offer), show = ev => itemCard?.({ currentTarget: row, clientX: ev.clientX, clientY: ev.clientY }, o.item, { hint: `${UI.num(o.cost)} ${o.cost === 1 ? CURRENCY.name : CURRENCY.plural}` });
        row.addEventListener('mouseenter', show); row.addEventListener('mouseleave', () => hideCard());
        row.addEventListener('focusin', ev => { if (ev.target.matches(':focus-visible')) show(ev); }); row.addEventListener('focusout', () => hideCard());
      });
    }
  }

  // ---------------------------------------------------------------- on the HUD
  const hud = document.querySelector('#hud'), strip = document.createElement('button'), badge = document.createElement('button'), take = document.createElement('div');
  strip.id = 'siegestrip'; strip.type = 'button'; strip.className = 'frame hidden'; strip.title = 'Open the war table'; strip.onclick = () => { strip.blur(); isOpen('war') ? close('war') : open('war'); };
  badge.id = 'siegebadge'; badge.type = 'button'; badge.className = 'hidden'; badge.onclick = () => { badge.blur(); UI.hideTip(); isOpen('war') ? close('war') : open('war'); };
  badge.onmouseenter = ev => { const b = S()?.bonus?.(); if (b) UI.showTip(ev, [{ text: `${held().length} of 4 keeps held`, color: '#ffd36b' }, { text: pvp() ? 'For your syndicate' : 'For everybody on this server', color: '#ccc' }, ...held().map(id => ({ row: [KEEPS[id].name, newsOf(keepOf(id)).kind === 'raid' ? 'under attack' : zoneName(id)] })), { rule: true }, ...bonusLines(b).map(row => ({ row }))]); };
  badge.onmousemove = ev => UI.moveTip(ev); badge.onmouseleave = () => UI.hideTip();
  take.id = 'siegetake'; take.className = 'bar cast hidden'; take.innerHTML = '<i></i><span></span>';
  (document.querySelector('#topcenter') || hud).append(strip); (document.querySelector('#unitframes') || hud).insertBefore(badge, document.querySelector('#combat-info')); hud.append(take);

  const bar = (id, name, d, o = {}) => `<div class="sg-bar ${id}${o.big ? ' big' : ''}${d.hp <= 0 ? ' gone' : ''}"><em>${name}</em><div class="bar"><i style="width:${(100 * d.hp / d.max).toFixed(1)}%"></i><span>${d.hp <= 0 ? (id === 'lord' ? 'down' : 'broken') : o.big ? `${UI.num(d.hp)} / ${UI.num(d.max)}` : Math.ceil(100 * d.hp / d.max) + '%'}</span></div></div>`;
  function stripHtml() {
    if (G.zoneId === DEPTHS.id) {
      const w = G.zone?.siege?.wingAt?.(G.hero.x, G.hero.z), name = WINGS[w]?.name, n = held().length;
      return `<div class="sg-top"><div class="sg-name"><b>${esc(name || DEPTHS.name)}</b><small>${name ? esc(DEPTHS.name) + ' \u00b7 ' : ''}${UI.num(lanyards())} ${esc(CURRENCY.plural)}${n < KEEP_IDS.length ? ' \u00b7 <span class="bad">the way in has shut behind you</span>' : ''}</small></div></div>`;
    }
    const k = keepOf(G.zoneId), K = KEEPS[G.zoneId], plan = S().here; if (!k || !K) return '';
    const near = Object.entries(plan?.doors || {}).map(([id, d]) => [id, Math.hypot(d.x - G.hero.x, d.z - G.hero.z)]).filter(d => d[1] < NEAR).sort((a, b) => a[1] - b[1])[0]?.[0];
    const lord = !near && plan?.innermost?.(G.hero.x, G.hero.z), d = near && k.doors[near], hint = d && (mine(k) ? (d.hp < d.max ? `Repairs: ${RULES.repair.gold} gold a go` : 'In one piece. Well done.') : newsOf(k).kind === 'lock' ? 'Locked: nobody can hurt it yet' : near === 'inner' && k.doors.gate.hp > 0 ? 'The gate goes first' : d.hp > 0 ? 'Hit it until it stops being a door' : '');
    return `<div class="sg-top">${flagImg(flagOf(k))}<div class="sg-name"><b>${esc(K.name)}</b><small>${esc(holderOf(k))}</small></div><div class="sg-news">${newsText(k)}</div></div>
      <div class="sg-bars">${['gate', 'inner'].map(id => bar(id, DOOR[id], k.doors[id], { big: near === id })).join('')}${bar('lord', k.owner ? 'Steward' : 'Lord', k.lord, { big: lord })}</div>${hint ? `<div class="sg-hint">${hint}</div>` : ''}`;
  }
  function hudTick() {
    const s = S(), on = !!s?.state && !!G.char && !!G.hero && G.mode === 'field' && isSiege(G.zoneId), html = on ? stripHtml() : '';
    strip.classList.toggle('hidden', !html); if (html && !(pressed && strip.matches(':active'))) put(strip, html);
    const n = s?.state && G.char ? held().length : 0, b = n ? s.bonus?.() : null; badge.classList.toggle('hidden', !b);
    if (b) put(badge, `<span class="sg-pips">${KEEP_IDS.map(id => `<u class="${held().includes(id) ? 'on' : ''}" style="--k:${KEEPS[id].color}"></u>`).join('')}</span>${n} keep${n > 1 ? 's' : ''} held <b>+${pct(b.damage)}%</b>${KEEP_IDS.some(id => held().includes(id) && newsOf(keepOf(id)).kind === 'raid') ? ' <em>under attack</em>' : ''}`);
  }
  let wait = 0;
  function tick(dt = 0.016) {
    const s = S(); if (!s) return;
    if (s.ui) { const w = s.ui; s.ui = null; if (s.state) open(w); }
    const t = s.taking; take.classList.toggle('hidden', !t);
    if (t) { take.firstChild.style.width = Math.min(100, 100 * t.t / (t.of || RULES.holdSecs)) + '%'; take.lastChild.textContent = `Taking the keep ${Math.max(0, (t.of || RULES.holdSecs) - t.t).toFixed(1)}`; }
    if ((wait -= dt) > 0) return; wait = 0.2;
    hudTick();
    if (anchor && isOpen(anchor.id) && (G.mode !== anchor.mode || G.zoneId !== anchor.zone || !G.hero?.alive || Math.hypot(G.hero.x - anchor.x, G.hero.z - anchor.z) > 8)) close(anchor.id);      // you walked away from it
    for (const id of Object.keys(wins)) if (isOpen(id) && !busy) render(id);
    const now = Date.now(); for (const c of document.querySelectorAll('.sg-clock')) { const v = clock(+c.dataset.until - now); if (c.textContent !== v) c.textContent = v; }
  }
  // The minimap (main.js drawCompass, its centre at 0, 0): walls, doors, a lava or water moat and the portal, 30 m round you.
  function mini(cx, dirOf, scale, R) {
    const Z = G.mode === 'field' && G.zone?.siege, p = Z?.portal || (G.mode === 'field' && G.zone?.siegePortal), hx = G.hero.x, hz = G.hero.z; if (!Z && !p) return;
    const [ax, ay] = dirOf(1, 0), [bx, by] = dirOf(0, 1), K = Z?.keep, k = K && keepOf(K.id), near = b => Math.abs(b.x - hx) < 60 && Math.abs(b.z - hz) < 60;
    cx.save(); cx.beginPath(); cx.arc(0, 0, R - 1, 0, 7); cx.clip(); cx.transform(ax * scale, ay * scale, bx * scale, by * scale, 0, 0); cx.translate(-hx, -hz);
    const box = (b, color) => { cx.save(); cx.translate(b.x, b.z); cx.rotate(-(b.rot || 0)); cx.fillStyle = color; cx.fillRect(-b.hw, -b.hd, 2 * b.hw, 2 * b.hd); cx.restore(); };
    if (K?.moat) { cx.beginPath(); cx.arc(K.x, K.z, (K.moat.r0 + K.moat.r1) / 2, 0, 7); cx.lineWidth = K.moat.r1 - K.moat.r0; cx.strokeStyle = Z.lava ? '#e2601e' : '#3f7fb4'; cx.stroke(); for (const b of K.moat.bridges || []) box({ ...b, hw: b.w / 2, hd: b.len / 2 }, '#e8c890'); }
    for (const w of K?.walls || (Z?.rooms && G.zone.boxes) || []) if (near(w)) box(w, '#d9c39a');
    for (const [id, d] of Object.entries(K?.doors || {})) if (near(d) && k?.doors[id].hp > 0) box(d, '#ffb040');
    if (p && near(p)) { cx.beginPath(); cx.arc(p.x, p.z, 2.6, 0, 7); cx.lineWidth = 1.2; cx.strokeStyle = '#ff7a4a'; cx.stroke(); }
    cx.restore();
  }
  return { tick, open, close: id => close(id), isOpen, mini };
}
