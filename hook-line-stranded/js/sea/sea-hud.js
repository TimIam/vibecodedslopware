// The boat's own instruments: compass strip, speed, materials and goal, and the full-screen sheet used by the
// shipyard, chart and harbour. Quiet, brass-on-deep-blue; follows css/ui.css variables where they exist.
import { fmtMoney } from '../core/util.js';
import { MATS } from './sea-data.js';

const CSS = `
#ui .sea{position:absolute;inset:0;pointer-events:none;font-variant-numeric:tabular-nums;color:var(--foam,#eef5ef);--gold:var(--brass,#f0c96a);font-size:15px;line-height:1.35}
#ui .sea [hidden]{display:none!important}
#ui .sea-compass{position:absolute;top:14px;left:50%;transform:translateX(-50%);width:min(560px,46vw);height:58px}
#ui .sea-compass canvas{width:100%;height:100%;display:block}
#ui .sea-helm{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:flex;gap:22px;align-items:center;padding:9px 20px;border-radius:12px;background:#0f2b30d9;box-shadow:0 0 0 1px #e9b86133,0 8px 26px #0007}
#ui .sea-helm b{font:700 25px/1 var(--head,Georgia)}#ui .sea-helm small{opacity:.72;display:block;font-size:12px}
#ui .sea-thr{width:120px;height:7px;border-radius:9px;background:#ffffff1c;position:relative;overflow:hidden}#ui .sea-thr i{position:absolute;top:0;bottom:0;left:23%;width:0;background:var(--gold);border-radius:9px}
#ui .sea-keys{font-size:12.5px;opacity:.85;white-space:nowrap}#ui .sea kbd{font:700 11px/1 Barlow,system-ui;padding:3px 6px;border-radius:5px;background:#f3ead6;color:#10262f;margin-right:3px}
#ui .sea-stock{position:absolute;right:18px;top:50%;transform:translateY(-50%);width:214px;padding:13px 15px;border-radius:12px;background:#0f2b30c4;box-shadow:0 0 0 1px #e9b86126}
#ui .sea-stock h4{margin:0 0 2px;font:700 16px/1.2 var(--head,Georgia)}#ui .sea-stock p{margin:0 0 8px;font-size:12px;opacity:.72}
#ui .sea-row{display:grid;grid-template-columns:18px 1fr auto;gap:8px;align-items:center;padding:3px 0;font-size:13px}#ui .sea-row svg{width:17px;height:17px;color:var(--gold)}
#ui .sea-row.ok span:last-child{color:#9fe0a6}#ui .sea-row.bump{animation:seabump .7s}@keyframes seabump{30%{transform:scale(1.09);color:#ffe2a0}}
#ui .sea-ready{margin-top:8px;color:#ffe2a0;font-weight:600;font-size:13px}
#ui .sea-note{position:absolute;left:50%;top:92px;transform:translateX(-50%);text-align:center;text-shadow:0 1px 8px #000b;transition:opacity .5s;opacity:0}#ui .sea-note b{display:block;font:700 27px/1.15 var(--head,Georgia)}#ui .sea-note span{font-size:14px;opacity:.9}#ui .sea-note.on{opacity:1}
#ui .sea-done{position:absolute;left:18px;bottom:22px;max-width:min(380px,calc(100vw - min(520px,94vw) - 36px));padding:11px 15px;border-radius:10px;background:#0f2b30e6;box-shadow:0 0 0 1px #e9b86155,0 8px 26px #0007;font-weight:600;opacity:0;transform:translateY(6px);transition:opacity .3s,transform .3s}#ui .sea-done.on{opacity:1;transform:none}
#ui .sea-banner{position:absolute;inset:0;display:grid;place-content:center;text-align:center;opacity:0;transition:opacity .7s;text-shadow:0 2px 24px #000c}#ui .sea-banner.on{opacity:1}#ui .sea:has(.sea-page) .sea-banner{right:min(520px,50vw);place-content:start center;padding-top:9vh}#ui .sea:has(.sea-sheet) .sea-note{display:none}
#ui .sea-banner b{font:700 74px/1.05 var(--head,Georgia)}#ui .sea-banner span{font-size:18px;margin-top:8px}
#ui .sea-sheet{position:absolute;inset:0;pointer-events:auto;display:flex;justify-content:flex-end;animation:seain .25s}@keyframes seain{from{opacity:0}}
#ui .sea-page{width:min(520px,94vw);height:100%;box-sizing:border-box;padding:22px 24px 20px;overflow:auto;background:var(--tray,#0f2b30);box-shadow:-1px 0 0 #e9b8613d,-20px 0 60px #0008;scrollbar-color:#e9b86166 transparent}
#ui .sea-page h2{font:700 31px/1.1 var(--head,Georgia);margin:0}#ui .sea-page h3{font:700 17px/1.2 var(--head,Georgia);margin:22px 0 9px;color:var(--gold)}#ui .sea-page p{margin:5px 0 0;opacity:.82}
#ui .sea-x{position:absolute;top:16px;right:18px;width:36px;height:36px}
#ui .sea button{font:700 15px/1 Barlow,system-ui;color:var(--float-ink,#2a0c02);background:var(--float,#ff6a3d);border:0;border-radius:8px;padding:11px 15px;cursor:pointer;transition:filter .15s,transform .1s}#ui .sea button:hover{filter:brightness(1.12)}#ui .sea button:active{transform:translateY(1px)}
#ui .sea button:focus-visible{outline:2px solid #fff;outline-offset:2px}#ui .sea button:disabled{background:#ffffff17;color:#f3ead699;cursor:default;filter:none}#ui .sea button.quiet{background:#ffffff14;color:#f3ead6}
#ui .sea-card{display:grid;grid-template-columns:44px 1fr auto;gap:4px 13px;align-items:center;padding:12px 0;border-top:1px solid #ffffff14}#ui .sea-card>svg{width:40px;height:40px;color:var(--gold);grid-row:span 2}#ui .sea-card b{font-size:15.5px}#ui .sea-card em{font-style:normal;opacity:.74;font-size:13px;display:block}#ui .sea-card.have{opacity:.62}#ui .sea-card.far{opacity:.5}
#ui .sea-cost{display:flex;flex-wrap:wrap;gap:4px 11px;font-size:12.5px;grid-column:2/-1}#ui .sea-cost span{display:inline-flex;gap:4px;align-items:center}#ui .sea-cost svg{width:13px;height:13px;opacity:.85}#ui .sea-cost .no{color:#ff9c80}
#ui .sea-hull{padding:16px;border-radius:12px;background:#e9b8611a;box-shadow:inset 0 0 0 1px #e9b86155;margin-top:16px}#ui .sea-hull b{font:700 22px/1.15 var(--head,Georgia);display:block}#ui .sea-hull .sea-cost{margin:10px 0 12px}#ui .sea-hull button{width:100%;padding:14px}
#ui .sea-steps{display:flex;gap:5px;margin-top:13px}#ui .sea-steps i{flex:1;height:5px;border-radius:5px;background:#ffffff1c}#ui .sea-steps i.on{background:var(--gold)}
#ui .sea-stats{display:flex;gap:20px;margin-top:12px}#ui .sea-stats div{font-size:12.5px;opacity:.9}#ui .sea-stats b{display:block;font:700 20px/1.1 var(--head,Georgia)}
#ui .sea-chart{margin:auto;position:relative;width:min(1080px,92vw,calc((100vh - 170px)*1.25))}#ui .sea-chart canvas{width:100%;display:block;border-radius:6px;box-shadow:0 24px 80px #000a;cursor:crosshair}
#ui .sea-chart .bar{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-top:12px;background:var(--tray,#0f2b30);border-radius:10px;padding:10px 14px}#ui .sea-chart .bar{flex-wrap:wrap}#ui .sea-chart .bar>span{flex:1 1 15rem}#ui .sea-chart .bar>div{display:flex;gap:8px;flex:none;margin-left:auto}#ui .sea-chart .bar button{white-space:nowrap}
#ui .sea-list{display:grid;gap:9px;margin-top:14px}#ui .sea-list button{display:flex;justify-content:space-between;gap:12px;padding:14px 16px;text-align:left}
#ui .sea-buy{display:grid;grid-template-columns:22px 1fr auto auto;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #ffffff14}#ui .sea-buy svg{width:20px;height:20px;color:var(--gold)}
@media(max-width:760px){#ui .sea-done{left:8px;right:8px;bottom:8px;max-width:none;z-index:2;font-size:13px}#ui .sea-stock{top:112px;right:10px;transform:none;width:132px;padding:7px 9px;font-size:11px}#ui .sea-stock h4{font-size:14px}#ui .sea-stock p{display:none}#ui .sea-banner b{font-size:38px}#ui .sea-keys{display:none}#ui .sea-compass{width:60vw}}
`;
const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const ICON = {
  money: I('<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-1-1.5-1.5-2.8-1.5-1.600 0-2.800.8-2.800 2.100 0 3 5.800 1.400 5.800 4.300 0 1.300-1.300 2.200-3 2.200-1.500 0-2.700-.6-3.200-1.700M12 6v12"/>'),
  wood: I('<path d="M4 9l12-4 4 3-12 4zM4 9v5l4 3v-5M8 17l12-4V8"/><path d="M9.500 14.300l7-2.300"/>'), metal: I('<path d="M4 15l3-7h10l3 7zM4 15v3h16v-3M9 11.500h6"/>'), cloth: I('<path d="M5 5h11a3 3 0 010 6H5zM5 11v8h12a3 3 0 000-6"/>'), plastic: I('<path d="M8 8h8l1 3v8a2 2 0 01-2 2H9a2 2 0 01-2-2v-8zM10 8V4h4v4M7 14h10"/>'),
  sail: I('<path d="M11 3v15M11 4c5 3 7 7 7.500 12H11M9 7c-2 3-3.500 6-4 9h4M4 18.500h16l-2 2.500H6z"/>'), livewell: I('<path d="M4 8h16v11H4zM4 12c2.700-1.500 5.300 1.500 8 0s5.300 1.500 8 0M9 16c1.500-1.600 4-1.600 5.500 0-1.500 1.600-4 1.600-5.500 0zM9 16l-1.700-1.200v2.400zM8 8V5h8v3"/>'), lanterns: I('<path d="M9 7h6l1.500 3v6L15 19H9l-1.500-3v-6zM10 7V5h4v2M12 5V3M10 19v2h4v-2M12 11v4"/>'), rod_holders: I('<path d="M6 21L10 4M12 21l3-17M4 17h15M18 21l2-14"/><path d="M10 4c3 0 3 3 3 5"/>'), galley: I('<path d="M5 11h14v5a4 4 0 01-4 4H9a4 4 0 01-4-4zM3 11h18M9 7c-1-1.500 1-2 0-3.500M13 7c-1-1.500 1-2 0-3.500"/>'), outriggers: I('<path d="M12 20V9M12 14L3 4M12 14l9-10M8 20h8M3 4v8M21 4v8"/>'), engine: I('<path d="M7 9h8l3 3v5H7zM7 12H4v4h3M9 9V6h5v3M18 13h2v3h-2"/>'), engine2: I('<path d="M6 5h7l2.500 2.500V11H6zM6 7H4v2h2M8 14h7l2.500 2.500V20H8zM8 16H6v2h2"/>'), fish_finder: I('<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M7 13l3-2 3 1.500L17 10M10 21h4M12 17v4M8 7.500h3"/>'), cabin: I('<path d="M4 19v-8l4-5h8l4 5v8zM8 11h3v3H8zM14 11h3v8h-3"/>'), fighting_chair: I('<path d="M8 3l1.500 9H17l1 5M9.500 12L8 17M7 17h11M12 17v4M8 21h8M8.700 7H14"/>'), cold_hold: I('<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2"/>'), crane: I('<path d="M6 21V6l12-3M6 9l8-4.400M18 3v9M18 12a2 2 0 11-2 2M3 21h8"/>'), trophy_mast: I('<path d="M12 21V3M12 4l7 2.500-7 2.500M12 11l-6 2 6 2M8 21h8"/>'), figurehead: I('<path d="M4 20c5 0 7-4 7-8 0-4 2-7 6-7 0 3-1 4-3 4.500C15 14 13 20 4 20zM13 5l-2-2M17 5l3 1"/>'),
  hull: I('<path d="M3 13h18l-3 6H7zM12 3v10M12 4l6 6h-6"/>'), food: I('<path d="M4 12h16a8 8 0 01-16 0zM8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4"/>'),
};
export const costHTML = (d, cost) => `<div class="sea-cost">${Object.entries(cost).map(([k, n]) => { const have = k === 'money' ? d.money : d.materials[k]; return `<span class="${have >= n ? '' : 'no'}">${ICON[k]}${k === 'money' ? fmtMoney(n) : `${Math.min(have, n)}/${n}`}</span>`; }).join('')}</div>`;

export function createHud(ctx) {
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  if (!document.getElementById('sea-css')) { const s = document.createElement('style'); s.id = 'sea-css'; s.textContent = CSS; document.head.append(s); }
  const root = el('sea'), compass = el('sea-compass', '<canvas></canvas>'), helm = el('sea-helm', '<div><b data-v>0</b><small>knots</small></div><div><div class="sea-thr"><i></i></div><small style="margin-top:6px" data-t></small></div><div class="sea-keys"></div>'), stock = el('sea-stock'), note = el('sea-note'), banner = el('sea-banner'), done = el('sea-done');
  root.append(compass, helm, stock, note, banner); (ctx.ui.root || document.getElementById('ui')).append(root);
  for (const e of [compass, helm, stock]) e.hidden = true;
  const cv = compass.firstChild, g = cv.getContext('2d'); let noteT = 0, doneT = 0, sheet = null, bump = {}, last = '';
  const api = {
    root, get sheetOpen() { return sheet; },
    show({ compass: c = false, helm: h = false, stock: s = false }) { compass.hidden = !c; helm.hidden = !h; stock.hidden = !s; },
    note(title, sub = '', secs = 3.5) { note.innerHTML = `<b>${title}</b><span>${sub}</span>`; note.classList.add('on'); noteT = secs; },
    banner(title, sub, ms = 3600) { banner.innerHTML = `<b>${title}</b><span>${sub}</span>`; banner.classList.add('on'); setTimeout(() => banner.classList.remove('on'), ms); },
    // a short confirmation beside an open sheet: a toast at the top of the screen would sit on the sheet's heading
    done(text) { done.textContent = text; root.append(done); done.classList.add('on'); doneT = 3.2; },
    keys(html) { if (helm.dataset.k !== html) { helm.dataset.k = html; helm.querySelector('.sea-keys').innerHTML = html; } },
    speed(v, thr, label) { helm.querySelector('[data-v]').textContent = Math.round(Math.abs(v) * 1.94); const i = helm.querySelector('i'); i.style.left = thr < 0 ? `${23 + thr * 77}%` : '23%'; i.style.width = `${Math.abs(thr) * 77}%`; const l = helm.querySelector('[data-t]'); if (l.textContent !== label) l.textContent = label; },
    // marks: [{x,z,label,color,big}] ; heading = yaw (0 looks +Z, which the chart calls north)
    compass(pos, yaw, marks) {
      const W = compass.clientWidth, H = compass.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!W) return; if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const mid = W / 2, span = 1.25, X = a => { a = Math.atan2(Math.sin(a), Math.cos(a)); return mid - a / span * mid; };
      const fade = x => Math.max(0, 1 - Math.pow(Math.abs(x - mid) / mid, 3)); g.textAlign = 'center'; g.shadowColor = '#000c'; g.shadowBlur = 5;
      for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, x = X(a - yaw); if (x < 0 || x > W) continue; g.globalAlpha = fade(x) * (i % 6 ? 0.45 : 0.95); g.fillStyle = '#f3ead6'; if (i % 6) g.fillRect(x - 0.5, 9, 1, i % 3 ? 5 : 8); else { g.font = '700 17px "Barlow Condensed",Georgia'; g.fillText(['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'][i / 6], x, 18); } }
      const narrow = W < 330, seen = []; const turn = q => Math.abs(Math.atan2(Math.sin(Math.atan2(q.x - pos.x, q.z - pos.z) - yaw), Math.cos(Math.atan2(q.x - pos.x, q.z - pos.z) - yaw))); for (const q of [...marks].sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0) || turn(a) - turn(b))) {
        const dx = q.x - pos.x, dz = q.z - pos.z, d = Math.hypot(dx, dz); let x = X(Math.atan2(dx, dz) - yaw); const off = x < 8 || x > W - 8; if (off && !q.big) continue; x = Math.min(W - 9, Math.max(9, x));
        g.globalAlpha = q.big ? 1 : fade(x) * 0.95; g.fillStyle = q.color || '#e9b861'; g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 5, 30); g.lineTo(x, 36); g.lineTo(x - 5, 30); g.fill();
        if (q.label) { // one name per stretch of the strip, measured, so nothing overlaps or runs off the end
          g.font = `${q.big ? 700 : 600} 13px Barlow,system-ui`; const text = `${q.label} ${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km'}`, half = g.measureText(text).width / 2 + 6, tx = Math.min(W - half, Math.max(half, x));
          if (!seen.some(([l, r]) => tx - half < r && tx + half > l) && !(narrow && seen.length)) { seen.push([tx - half, tx + half]); g.fillText(text, tx, 50); } }
      }
      g.globalAlpha = 1; g.fillStyle = '#e9b861'; g.beginPath(); g.moveTo(mid - 5, 0); g.lineTo(mid + 5, 0); g.lineTo(mid, 6); g.fill();
    },
    stock(d, goal, ready) {
      const key = JSON.stringify([d.materials, goal?.id, d.money >= (goal?.cost.money || 0), ready]); if (key === last) return; last = key;
      stock.innerHTML = goal ? `<h4>${goal.name}</h4><p>${goal.type === 'hull' ? 'Your next hull' : 'Next fitting'}</p>` : '<h4>Ship complete</h4><p>Nothing left to build</p>';
      const row = (k, text, ok) => { const r = el(`sea-row${ok ? ' ok' : ''}${bump[k] ? ' bump' : ''}`, `${ICON[k]}<span>${k === 'money' ? 'Money' : MATS[k].name}</span><span>${text}</span>`); stock.append(r); };
      if (goal?.cost.money) row('money', fmtMoney(goal.cost.money), d.money >= goal.cost.money);
      for (const k of Object.keys(MATS)) { const n = goal?.cost[k]; if (goal && !n) continue; row(k, n ? `${d.materials[k]} / ${n}` : d.materials[k], n && d.materials[k] >= n); }
      if (ready) stock.append(el('sea-ready', '<kbd>B</kbd> Ready to build')); bump = {};
    },
    bump(keys) { for (const k of keys) bump[k] = 1; last = ''; },
    open(kind, render) { api.close(); const s = el(kind === 'chart' ? 'sea-sheet center' : 'sea-sheet'); root.append(s); sheet = { el: s, kind, render: () => { const y = s.firstChild?.scrollTop; s.innerHTML = ''; render(s); if (y) s.firstChild.scrollTop = y; } }; sheet.render(); return sheet; },
    refresh() { sheet?.render(); }, close() { sheet?.el.remove(); sheet = null; },
    update(dt) { if (noteT > 0 && (noteT -= dt) <= 0) note.classList.remove('on'); if (doneT > 0 && ((doneT -= dt) <= 0 || !sheet)) done.classList.remove('on'); },
  };
  return api;
}
