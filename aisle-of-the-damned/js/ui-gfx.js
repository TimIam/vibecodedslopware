// Aisle of the Damned: the Graphics page of the settings window, and what stands behind it: it puts the player's choice
// on the scene (scenery.js env.applyGfx), runs Auto, and holds the frame rate limit and the FPS counter. What the
// options mean is in js/gfx.js; what is saved is in js/ui-prefs.js:
//   gfx        'auto' | 'low' | 'medium' | 'high' | 'ultra' | 'custom'
//   gfxCustom  the player's own mix { res, shadows, aa, shade, bloom, plants, fx, texture }, kept while a preset is on
//   gfxAuto    the tier Auto settled on last time, on which graphics card, and what was too much for it, so the next
//              visit starts there
//   fpsLimit   30 | 60 | 120 | 0 (none), fpsShow
//
//   init({ env })            js/ui-settings.js, before the first scene
//   tick(now, playing)       main.js, first thing in every animation frame: false = do not draw this one (the limit)
//   page()                   the page's HTML; click(ev), slide(ev) and key(ev) handle what happens on it
//   state()                  for tools and tests
import * as Prefs from './ui-prefs.js';
import * as G from './gfx.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let env = null, redraw = () => { }, locked = null, auto = null, why = '', on = '', built = 0, fresh = 0, last = 0, counter = null;
const limiter = new G.Limiter(), meter = new G.Meter();

const NAME = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', custom: 'Custom', soft: 'Basic' };
const PRESET_TEXT = {
  auto: 'Picks what your computer can keep smooth, and changes it if that turns out wrong.',
  low: 'Thin grass, small shadows, no glow. For laptops and built-in graphics.',
  medium: 'The full scenery, a little softer and lighter.',
  high: 'Everything on, at your screen\'s full resolution. How the game is meant to look.',
  ultra: 'High with finer edges, sharper shadows and thicker meadows. For a strong graphics card.',
  custom: 'Your own mix of the settings below.',
};
// [option, name, [[level, label, what that gives and costs], ...]], or for a switch [option, name, what it gives and costs]
const ROWS = [
  ['shadows', 'Shadows', [['off', 'Off', 'Only a soft dark patch under everyone. The biggest saving for the processor.'], ['low', 'Low', 'Soft outlines, drawn every other frame.'], ['medium', 'Medium', 'Every frame, a little soft.'], ['high', 'High', 'Clear outlines.'], ['ultra', 'Ultra', 'The sharpest outlines, down to straps and leaves. Heavy on graphics memory.']]],
  ['aa', 'Smooth edges', [['0', 'Off', 'No anti-aliasing: roofs and blades show steps. The fastest.'], ['2', '2x', 'Anti-aliasing that takes off the worst of the steps.'], ['4', '4x', 'Clean anti-aliased edges at a fair price.'], ['8', '8x', 'The cleanest edges, for twice the memory of 4x.']]],
  ['shade', 'Contact shade', 'Corners, eaves and feet sit in a soft shade. A small cost.'],
  ['bloom', 'Glow', 'Lamps, spells and lit windows bloom. A small cost.'],
  ['plants', 'Grass and plants', [['off', 'Off', 'Bare ground, few flowers, thin woods. Changing this regrows the ground.'], ['low', 'Low', 'Sparse grass and flowers. Changing this regrows the ground.'], ['medium', 'Medium', 'Two thirds of the grass. Changing this regrows the ground.'], ['high', 'High', 'Full meadows. Changing this regrows the ground.'], ['ultra', 'Ultra', 'Thick meadows and deeper woods. Changing this regrows the ground.']]],
  ['fx', 'Effects', [['low', 'Low', 'Half the sparks, leaves and rain. Easier to read in a crowd.'], ['medium', 'Medium', 'A little less of everything in the air.'], ['high', 'High', 'All the sparks, leaves and weather.'], ['ultra', 'Ultra', 'Bigger bursts and thicker weather.']]],
  ['texture', 'Surface detail', [['low', 'Low', 'Plain painted surfaces. Less memory. Changing this repaints the ground.'], ['high', 'High', 'Grain, bumps and wear on stone, wood and earth. Changing this repaints the ground.']]],
];
const LIMIT_TEXT = { 30: 'Cooler and quieter, and kind to a battery.', 60: 'Smooth on most screens.', 120: 'For fast screens.', 0: 'As fast as your screen refreshes.' };

const view = () => ({ w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1 });
// the preset in use when it is not the player's own mix
const tierNow = () => { const w = Prefs.get('gfx'); return locked || (w === 'auto' ? auto.tier : w); };
const choiceNow = () => { const t = tierNow(); return t === 'custom' ? G.clean(Prefs.get('gfxCustom')) || G.toChoice('high', view()) : G.toChoice(t === 'soft' ? 'low' : t, view()); };

function apply() {
  if (locked || !env?.applyGfx) return;
  const t = tierNow(), key = t === 'custom' ? 'custom' + JSON.stringify(choiceNow()) : t;
  if (key === on && !env.gfxHeld) return;
  on = key;
  try { env.applyGfx(t === 'custom' ? G.resolve(choiceNow()) : G.resolve(G.preset(t), t), t); } catch (e) { console.warn('graphics', e); }
}
const remember = () => Prefs.set('gfxAuto', { tier: auto.tier, gpu: env.gpu || '', failed: { ...auto.failed } });

export function init(c) {
  env = c.env; redraw = c.redraw || redraw;
  // an explicit ?gfx= in the address, or software rendering, wins over the saved choice
  try { locked = new URLSearchParams(location.search).get('gfx') || (env.software ? 'soft' : null); } catch { locked = env?.software ? 'soft' : null; }
  const was = Prefs.get('gfxAuto'), v = view();
  const guess = G.guessTier({ gpu: env.gpu, cores: navigator.hardwareConcurrency || 8, touch: !!globalThis.matchMedia?.('(pointer: coarse)').matches, pixels: v.w * v.h * v.dpr * v.dpr });
  const same = was && was.gpu === (env.gpu || '');
  auto = same ? new G.Auto(was.tier, was.failed) : new G.Auto(guess);
  why = same ? 'It ran well at this last time.' : 'A first guess from your graphics card.';
  env.beforeScene = () => { if (running() && auto.climb()) { why = 'Frames have been smooth, so it went up a step.'; remember(); apply(); redraw(); } };
  document.addEventListener('visibilitychange', () => auto.settle());
  Prefs.onChange(k => {
    if (k === 'gfx' || k === 'gfxCustom') { auto.settle(); apply(); }
    if (k === 'fpsShow') show();
  });
  apply(); show();
}
const running = () => !locked && Prefs.get('gfx') === 'auto' && !env.gfxHeld;

export function tick(now, playing = true) {
  const limit = +Prefs.get('fpsLimit') || 0;
  if (!limiter.due(now, limit)) return false;
  const ms = now - last; last = now;
  if (meter.frame(ms) && counter) counter.textContent = meter.fps + ' FPS';
  if (!env || !running()) return true;
  if (env.built !== built) { built = env.built; fresh = now; }            // a new zone: shaders, models and ground are still coming in
  if (!playing || document.hidden) { auto.settle(); return true; }
  if (fresh) { auto.settle(); if (env.tiles.idle() || now - fresh > 20000) fresh = 0; return true; }
  const r = auto.frame(ms, target(limit));
  if (r === 'down') { why = 'Frames were slow, so it went down a step.'; remember(); apply(); redraw(); }
  else if (r === 'up') redraw();
  return true;
}
// how many frames a second this screen and the limit allow, 60 at the most: Auto does not give up looks for more. A
// 50 Hz screen is told from a slow computer by its refresh rate, which stays between 49 and 59.
let fastest = 0;
function target(limit) {
  if (limiter.every) fastest = Math.max(fastest, 1000 / limiter.every);
  const screen = fastest > 49 && fastest < 59 ? fastest : 60;
  return Math.min(limit || 60, screen);
}
function show() {
  const want = Prefs.get('fpsShow') === true;
  if (want && !counter) { counter = document.createElement('div'); counter.id = 'fps'; counter.setAttribute('aria-hidden', 'true'); counter.textContent = (meter.fps || '--') + ' FPS'; document.body.append(counter); }
  else if (!want && counter) { counter.remove(); counter = null; }
}

// ---------------------------------------------------------------- the page
const group = (label, buttons) => `<div class="seg" role="group" aria-label="${esc(label)}">${buttons.join('')}</div>`;
const button = (attr, label, tip, sel, off) => `<button ${attr} class="${sel ? 'on' : ''}" aria-pressed="${!!sel}" title="${esc(tip)}"${off ? ' disabled' : ''}>${esc(label)}</button>`;
const row = (label, text, control) => `<div class="srow"><div><b>${esc(label)}</b><small>${text}</small></div><div class="sctl">${control}</div></div>`;

function status() {
  if (locked) return `Fixed at ${esc(NAME[locked] || locked)} for this session: ${locked === 'soft' && env.software ? 'there is no graphics card to draw with, so the game draws a basic picture' : `the page was opened with ?gfx=${esc(locked)}`}. The settings below come back when you open the game without it.`.replace(/ The settings.*$/, m => (env.software ? '' : m));
  if (env.gfxHeld) return `The debug menu has put ${esc(NAME[env.quality] || env.quality)} on. Choose anything here to take over again.`;
  const w = Prefs.get('gfx');
  if (w !== 'auto') return esc(PRESET_TEXT[w]);
  return `${esc(PRESET_TEXT.auto)} <span class="gfx-now">Using ${NAME[auto.tier]} now.</span> ${esc(auto.wantUp ? `Frames are smooth: it will try ${NAME[auto.next()]} when you next change zone.` : why)}`;
}
export function page() {
  const w = locked ? null : Prefs.get('gfx'), c = choiceNow(), off = !!locked, r = env.gfx().ratio, v = view();
  const pct = ((c.res - G.RES.min) / (G.RES.max - G.RES.min) * 100).toFixed(1);
  const size = `Draws ${Math.round(v.w * r)} x ${Math.round(v.h * r)} pixels. `;
  const rows = ROWS.map(([k, label, levels]) => {
    if (typeof levels === 'string') { const is = c[k] === 'on'; return row(label, esc(levels), `<button class="tog ${is ? 'on' : ''}" data-gfx="${k}=${is ? 'off' : 'on'}" aria-pressed="${is}"${off ? ' disabled' : ''}>${is ? 'On' : 'Off'}</button>`); }
    const now = levels.find(l => l[0] === c[k]) || levels[0];
    return row(label, esc(now[2]), group(label, levels.filter(l => k !== 'aa' || +l[0] <= Math.max(4, env.maxSamples || 4) || l === now).map(([id, name, tip]) => button(`data-gfx="${k}=${id}"`, name, tip, id === now[0], off))));
  });
  const limit = +Prefs.get('fpsLimit') || 0, shown = Prefs.get('fpsShow') === true;
  return `<h4>Overall</h4>
    <div class="srow gfx-top${off ? ' locked' : ''}">${group('Graphics preset', G.CHOICES.map(id => button(`data-gfx="preset=${id}"`, NAME[id], PRESET_TEXT[id], id === w, off)))}<small role="status">${status()}</small></div>
    <h4>Fine tuning</h4><div class="gfx-rows${off ? ' locked' : ''}">
    ${row('Resolution', esc(size + (c.res > 100 ? 'More than the screen has, for finer edges. Costly.' : c.res < 100 ? 'Fewer than the screen has: softer, and much faster.' : 'The screen\'s own.')), `<label class="slide"><input type="range" data-gres min="${G.RES.min}" max="${G.RES.max}" step="${G.RES.step}" value="${c.res}" style="--v:${pct}%" aria-label="Resolution"${off ? ' disabled' : ''}><output>${c.res}%</output></label>`)}
    ${rows.join('')}</div>
    <h4>Frame rate</h4>
    ${row('Limit', esc(LIMIT_TEXT[limit]) + ' No preset changes this.', group('Frame rate limit', G.LIMITS.map(n => button(`data-gfx="limit=${n}"`, n ? String(n) : 'None', LIMIT_TEXT[n], n === limit))))}
    ${row('FPS counter', 'Frames a second, small, in the top left corner.', `<button class="tog ${shown ? 'on' : ''}" data-gfx="counter=${shown ? 'off' : 'on'}" aria-pressed="${shown}">${shown ? 'On' : 'Off'}</button>`)}
    <div class="sfoot"><button data-gfx="reset=1">Reset graphics</button></div>`;
}

function custom(k, v) {
  const c = { ...choiceNow(), [k]: v };
  auto.settle();
  Prefs.setAll({ gfxCustom: c, gfx: 'custom' });
}
// true when the click was one of this page's
export function click(ev) {
  const b = ev.target.closest('[data-gfx]'); if (!b || b.disabled) return false;
  const [k, v] = b.dataset.gfx.split('=');
  if (k === 'limit') Prefs.set('fpsLimit', +v);
  else if (k === 'counter') Prefs.set('fpsShow', v === 'on');
  else if (k === 'reset') { Prefs.reset(['gfx', 'gfxCustom', 'fpsLimit', 'fpsShow']); if (!locked) { on = ''; apply(); } redraw(); }
  else if (locked) return true;
  else if (k === 'preset') {
    if (v === 'custom') Prefs.setAll({ gfxCustom: G.clean(Prefs.get('gfxCustom')) || choiceNow(), gfx: 'custom' }); else Prefs.set('gfx', v);
    if (env.gfxHeld) { on = ''; apply(); redraw(); }          // the same choice again, to take over from the debug menu
  } else custom(k, v);
  return true;
}
// the resolution slider: the number follows the pointer, the picture changes when it is let go
export function slide(ev, done) {
  const s = ev.target.closest('[data-gres]'); if (!s) return false;
  s.parentElement.querySelector('output').textContent = s.value + '%'; s.style.setProperty('--v', ((s.value - s.min) / (s.max - s.min) * 100).toFixed(1) + '%');
  if (done && !locked) custom('res', +s.value);
  return true;
}
export const state = () => ({ pref: Prefs.get('gfx'), locked, tier: tierNow(), why, auto: { tier: auto.tier, failed: { ...auto.failed }, goodFor: auto.goodFor, wantUp: auto.wantUp, wait: auto.wait }, fps: meter.fps, limit: +Prefs.get('fpsLimit') || 0, target: target(+Prefs.get('fpsLimit') || 0), shown: !!counter, gfx: env.gfx() });
