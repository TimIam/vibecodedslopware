// What you see while playing: money, cooler, hunger, the way off the island, prompts, hints and the fight.
import { h, icon, key } from './dom.js';
import { locationInfo, ISLAND_BY_ID } from '../data/islands.js';
import { BAITS } from '../data/gear.js';
import { fmtMoney, clamp, damp } from '../core/util.js';
import { passageMoney } from './passage.js';

// out in the Open Blue there is no dock, stall or hot meal: the same lessons point at the boat and the harbours
const atSea = c => c.ctx.world?.current?.id === 'open';
const HINTS = [
  // id, when it may show, when it is done, text
  { id: 'move', show: c => c.ctx.mode === 'walk', done: (c, s) => s.walked > 5 || c.ctx.state.data.phase === 2 || c.ctx.state.data.stats.casts > 0, text: (t, c) => t ? `Slide your left thumb to walk${atSea(c) ? ' the deck' : ''}, your right thumb to look around.` : [key('W'), key('A'), key('S'), key('D'), atSea(c) ? ' to walk the deck, mouse to look. The helm takes you places.' : ' to walk, mouse to look. Head for the end of the dock.'] },
  { id: 'cast', show: c => c.ctx.mode === 'walk', done: c => c.ctx.state.data.stats.casts > 0, text: t => t ? 'Face the water. Hold Cast, then let go.' : 'Face the water. Hold the left mouse button, then let go to cast.' },
  { id: 'wait', show: c => c.f.state === 'waiting' || c.f.state === 'nibble', done: c => c.f.state === 'fight', text: t => `Watch the float. Small dips are only nibbles. ${t ? 'Tap Hook' : 'Click'} the moment it goes under.` },
  { id: 'fight', show: c => c.f.state === 'fight', done: (c, s) => s.fought > 14, text: t => t ? 'Hold Reel. Ease off before the line goes red. Push the stick against the way it runs.' : ['Hold to reel. Ease off before the line goes red. Lean with ', key('A'), key('D'), ' against the way it runs.'] },
  { id: 'sell', show: c => c.ctx.mode === 'walk' && c.ctx.state.data.cooler.length > 0, done: c => c.ctx.state.data.stats.earned > 0, text: (t, c) => atSea(c) ? `Harbours buy your catch. Take the helm, run in close to an island and ${t ? 'tap Harbour' : 'press F'}.` : `${ISLAND_BY_ID[c.ctx.state.data.island]?.vendorName || 'The vendor'} buys fish. Find the stall and ${t ? 'tap Use' : 'press E'}.` },
  { id: 'gear', show: c => c.ctx.mode === 'walk' && !atSea(c) && c.ctx.state.data.stats.earned > 0, done: (c, s) => s.gearSeen > 9 || c.ctx.state.data.owned.length > 3, text: () => 'Better tackle holds bigger fish. The best rod, reel and bait here also get you the boat.' },
  { id: 'eat', show: c => c.ctx.mode === 'walk' && c.ctx.state.data.hunger < 45, done: c => c.ctx.state.data.hunger > 60, text: (t, c) => { const tail = atSea(c) ? ', or put into a harbour for a hot meal.' : ' or buy a hot meal.'; return t ? 'Getting hungry. Eat a fish from the cooler' + tail : ['Getting hungry. Eat a fish from the cooler ', key('I'), tail]; } },
];

export function createHud(ctx, ui) {
  const st = ctx.state, ev = ctx.events;
  const money = h('b', 'money'), delta = h('span', 'delta'), cooler = h('b'), hunger = h('i', 'hung'), where = h('b', 'where');
  const goal = h('div', 'goal'), hint = h('div', { class: 'hint', 'aria-live': 'polite' }), prompt = h('div', 'prompt'), arrive = h('div', 'arrive');
  const bait = h('button', { class: 'bait-chip', onclick: () => nextBait() });
  const dot = h('div', 'dot'), ring = h('div', { class: 'cast-ring', html: '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="46"/><circle class="v" cx="60" cy="60" r="46" pathLength="100"/></svg>' }), castM = h('b', 'cast-m'), strike = h('div', 'strike', h('i'), h('b', '', ui.touch ? 'Hook it!' : 'Click!'));
  ring.append(castM);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), line = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 600 74'); svg.setAttribute('class', 'fline'); svg.append(line);
  const fishIco = icon('fish', 'f-fish'), dist = h('b', 'f-dist'), stam = h('i'), tens = h('div', 'tension', h('i')), leanL = h('span', 'lean l', icon('left'), ui.touch ? '' : key('A')), leanR = h('span', 'lean r', ui.touch ? '' : key('D'), icon('right')), fhint = h('p', 'f-hint');
  const fight = h('div', 'fight', leanL, h('div', 'f-mid', h('div', 'f-top', svg, fishIco), tens, h('div', 'f-row', h('span', 'f-stam', h('small', '', 'Fight left'), h('em', '', stam)), dist)), leanR, fhint);
  const el = h('div', 'hud',
    h('div', 'tl', where, goal, hint),
    h('div', 'tr', h('div', 'purse', delta, money), h('div', 'mini', h('span', 'cool', icon('cooler'), cooler), h('span', 'hun', icon('food'), h('em', '', hunger)))),
    bait, dot, ring, strike, prompt, fight, arrive);

  let shown = st.data.money, seen = '', slow = 1, hintId = null, hintKey = '', tension = 0, arriveT = 0, baitT = 0, pendingArrive = null;
  const s = { walked: 0, fought: 0, gearSeen: 0 };
  const flags = () => (st.data.flags.hints ||= {});

  function nextBait() {
    const own = BAITS.filter(b => st.owns(b.id)); if (own.length < 2 || ctx.mode !== 'walk') return;
    st.equip(own[(own.findIndex(b => b.id === st.data.equipped.bait) + 1) % own.length].id); baitT = 3; ev.emit('sfx', { name: 'ui_click' });
  }
  function drawGoal() {
    const p = st.passageStatus(ctx.world?.current?.id || st.data.island), d = st.data;
    goal.innerHTML = '';
    if (!p || p.done) return; // out at sea, sea-hud shows what the boat needs
    const m = passageMoney(d, p);
    const next = [...p.missing].sort((a, b) => a.price - b.price)[0] || { name: p.boat, price: p.price, boat: true };
    goal.append(
      h('div', 'steps', p.needs.map(g => h('span', { class: p.missing.includes(g) ? '' : 'ok', title: g.name }, icon(g.kind))), h('span', { class: 'boat' + (p.ready ? ' go' : ''), title: p.boat }, icon('boat'))),
      h('p', 'need', p.missing.length ? `Best tackle here: ${3 - p.missing.length} of 3` : 'Best tackle complete'),
      h('p', 'next' + (d.money >= next.price ? ' go' : ''), h('b', '', next.name), h('span', '', d.money >= next.price ? (next.boat ? 'ready at the dock' : 'you can afford it') : `${fmtMoney(d.money)} of ${fmtMoney(next.price)}`)),
      h('i', { class: 'track', style: `--at:${clamp(d.money / next.price) * 100}%` }));
  }
  function draw() {
    const d = st.data, b = st.gear('bait');
    where.textContent = locationInfo(ctx.world?.current?.id || d.island).name;
    cooler.textContent = `${d.cooler.length}/${st.coolerCap()}`; cooler.parentNode.classList.toggle('full', d.cooler.length >= st.coolerCap());
    hunger.style.width = d.hunger + '%'; hunger.parentNode.parentNode.classList.toggle('low', d.hunger < 20);
    bait.innerHTML = ''; bait.append(icon('bait'), h('span', '', b.name), BAITS.filter(x => st.owns(x.id)).length > 1 && !ui.touch ? key('R') : '');
    drawGoal();
  }
  const dirty = () => { seen = ''; };
  for (const e of ['money', 'inventory', 'gear', 'hunger', 'location', 'reset', 'log', 'game:started']) ev.on(e, dirty);
  let dt0 = 0; ev.on('money', ({ delta: n }) => { if (!n) return; delta.textContent = (n > 0 ? '+' : '−') + fmtMoney(Math.abs(n)); delta.className = 'delta on ' + (n > 0 ? 'up' : 'down'); dt0 = 1.8; });
  ev.on('prompt', ({ text }) => { prompt.innerHTML = ''; if (text) prompt.append(ui.touch ? '' : key('E'), h('span', '', text)); prompt.classList.toggle('on', !!text); prompt.dataset.text = text || ''; });
  ev.on('location', ({ id }) => { pendingArrive = id; ui.root.dataset.loc = id; });

  function hints(dt, f) {
    const c = { ctx, f }, fl = flags();
    if (ctx.mode === 'walk') s.walked += (ctx.player?.speed || 0) * dt;
    if (f.state === 'fight') s.fought += dt;
    if (hintId === 'gear') s.gearSeen += dt;
    let cur = null;
    if (!ui.panelOpen && ['walk', 'fish'].includes(ctx.mode)) for (const x of HINTS) { if (fl[x.id]) continue; if (x.done(c, s)) { if (x.id !== 'eat' || hintId === 'eat') fl[x.id] = 1; continue; } if (x.show(c)) { cur = x; break; } }
    const id = cur?.id || null;
    const k = id ? id + (atSea(c) ? '/sea' : '') : ''; if (k !== hintKey) { hintKey = k; hintId = id; hint.classList.toggle('on', !!id); if (cur) { hint.innerHTML = ''; const t = cur.text(ui.touch, c); hint.append(...(Array.isArray(t) ? t : [t])); } }
  }
  return {
    el, get prompt() { return prompt.dataset.text; },
    update(dt, t) {
      const d = st.data, m = ctx.mode, f = ctx.fishing?.hud || {}, state = typeof f.state === 'string' ? f.state : 'idle';
      const on = !ctx.sea?.voyage && (['walk', 'fish', 'sail', 'catch'].includes(m) || (m === 'menu' && !ui.panelOpen));
      el.classList.toggle('on', on); el.classList.toggle('casting', state === 'charging'); el.classList.toggle('quiet', m === 'catch' || m === 'sail'); el.classList.toggle('fighting', state === 'fight' && m === 'fish');
      if ((slow -= dt) < 0) { slow = 0.5; seen = ''; }
      if (!seen) { seen = '1'; draw(); }
      shown = Math.abs(shown - d.money) < 0.6 ? d.money : damp(shown, d.money, 7, dt); money.textContent = fmtMoney(shown);
      if (dt0 > 0 && (dt0 -= dt) <= 0) delta.classList.remove('on');
      if (m === 'walk' && !ui.panelOpen && ctx.input.pressed('KeyR')) nextBait();
      if (baitT > 0) baitT -= dt; bait.classList.toggle('on', m === 'walk' || baitT > 0);
      // arrival card
      if (ctx.sea?.voyage) { pendingArrive = null; arriveT = 0; }
      if (pendingArrive && ['walk', 'sail'].includes(m) && !ctx.sea?.voyage) { const l = locationInfo(pendingArrive); pendingArrive = null; arrive.innerHTML = ''; arrive.append(h('h2', '', l.name), h('p', '', l.subtitle)); arriveT = 5; }
      if (arriveT > 0) { arriveT -= dt; if (ui.panelOpen || state !== 'idle') arriveT = 0; } where.classList.toggle('hush', arriveT > 0); arrive.classList.toggle('on', arriveT > 0 && arriveT < 4.7);
      // casting
      const charging = state === 'charging' && (m === 'walk' || m === 'fish');
      ring.classList.toggle('on', charging); dot.classList.toggle('on', m === 'walk' && !charging);
      if (charging) { const p = clamp(+f.power || 0); ring.style.setProperty('--p', p * 100); castM.textContent = `${Math.round(p * st.gear('rod').stats.cast)} m`; }
      strike.classList.toggle('on', state === 'bite');
      // the fight: the drawn line sags when slack, straightens and shakes as it nears breaking
      const inFight = state === 'fight' && m === 'fish'; fight.classList.toggle('on', inFight);
      if (inFight) {
        tension = damp(tension, clamp(+f.tension || 0), 14, dt);
        const far = clamp((+f.distance || 0) / Math.max(12, st.gear('rod').stats.cast)), x = 120 + far * 430, sag = (1 - tension) ** 1.6 * 48, sh = tension > 0.72 ? (tension - 0.72) * 14 * Math.sin(t * 95) : 0, y = 34 + Math.sin(t * 5) * 3 * (1 - tension) + (f.jumping ? -22 : 0);
        line.setAttribute('d', `M6 14Q${x * 0.5} ${(14 + y) / 2 + sag + sh} ${x} ${y}`);
        const col = tension < 0.55 ? `color-mix(in srgb, #ffc94d ${tension / 0.55 * 100}%, #f2f7f1)` : `color-mix(in srgb, #ff3b2f ${(tension - 0.55) / 0.35 * 100}%, #ffc94d)`;
        fight.style.setProperty('--tc', col); fight.style.setProperty('--t', tension * 100 + '%');
        fishIco.style.left = x / 6 + '%'; fishIco.style.top = y / 0.74 + '%'; fishIco.style.setProperty('--turn', `${(f.fishDir || 0) * 10 + (f.jumping ? 26 : 0)}deg`);
        fight.classList.toggle('danger', tension > 0.82); stam.style.width = clamp(+f.stamina || 0) * 100 + '%'; dist.textContent = `${(+f.distance || 0).toFixed(1)} m`;
        leanL.classList.toggle('on', f.fishDir > 0); leanR.classList.toggle('on', f.fishDir < 0);
      } else tension = 0;
      let ht = (m === 'fish' || charging) && !ui.panelOpen && typeof f.hint === 'string' ? f.hint : ''; if (ui.touch) ht = ht.replace(/ ?Click now|\.\.\. click/i, '').replace('Right-click to reel in', 'Tap Reel in to bring it back').replace('Right-click', 'Tap Reel in').replace('Release', 'Let go').replace(/ \([AD]\)/, ''); if (fhint.textContent !== ht) fhint.textContent = ht;
      if (fhint.parentNode !== (inFight ? fight : el)) (inFight ? fight : el).append(fhint);
      hints(dt, { state });
    },
  };
}
