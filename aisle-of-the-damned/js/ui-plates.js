// Aisle of the Damned: nameplate declutter. main.js still decides what every world label says and where its
// anchor is on screen; this pass runs after it each frame and decides how each one is shown:
//   - your target, bosses and champions get first choice of full-size positions
//   - plates that would cover a more important one are lifted above it (a thin leader line marks the lift),
//     then shrunk to a bare health bar, then dropped
//   - trash far from you fades, loses its name, and disappears entirely while it is at full health
//   - no plate is drawn over the HUD (round 3): one that would sit on the target frame, the unit frames, the
//     minimap, the tracker, the action bar or the chat slides to the nearest clear spot above or below that
//     frame, and is dropped when there is none in reach (the monster itself is under the frame anyway)
// Sizes are measured once per text, positions are eased, so nothing jitters while a pack shuffles around.
import * as Prefs from './ui-prefs.js';

const NEAR = 15, FAR = 23;          // world metres: full plate inside NEAR, bare bar past FAR
const PAD = 3, MAX_LIFT = 96;       // screen px (scaled by --ui)
const stats = { shown: 0, lifted: 0, mini: 0, hidden: 0, overlaps: 0, dodged: 0 };
let lastT = 0;
// the HUD's own boxes, in viewport pixels (re-read five times a second: frames come and go with targets and fights)
const HUD = ['#me', '#me-auras', '#party', '#shopbar', '#targetframe', '#questarrow', '#target-auras', '#encounter', '#toasts', '#zone', '.mapring', '#server', '#tracker', '#actionbar', '#menubar', '#chat', '#meter', '#castbar', '#prompt', '#tipcard', '#levelcard', '#cards, #cards.all .cq-list'];
let hudRects = [], hudAt = -1e9, hadTarget = false;
export function hudBoxes(now = performance.now()) {
  if (now - hudAt < 200) return hudRects;
  hudAt = now; hudRects = [];
  const hud = typeof document !== 'undefined' && document.querySelector('#hud');
  if (!hud || hud.classList.contains('hidden')) return hudRects;
  for (const sel of HUD) for (const el of document.querySelectorAll(sel)) {
    if (el.classList.contains('hidden')) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) hudRects.push({ l: r.left, r: r.right, t: r.top, b: r.bottom, hud: true });
  }
  return hudRects;
}

function importance(d, e, ctx) {
  if (!e) return d._place ? (d._quest ? 640 : 480) : 420;
  if (e === ctx.target) return 1000;
  if (e.grubb || e.boss || e.dungeonBoss) return 900;
  if (d._mark) return 850;
  if (e.rare) return 800;
  if (e.champion) return 700;
  const mine = ctx.hero && (e.autoTarget === ctx.hero.id || e.team === ctx.hero.team);
  return (mine ? 600 : 400) - Math.min(120, d._dist * 3);
}
const overlap = (a, b) => a.l < b.r + PAD && a.r > b.l - PAD && a.t < b.b + PAD && a.b > b.t - PAD;

export function layout(labels, ctx) {
  const ui = Prefs.ui.scale || 1;
  const now = performance.now(), dt = Math.min(0.25, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
  const kUp = 1 - Math.exp(-dt * 26), kDown = 1 - Math.exp(-dt * 9);
  const mode = Prefs.get('plates'), hero = ctx.hero;
  const items = [];
  for (const [key, d] of labels) {
    const c0 = key[0];
    if (!d._on || c0 === 't' || c0 === 'm') continue;       // thought bubbles and emotes float on their own
    const e = d._e || null;
    d._place = !e && (c0 === 'p' || c0 === 'r');
    d._quest = d._place && d._h && d._h.includes('qm');
    d._dist = e && hero ? Math.hypot(e.x - hero.x, e.z - hero.z) : 0;
    d._mark = !!e && d._h?.startsWith('<i class="omark');      // marked (js/orders.js): always in full
    const wkey = e ? `${d._mark ? d._h.split('</i>')[0].length : ''}${e.name}|${e.level}|${e.champion ? 1 : 0}${e.rare ? 'r' : ''}|${ui}` : d._h + ui;
    if (d._wk !== wkey) {
      const mini = d.classList.contains('mini'); if (mini) d.classList.remove('mini');
      d._w = d.offsetWidth; d._hh = d.offsetHeight; d._wk = wkey;
      const bar = d.querySelector('.hpb'); d._bw = bar ? bar.offsetWidth + 4 : d._w; d._bh = bar ? bar.offsetHeight + 6 : d._hh;
      if (mini) d.classList.add('mini');
    }
    d._imp = importance(d, e, ctx);
    items.push(d);
  }
  items.sort((a, b) => b._imp - a._imp);
  if (hadTarget !== !!ctx.target) { hadTarget = !!ctx.target; hudAt = -1e9; }
  const hud = hudBoxes(now), placed = hud.slice(), vh = innerHeight;
  stats.shown = stats.lifted = stats.mini = stats.hidden = stats.overlaps = stats.dodged = 0;
  for (const d of items) {
    const e = d._e, vip = d._imp >= 700;
    let mini = false, hide = false, alpha = 1;
    if (e && !vip && mode !== 'all') {
      const hurt = e.hp < e.maxHp - 0.5, engaged = d._imp >= 480;
      if (d._dist > FAR && !engaged) { if (hurt) mini = true; else hide = true; }
      else if (d._dist > NEAR && !engaged) alpha = 1 - 0.5 * (d._dist - NEAR) / (FAR - NEAR);
      if (mode === 'minimal' && !engaged && !hurt) hide = true;
    }
    let lift = 0, rect = null;
    if (!hide) {
      const fit = isMini => {
        const w = isMini ? d._bw : d._w, h = isMini ? d._bh : d._hh;
        const reach = (isMini ? 20 : vip || !e ? MAX_LIFT : 60) * ui;   // a bare bar must stay on its monster; names may climb, bosses furthest
        let up = 0;
        for (let k = 0; k < 8; k++) {
          const r = { l: d._x - w / 2, r: d._x + w / 2, t: d._y - h - up, b: d._y - up };
          let hit = null;
          for (const p of placed) if (overlap(r, p)) { hit = p; break; }
          if (!hit) return { r, up };
          if (hit.hud) {                                     // a HUD frame: the nearer clear side, above it or below it (a negative lift)
            const above = d._y - (hit.t - PAD - 1), below = d._y - h - (hit.b + PAD + 1);
            const okA = hit.t - PAD - 1 - h >= 2 && above <= reach * 1.5, okB = hit.b + PAD + 1 + h <= vh - 2 && -below <= reach * 1.5;
            const next = okA && okB ? (Math.abs(above - up) <= Math.abs(below - up) ? above : below) : okA ? above : okB ? below : null;
            if (next == null || Math.abs(next - up) < 0.5) break;
            up = next;
            continue;
          }
          up = d._y - (hit.t - PAD - 1);                     // sit just above whatever is in the way
          if (up > reach) break;
        }
        return null;
      };
      let f = fit(mini);
      if (!f && !mini && e && !vip) { mini = true; f = fit(true); }
      // A tight stack can bounce between a label and the HUD. For a priority
      // name, try the closest clear gap on either side before hiding anything.
      if (!f && (vip || !e)) {
        const l = d._x - d._w / 2, r = d._x + d._w / 2, h = d._hh;
        for (const p of placed) {
          if (l >= p.r + PAD || r <= p.l - PAD) continue;
          for (const b of [p.t - PAD - 1, p.b + PAD + 1 + h]) {
            const up = d._y - b;
            if (b > vh - 2 || b - h < 2 || Math.abs(up) > MAX_LIFT * ui * 1.5 || (f && Math.abs(up) >= Math.abs(f.up))) continue;
            const candidate = { l, r, t: b - h, b };
            if (!placed.some(other => overlap(candidate, other))) f = { r: candidate, up };
          }
        }
      }
      if (f && f.up < -20 && e && e === ctx.target && e.monId === 'puffball_choir') f = null;      // pushed down by the target frame it would lie over their third head, and the frame says the same
      if (!f) hide = true;
      if (f) { lift = f.up; rect = f.r; }
    }
    // apply, easing the lift so plates slide instead of popping
    d._lift = d._lift == null ? lift : d._lift + (lift - d._lift) * (lift > d._lift ? kUp : kDown);
    if (Math.abs(d._lift - lift) < 0.5) d._lift = lift;
    // Reserve the position actually rendered this frame. If sliding would
    // cross a higher-priority label or the HUD, use the free position now.
    if (rect) {
      const dy = lift - Math.round(d._lift);
      if (Math.abs(dy) > 0.5) {
        const sliding = { ...rect, t: rect.t + dy, b: rect.b + dy };
        if (placed.some(p => overlap(sliding, p))) d._lift = lift;
        else rect = sliding;
      }
      placed.push(rect);
    }
    const L = Math.round(d._lift);
    if (d._tl !== L) { d._tl = L; d.style.translate = L ? `0 ${-L}px` : ''; d.style.setProperty('--lift', L + 'px'); d.classList.toggle('lifted', L > 10); }
    if (d._mini !== mini) { d._mini = mini; d.classList.toggle('mini', mini); }
    const op = hide ? 0 : alpha;
    if (d._op !== op) { d._op = op; d.style.opacity = op < 1 ? op.toFixed(2) : ''; }
    const tgt = !!e && e === ctx.target;
    if (d._tgt !== tgt) { d._tgt = tgt; d.classList.toggle('tgt', tgt); }
    if (hide) stats.hidden++; else { stats.shown++; if (mini) stats.mini++; if (lift > 0) stats.lifted++; if (lift < 0) stats.dodged++; }
  }
  return stats;
}
// for tests and the perf overlay: how the last frame was laid out, and whether any two shown plates still collide
export function report(labels) {
  const rects = [];
  for (const [key, d] of labels) {
    if (!d._on || d._op === 0 || key[0] === 't' || key[0] === 'm') continue;
    const r = d.getBoundingClientRect();
    rects.push({ key, l: r.left, r: r.right, t: r.top, b: r.bottom });
  }
  let collisions = 0; const pairs = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1) { collisions++; if (pairs.length < 6) pairs.push(a.key + '/' + b.key); } }
  // plates that still touch a HUD frame (there should be none)
  hudAt = -1e9; const hud = hudBoxes(performance.now());
  let hudHits = 0; const onHud = [];
  for (const a of rects) if (hud.some(b => a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1)) { hudHits++; if (onHud.length < 6) onHud.push(a.key); }
  return { ...stats, plates: rects.length, collisions, pairs, hudHits, onHud, hudBoxes: hud.length };
}
