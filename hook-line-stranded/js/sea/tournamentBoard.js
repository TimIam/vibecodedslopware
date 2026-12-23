// DOM for tournaments: live leaderboard, radio, big clock moments, the entry sheet and the podium. Uses css/ui.css
// variables and buttons.
import { fmtMoney } from '../core/util.js';
import { trophyCanvas } from './tournamentTrophies.js';
import { TOURNAMENTS, RIVALS, HULLS, HULL_NAMES } from './tournamentData.js';
import { fmtScore, CREW } from './tournamentEngine.js';

const CSS = `
#ui.tn-live .hud .tl,#ui.tn-live .hint,#ui.tn-live .sea-stock{opacity:0!important;visibility:hidden}
#ui .tn-board{position:absolute;left:var(--pad,18px);top:var(--pad,18px);width:20rem;max-width:44vw;color:var(--foam);opacity:0;transform:translateX(-24px);transition:opacity .35s,transform .35s;pointer-events:none}
#ui .tn-board.on{opacity:1;transform:none}
#ui .tn-head{display:flex;align-items:center;gap:.8rem;padding:.55rem .9rem .5rem;background:var(--tray);border-radius:10px 10px 0 0;box-shadow:inset 0 1px 0 #ffffff1c}
#ui .tn-head h3{font:700 1.3rem/1.05 var(--head);flex:1;margin:0}#ui .tn-head h3 small{display:block;font:500 .84rem/1.2 Barlow,sans-serif;margin-top:.12rem}
#ui .tn-clock{font:700 2.2rem/1 var(--head);min-width:4.2rem;text-align:right}
#ui .tn-rows{position:relative;background:#0a1f23d9;overflow:hidden}
#ui .tn-row{position:absolute;left:0;right:0;top:0;height:2.05rem;display:grid;grid-template-columns:1.5rem .55rem 1fr auto;gap:.5rem;align-items:center;padding:0 .9rem 0 .6rem;font-weight:600;transition:transform .55s cubic-bezier(.3,1.3,.5,1),background .6s}
#ui .tn-row i{font:700 1.05rem/1 var(--head);text-align:right;color:var(--mute)}#ui .tn-row u{width:.55rem;height:1.1rem;border-radius:2px;background:var(--c)}
#ui .tn-row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ui .tn-row b{font-weight:700}
#ui .tn-row.you{background:var(--float);color:var(--float-ink)}#ui .tn-row.you i{color:inherit}#ui .tn-row.first i{color:var(--brass)}#ui .tn-row.you.first i{color:inherit}
#ui .tn-row.bump{animation:tnbump .9s}@keyframes tnbump{0%{background:var(--brass);color:var(--ink)}}
#ui .tn-row.out{opacity:.5}#ui .tn-row.out span{text-decoration:line-through}
#ui .tn-foot{padding:.5rem .9rem .6rem;background:var(--tray);border-radius:0 0 10px 10px;font-weight:600;font-size:.96rem}#ui .tn-foot small{display:block;font-weight:500}
#ui .tn-radio{margin-top:.6rem;padding:.55rem .85rem;background:var(--paper);color:var(--pen);border-radius:9px;font-weight:600;line-height:1.3;opacity:0;transform:translateY(-6px);transition:.25s;box-shadow:0 4px 18px #0216}#ui .tn-radio.on{opacity:1;transform:none}
#ui .tn-radio b{display:block;font:700 .98rem/1.2 var(--head)}#ui .tn-radio b::before{content:"";display:inline-block;width:.6rem;height:.6rem;border-radius:50%;background:var(--c);margin-right:.4rem;box-shadow:0 0 0 1px #0004}
#ui .tn-board.last .tn-head{background:#7c241a}#ui .tn-board.last .tn-clock{animation:tnbeat 1s infinite}@keyframes tnbeat{0%{transform:scale(1.14)}40%{transform:none}}
#ui .tn-edge{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 1.2s;box-shadow:inset 0 0 9rem #7c241acc}#ui .tn-edge.on{opacity:1}
#ui .tn-call{position:absolute;left:0;right:0;top:27%;text-align:center;pointer-events:none;text-shadow:0 2px 3px #021a,0 0 40px #021b;opacity:0;transition:opacity .25s;padding:0 1rem}#ui .tn-call.on{opacity:1}
#ui .tn-call b{display:block;font:700 clamp(3rem,11vmin,7.5rem)/.95 var(--head)}#ui .tn-call span{font-size:1.3rem;font-weight:600}#ui .tn-call.pop b{animation:tnpop .45s cubic-bezier(.2,1.6,.4,1)}@keyframes tnpop{from{transform:scale(1.7)}}
#ui.has-panel .tn-board,#ui.has-panel .tn-call,#ui[data-mode=catch] .tn-call{opacity:0}
@media (max-height:760px){#ui[data-mode=catch] .tn-board{opacity:0}} /* on a short screen the board would sit on the catch card */
#ui .panel.tn-panel{height:fit-content;max-height:94%}#ui .tn-entry{display:grid;grid-template-columns:19rem 1fr;gap:1.6rem}
#ui .tn-list{display:flex;flex-direction:column;gap:.3rem}#ui .tn-list button{display:grid;grid-template-columns:2rem 1fr;gap:.1rem .7rem;text-align:left;padding:.65rem .8rem;border-radius:8px}#ui .tn-list button:hover{background:var(--tray2)}
#ui .tn-list button.on{background:var(--paper);color:var(--pen)}#ui .tn-list button.on small{color:#46646a}#ui .tn-list .n{grid-row:span 2;font:700 1.9rem/1 var(--head);align-self:center;color:var(--mute)}#ui .tn-list button.on .n{color:inherit}#ui .tn-list b{font:700 1.22rem/1.1 var(--head)}#ui .tn-list .shut b{color:var(--mute)}
#ui .tn-main{display:grid;grid-template-columns:1fr auto;gap:0 1.4rem;align-content:start;min-width:0}#ui .tn-main h3{font:700 2.6rem/1 var(--head)}#ui .tn-main .by{color:var(--mute);margin:.25rem 0 .7rem}#ui .tn-main .pitch{font-size:1.12rem;max-width:32rem}
#ui .tn-trophy{display:block;grid-row:1/4;grid-column:2;width:14rem!important;height:16.3rem!important}
#ui .tn-money{display:flex;gap:1.6rem;margin:1rem 0 .2rem;flex-wrap:wrap}#ui .tn-money div{font:700 1.65rem/1 var(--head)}#ui .tn-money small{display:block;font:500 .88rem/1.3 Barlow,sans-serif}
#ui .tn-field{grid-column:1/-1;margin-top:.9rem;border-top:1px solid var(--line);display:grid;grid-template-columns:1fr 1fr;gap:0 1.6rem}#ui .tn-field li{padding:.45rem 0;border-bottom:1px solid var(--line);display:grid;grid-template-columns:.6rem 1fr;gap:0 .7rem;align-items:center}#ui .tn-field u{grid-row:span 2;width:.6rem;height:1.9rem;border-radius:2px;background:var(--c)}#ui .tn-field small{line-height:1.25}
#ui .tn-go{grid-column:1/-1;display:flex;gap:1rem;align-items:center;margin-top:1.1rem}#ui .tn-go p{color:var(--mute);line-height:1.3}#ui .tn-go .no{color:var(--bad)}
#ui .tn-res{display:grid;grid-template-columns:1.25fr 1fr;gap:2rem}#ui .tn-pod{position:relative;display:grid;grid-template-columns:1fr 1.1fr 1fr;align-items:end;gap:.4rem;height:23rem}
#ui .tn-step{display:flex;flex-direction:column;justify-content:flex-end;text-align:center;height:100%}#ui .tn-step b{font-weight:700;line-height:1.15}#ui .tn-step.you b{color:#ffb79e}#ui .tn-step em{font-style:normal;color:var(--mute);margin:.1rem 0 .45rem}
#ui .tn-step div{height:var(--h);background:linear-gradient(#1f4b54,var(--tray2));border-radius:8px 8px 0 0;font:700 3.4rem/1 var(--head);padding-top:.8rem;box-shadow:inset 0 3px 0 var(--m);color:var(--m);animation:tnrise .7s var(--d) cubic-bezier(.2,.9,.3,1.1) both}@keyframes tnrise{from{height:0;padding-top:0;color:transparent}}
#ui .tn-res .tn-trophy{margin:0 auto .2rem;width:9.5rem!important;height:11rem!important}
#ui .tn-res h3{font:700 2.7rem/1 var(--head)}#ui .tn-prize{font:700 2.1rem/1 var(--head);color:var(--brass);margin:.7rem 0 .2rem}#ui .tn-quote{margin:.9rem 0;padding:.6rem .85rem;background:var(--paper);color:var(--pen);border-radius:9px;font-weight:600}#ui .tn-quote small{color:#46646a;display:block}
#ui .tn-rest{border-top:1px solid var(--line);margin:.8rem 0 1.1rem!important}#ui .tn-rest li{display:grid;grid-template-columns:1.4rem 1fr auto;gap:.6rem;padding:.32rem 0;border-bottom:1px solid var(--line)}#ui .tn-rest .you{color:#ffb79e;font-weight:700}#ui .tn-rest .out{opacity:.55}
@media (max-width:820px),(max-height:480px){#ui .tn-board{width:15rem}#ui .tn-radio{display:none}#ui .tn-entry{grid-template-columns:1fr;height:auto}#ui .tn-list{flex-direction:row;overflow:auto}#ui .tn-list button{min-width:11rem}#ui .tn-res{grid-template-columns:1fr}#ui .tn-pod{height:18rem}#ui .tn-field{grid-template-columns:1fr}#ui .tn-main .tn-trophy{width:7rem!important;height:8.2rem!important}}
@media (prefers-reduced-motion:reduce){#ui .tn-board *,#ui .tn-call *,#ui .tn-step div{animation:none!important}}`;

const el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
const TIER = ['gold', 'silver', 'bronze'], TIER_COL = ['#f0c96a', '#d6e0e4', '#d2905f'];
const FORMAT = { best3: 'Three heaviest fish', count: 'Most fish', biggest: 'Heaviest single fish', slam: 'Points, each species once', total: 'Total weight' };
export const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function createBoard(ctx) {
  if (!document.getElementById('tn-css')) { const s = el('style'); s.id = 'tn-css'; s.textContent = CSS; document.head.append(s); }
  const root = ctx.ui?.root instanceof HTMLElement ? ctx.ui.root : document.getElementById('ui');
  const board = el('div', 'tn-board'), head = el('div', 'tn-head'), title = el('h3'), time = el('div', 'tn-clock'), rowsEl = el('div', 'tn-rows'), foot = el('div', 'tn-foot'), radio = el('div', 'tn-radio'), edge = el('div', 'tn-edge'), call = el('div', 'tn-call');
  head.append(title, time); board.append(head, rowsEl, foot, radio); root.append(edge, board, call); radio.setAttribute('aria-live', 'polite');
  const rows = new Map(); let callT = 0, radioT = 0, queue = [], shown = '';
  const api = {
    show(tour) { root.classList.add('tn-live'); board.classList.add('on'); board.classList.remove('last'); rowsEl.innerHTML = ''; rows.clear(); queue = []; title.textContent = tour.short; title.append(el('small', '', FORMAT[tour.format])); },
    hide() { root.classList.remove('tn-live'); board.classList.remove('on', 'last'); edge.classList.remove('on'); radio.classList.remove('on'); queue = []; },
    last(on) { board.classList.toggle('last', on); edge.classList.toggle('on', on); },
    time(text) { if (shown !== text) time.textContent = shown = text; },
    rows(list, format) {
      rowsEl.style.height = `${list.length * 2.05}rem`;
      list.forEach((r, i) => {
        let e = rows.get(r.id); if (!e) { e = el('div', 'tn-row' + (r.you ? ' you' : '')); e.style.setProperty('--c', r.color); e.append(el('i'), el('u'), el('span', '', r.name), el('b')); rows.set(r.id, e); rowsEl.append(e); }
        const s = r.out ? 'OUT' : fmtScore(format, r.score), b = e.lastChild;
        if (b.textContent && b.textContent !== s) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
        b.textContent = s; e.firstChild.textContent = i + 1; e.style.transform = `translateY(${i * 2.05}rem)`; e.classList.toggle('first', i === 0 && r.score > 0); e.classList.toggle('out', !!r.out);
      });
    },
    foot(main, sub) { foot.textContent = main; if (sub) foot.append(el('small', '', sub)); },
    unsay(tag) { queue = queue.filter(m => m.tag !== tag); },
    say(name, color, text, urgent = false, tag = '') { const m = { name, color, text, tag }; if (urgent) { queue = [m]; radioT = 0; } else if (queue.length < 2) queue.push(m); },
    call(text, sub = '', secs = 2.2) { call.innerHTML = ''; call.append(el('b', '', text), el('span', '', sub)); call.classList.remove('pop'); void call.offsetWidth; call.classList.add('on', 'pop'); callT = secs; },
    update(dt) {
      if (callT > 0 && (callT -= dt) <= 0) call.classList.remove('on');
      if ((radioT -= dt) <= 0) { const m = queue.shift(); if (m) { radio.innerHTML = ''; radio.append(el('b', '', m.name), document.createTextNode(m.text)); radio.style.setProperty('--c', m.color); radio.classList.add('on'); radioT = 2.6 + m.text.length * 0.035; } else if (radioT < -0.4) radio.classList.remove('on'); }
    },

    // info: { best(id) -> trophy|null, open(t) -> '' | reason, defaultId, enter(id) }
    entry(info) {
      let pick = info.defaultId, troph = null; const drop = () => { troph?.dispose(); troph = null; };
      ctx.ui.openPanel({ id: 'tournaments', title: 'Tournaments', sub: 'Pay the fee, beat the field, take the cup.', className: 'tn-panel', onClose: drop, render(body, ui) {
        drop(); body.innerHTML = ''; const wrap = el('div', 'tn-entry'), list = el('div', 'tn-list'), main = el('div', 'tn-main'), t = TOURNAMENTS.find(x => x.id === pick), best = info.best(pick), why = info.open(t);
        TOURNAMENTS.forEach((x, i) => { const b = el('button', (x.id === pick ? 'on ' : '') + (info.locked(x) ? 'shut' : '')), won = info.best(x.id); b.append(el('span', 'n', i + 1), el('b', '', x.short), el('small', '', won ? `Best: ${ORD[won.place - 1]}` : info.locked(x) ? 'Not invited yet' : `Entry ${fmtMoney(x.fee)}`)); b.dataset.focus = x.id; b.onclick = () => { pick = x.id; ctx.events.emit('sfx', { name: 'ui_click' }); ui.refresh(); }; list.append(b); });
        const crew = Object.entries(CREW).filter(([id]) => ctx.state.data.modules.includes(id)).map(([, c]) => c.label.toLowerCase());
        const a = el('div'); a.append(el('h3', '', t.name), el('p', 'by', `${FORMAT[t.format]}. ${t.minutes} minutes. Judge: ${t.hostName}`), el('p', 'pitch', t.pitch));
        const m = el('div', 'tn-money'); for (const [v, l] of [[fmtMoney(t.fee), 'Entry'], [fmtMoney(t.prizes[0]), '1st'], [fmtMoney(t.prizes[1]), '2nd'], [fmtMoney(t.prizes[2]), '3rd'], [`${t.band[0]} to ${t.band[1]} ${{ count: 'fish', slam: 'points' }[t.format] || 'kg'}`, 'Usually wins it']]) { const d = el('div', '', v); d.append(el('small', '', l)); m.append(d); }
        troph = trophyCanvas(t.id, best ? TIER[best.place - 1] : 'none', { w: 240, h: 280 }); troph.canvas.title = t.trophy;
        const field = el('ul', 'tn-field'); for (const id of t.rivals) { const v = RIVALS[id], li = el('li'); li.style.setProperty('--c', v.color); li.append(el('u'), el('b', '', v.name), el('small', '', v.title)); field.append(li); }
        const go = el('div', 'tn-go'), btn = el('button', 'btn primary big', `Enter for ${fmtMoney(t.fee)}`); btn.disabled = !!why; btn.dataset.focus = 'go'; btn.onclick = () => info.enter(t.id);
        go.append(btn, el('p', why ? 'no' : '', why || (crew.length ? `Your ${crew.join(' and ')} fish for you while the clock runs.` : 'Rod holders and outriggers would fish extra lines for you here.')));
        main.append(troph.canvas, a, m, field, go); wrap.append(list, main); body.append(wrap);
      } });
    },
    results(o) {
      const mine = o.place <= 3 ? trophyCanvas(o.tour.id, TIER[o.place - 1], { w: 240, h: 280 }) : null;
      ctx.ui.openPanel({ id: 'tn-results', title: o.tour.name, sub: 'Official results', className: 'tn-panel', onClose: () => { mine?.dispose(); o.done(); }, render(body, ui) {
        const w = el('div', 'tn-res'), pod = el('div', 'tn-pod'), side = el('div');
        for (const p of [1, 0, 2]) { const r = o.rows[p], s = el('div', 'tn-step' + (r?.you ? ' you' : '')), bar = el('div', '', p + 1); s.style.cssText = `--h:${[62, 44, 32][p] * 0.12}rem;--m:${TIER_COL[p]};--d:${[0.9, 0.5, 0.15][p]}s`; if (r?.you && mine) s.append(mine.canvas); s.append(el('b', '', r ? r.name : ''), el('em', '', r ? fmtScore(o.tour.format, r.score) : ''), bar); pod.append(s); }
        side.append(el('h3', '', o.place === 1 ? (o.tour.final ? 'Champion of the Open Blue' : 'You won!') : o.place <= 3 ? `${ORD[o.place - 1]} place` : `${ORD[o.place - 1]}. No trophy this time.`));
        if (o.prize) side.append(el('div', 'tn-prize', `+${fmtMoney(o.prize)}`)); if (o.boot) side.append(el('p', '', `Golden Boot award for hauling up rubbish: +${fmtMoney(o.boot)}`));
        if (o.note) side.append(el('p', '', o.note));
        const q = el('div', 'tn-quote', o.quote.text); q.prepend(el('small', '', o.quote.name)); side.append(q);
        const rest = el('ul', 'tn-rest'); o.rows.forEach((r, i) => { if (i < 3) return; const li = el('li', (r.you ? 'you ' : '') + (r.out ? 'out' : '')); li.append(el('span', '', i + 1), el('span', '', r.name), el('b', '', r.out ? 'Disqualified' : fmtScore(o.tour.format, r.score))); rest.append(li); }); side.append(rest);
        const b = el('button', 'btn primary big', o.tour.final && o.place === 1 ? 'Lift the cup' : 'Back to the water'); b.onclick = () => ui.closePanel(); side.append(b); w.append(pod, side); body.append(w);
      } });
    },
    confirm(name, yes) { ctx.ui.openPanel({ id: 'tn-quit', title: `Leave the ${name}?`, sub: 'You lose the entry fee. The rivals will talk.', render(body, ui) { const g = el('div', 'tn-go'), a = el('button', 'btn primary big', 'Keep fishing'), b = el('button', 'btn danger big', 'Withdraw'); a.onclick = () => ui.closePanel(); b.onclick = () => { ui.closePanel(); yes(); }; g.append(a, b); body.append(g); } }); },
  };
  return api;
}
export const hullOk = (have, need) => { const i = HULLS.indexOf(have); return i < 0 || i >= HULLS.indexOf(need); };
export { HULL_NAMES, TIER };
