// What menu.js and hud.js share: making elements, the saved settings, key names, and every drawing in the interface.
// Pictures are drawn here as stencil pictograms (one figure, many poses), so the interface needs no image files at all.
//
// SETTINGS. The interface keeps three of its own in app.settings, one live object (window event 'sbs-settings' when one changes):
//   marks     false   colour-blind-safe: a shape as well as a colour over everybody you can see
//   names     true    names over your own team
//   calm      false   reduced motion: no swinging signs, no sliding banners (starts true if the system asks for it)
// Everything about hands and eyes is in app.input.settings, volumes in audio.js, picture quality in the engine; the settings page talks to all of them.

export const TEAM_NAME = ['Ember', 'Frost'];
const KEY = 'sbs.settings', DEFAULTS = { marks: false, names: true, calm: false };

export const store = {
  get(k, d = null) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window: it lasts as long as the page */ } },
};
export function loadSettings(app) {
  const s = app.settings; if (s.loaded) return s;
  Object.defineProperty(s, 'loaded', { value: true, configurable: true });
  let saved = {}; try { saved = JSON.parse(store.get(KEY, '{}')) || {}; } catch { /* start fresh */ }
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const [k, d] of Object.entries({ ...DEFAULTS, calm })) {
    s[k] = typeof saved[k] === typeof d ? saved[k] : s[k] ?? d;
  }
  dressPage(s); return s;
}
export function saveSetting(app, k, v) {
  app.settings[k] = v; const out = {}; for (const n in DEFAULTS) out[n] = app.settings[n];
  store.set(KEY, JSON.stringify(out)); dressPage(app.settings);
  window.dispatchEvent(new CustomEvent('sbs-settings', { detail: { key: k, value: v } }));
}
function dressPage(s) { const c = document.body.classList; c.toggle('marks', !!s.marks); c.toggle('calm', !!s.calm); }

// ---- elements. Strings always become text nodes: names come from strangers. Only art(...) takes markup, and only ours.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const k in props) {
    const v = props[k]; if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') el.style.cssText = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
export function art(svg, cls = '') { const t = document.createElement('template'); t.innerHTML = svg.trim(); const el = t.content.firstElementChild; el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false'); if (cls) el.setAttribute('class', cls); return el; }
// Touch the page only when something changed. Keeps what it last wrote, so reading the DOM is never needed.
const wrote = new WeakMap(), memo = el => { let m = wrote.get(el); if (!m) wrote.set(el, m = {}); return m; };
export const put = {
  text(el, v) { const m = memo(el); v = String(v); if (m.t !== v) { m.t = v; el.textContent = v; } },
  cls(el, name, on) { const m = memo(el), k = 'c' + name; on = !!on; if (m[k] !== on) { m[k] = on; el.classList.toggle(name, on); } },
  css(el, name, v) { const m = memo(el), k = 's' + name; if (m[k] !== v) { m[k] = v; el.style.setProperty(name, v); } },
  attr(el, name, v) { const m = memo(el), k = 'a' + name; if (m[k] !== v) { m[k] = v; if (v === null) el.removeAttribute(name); else el.setAttribute(name, v); } },
  show(el, on) { const m = memo(el); on = !!on; if (m.h !== on) { m.h = on; el.hidden = !on; } },
};

// ---- the figure from the warning signs. Points on a 100 x 100 field, y down; [a, b] = elbow then hand, knee then foot.
const POSES = {
  stand: { head: [50, 17], neck: [50, 32], hip: [50, 58], a: [[37, 45], [35, 60]], b: [[63, 45], [65, 60]], l: [[43, 75], [42, 93]], r: [[57, 75], [58, 93]] },
  run: { head: [58, 16], neck: [54, 31], hip: [47, 56], a: [[41, 40], [32, 51]], b: [[67, 42], [77, 33]], l: [[35, 70], [18, 74]], r: [[62, 68], [61, 90]] },
  pack: { head: [44, 27], neck: [42, 42], hip: [36, 67], a: [[50, 58], [64, 66]], b: [[48, 56], [63, 74]], l: [[58, 70], [58, 93]], r: [[42, 91], [24, 93]] },
  wind: { head: [47, 17], neck: [47, 32], hip: [47, 58], a: [[63, 38], [77, 32]], b: [[33, 28], [24, 13]], l: [[63, 72], [70, 91]], r: [[39, 76], [27, 92]] },
  throw: { head: [59, 21], neck: [54, 35], hip: [45, 59], a: [[46, 48], [37, 56]], b: [[69, 32], [83, 25]], l: [[62, 71], [67, 91]], r: [[33, 74], [18, 86]] },
  hit: { head: [38, 21], neck: [42, 36], hip: [54, 60], a: [[27, 46], [14, 38]], b: [[56, 32], [66, 19]], l: [[70, 68], [86, 60]], r: [[56, 78], [66, 93]] },
  crouch: { head: [47, 38], neck: [45, 52], hip: [38, 72], a: [[55, 62], [64, 55]], b: [[52, 64], [62, 68]], l: [[59, 74], [55, 93]], r: [[45, 88], [27, 93]] },
  dive: { head: [70, 49], neck: [57, 50], hip: [35, 45], a: [[70, 63], [83, 68]], b: [[64, 64], [73, 76]], l: [[22, 57], [12, 45]], r: [[24, 36], [10, 28]] },
  sit: { head: [38, 40], neck: [40, 54], hip: [42, 79], a: [[27, 66], [22, 82]], b: [[53, 65], [60, 77]], l: [[62, 72], [76, 90]], r: [[62, 82], [80, 92]] },
  cheer: { head: [50, 19], neck: [50, 34], hip: [50, 60], a: [[34, 27], [27, 11]], b: [[66, 27], [73, 11]], l: [[43, 76], [38, 93]], r: [[57, 76], [62, 93]] },
};
export function figure(pose, extra = '', behind = '') {
  const p = POSES[pose] || POSES.stand, L = (...q) => q.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('');
  const sh = [p.neck[0], p.neck[1] + 4];
  return `${behind}<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="15" d="${L(sh, p.hip)}"/><path stroke-width="8.5" d="${L(sh, ...p.a)}${L(sh, ...p.b)}"/><path stroke-width="10.5" d="${L(p.hip, ...p.l)}${L(p.hip, ...p.r)}"/></g><circle cx="${p.head[0]}" cy="${p.head[1]}" r="9.6" fill="currentColor"/>${extra}`;
}
const svg = (inner, box = '0 0 100 100', more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${more}>${inner}</svg>`;
const ball = (x, y, r = 7) => `<circle cx="${x}" cy="${y}" r="${r}" class="ball"/>`;
const speed = (...l) => `<path class="air" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" d="${l.map(([x, y, w, k = 0]) => `M${x} ${y}l${w} ${k}`).join('')}"/>`;
const ground = '<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M6 98h88"/>';
export const PLATE = {
  pack: svg(figure('pack', ball(68, 74, 9)) + '<path fill="currentColor" d="M74 98c2-9 20-9 22 0z"/>' + ground),
  wall: svg(figure('crouch') + '<path class="ball" d="M72 97V64q0-5 5-5h11q5 0 5 5v33z"/><path fill="none" stroke="currentColor" stroke-width="2.6" d="M72 72h21M72 85h21M83 59v13M78 72v13M87 72v13M83 85v12"/>' + ground),
  throw: svg(figure('throw', ball(93, 21, 6.5)) + speed([70, 12, 12, -2]) + '<path fill="none" stroke="currentColor" stroke-width="3.4" d="M56 97h22M8 93h20"/>'),
  roll: svg(figure('dive') + ball(60, 13, 6.5) + speed([28, 9, 20, 1], [34, 18, 14, 0]) + '<path fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" d="M20 92q30 10 62-3m-9-6 10 5-7 9"/>'),
  hit: svg(figure('hit') + '<path class="ball" d="M17 6l5 9 9-6-3 10 11 0-9 6 3 5-13-4-9 6 2-10-10-3 10-4z"/>' + speed([2, 40, 0])),
  storm: svg('<path fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="11 8" d="M50 2v96"/><g transform="translate(-13 21) scale(.76)">' + figure('run') + '</g><g transform="translate(113 21) scale(-.76 .76)">' + figure('run') + '</g>' + [[14, 10], [31, 15], [70, 8], [88, 16], [44, 32], [58, 24], [8, 34], [93, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="currentColor"/>`).join('')),
  sit: svg(figure('sit') + '<path class="ball" d="M27 32q11-12 23-1l-3 4H30z"/>' + ground),
  cheer: svg(figure('cheer') + ground),
};

// The road sign: somebody about to have a cold evening. mark.svg is the same drawing.
export const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path fill="#1b2330" d="M60 2q5 0 8 3l47 47q6 8 0 16l-47 47q-8 6-16 0L5 68q-6-8 0-16L52 5q3-3 8-3z"/><path fill="#ff6a1f" d="M60 8q3 0 5 2l45 45q4 5 0 10l-45 45q-5 4-10 0L10 65q-4-5 0-10l45-45q2-2 5-2z"/><path fill="none" stroke="#1b2330" stroke-width="2.6" d="M60 14q1.500 0 3 1l42 42q2.500 3 0 6l-42 42q-3 2.500-6 0L15 63q-2.500-3 0-6l42-42q1.500-1 3-1z"/><g transform="translate(18 19) scale(.84)" color="#1b2330" fill="#1b2330">${figure('hit').replaceAll('currentColor', '#1b2330')}</g><path fill="#fff" stroke="#1b2330" stroke-width="2.400" stroke-linejoin="round" d="M35 19l6 8 10-5-1 10 11 3-9 6 4 9-11-2-6 9-5-10-10 2 4-10-9-6 11-3z"/></svg>`;

// ---- small marks
export const TEAM_MARK = [svg('<path fill="currentColor" d="M12 1.500 23 21.500H1z"/>', '0 0 24 24'), svg('<path fill="none" stroke="currentColor" stroke-width="4.600" stroke-linecap="round" d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200 3.800 16.800"/>', '0 0 24 24')];
export const PIP = svg('<circle cx="10" cy="6" r="4.600"/><path d="M2.500 21.500v-5q0-5 5-5h5q5 0 5 5v5z"/>', '0 0 20 23');
export const BALL = {
  none: svg('<circle cx="20" cy="20" r="11" fill="none" stroke="currentColor" stroke-width="2.200" stroke-dasharray="4 5"/>', '0 0 40 40'),
  powder: svg('<path fill="#fff" stroke="#1b2330" stroke-width="2.400" stroke-linejoin="round" d="M20 7l4 3 5-1 1 5 4 3-3 4 1 5-5 2-3 4-5-2-5 2-2-5-5-3 2-5-1-5 5-2z"/><path fill="#1b2330" d="M15 17h3v3h-3zM22 15h3v3h-3zM19 23h3v3h-3z" opacity=".45"/>', '0 0 40 40'),
  packed: svg('<circle cx="20" cy="20" r="13" fill="#fff" stroke="#1b2330" stroke-width="2.600"/><path fill="#b9cbe0" d="M9.500 24a11.700 11.700 0 0 0 21 0q-10 6-21 0z"/>', '0 0 40 40'),
  ice: svg('<path fill="#7cc4f2" stroke="#1b2330" stroke-width="2.600" stroke-linejoin="round" d="M13 7h14l7 9-3 12-11 6-11-6L6 16z"/><path fill="#e2f4ff" d="M14.500 9.500h6L15 18l-6-2z"/><path fill="none" stroke="#1b2330" stroke-width="1.600" d="M7 16l9 2 4 15 4-15 9-2M13 8l3 10h8l3-10"/>', '0 0 40 40'),
};
export const ICON = {
  roll: svg('<path fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round" d="M24.500 10.500A10 10 0 1 0 26 17"/><path fill="currentColor" d="M28 4v10h-10z"/>', '0 0 32 32'),
  wall: svg('<path fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="M4 7h24v19H4zM4 16.500h24M16 7v9.500M10 16.500V26M22 16.500V26"/>', '0 0 32 32'),
  wind: svg('<path fill="currentColor" d="M20 3 33 23l-9-2.500V37h-8V20.500L7 23z"/>', '0 0 40 40'),
  back: svg('<path fill="currentColor" d="M18 4v7h11v9H18v7L4 15.500z"/>', '0 0 32 32'),
  copy: svg('<path fill="none" stroke="currentColor" stroke-width="3" d="M5 10h15v17H5zM11 10V4h16v18h-7"/>', '0 0 32 32'),
  gear: svg('<path fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" d="M4 8h7M19 8h9M4 16h15M27 16h1M4 24h3M15 24h13"/><g fill="currentColor"><circle cx="15" cy="8" r="4"/><circle cx="23" cy="16" r="4"/><circle cx="11" cy="24" r="4"/></g>', '0 0 32 32'),
  menu: svg('<path fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" d="M5 8h22M5 16h22M5 24h22"/>', '0 0 32 32'),
  incoming: svg('<path fill="#ff6a1f" stroke="#1b2330" stroke-width="3" stroke-linejoin="round" d="M30 4q17 13 17 13L30 13 13 17z"/><circle cx="30" cy="27" r="8" fill="#fff" stroke="#1b2330" stroke-width="3"/>', '0 0 60 40'),
};
// Ski-hill difficulty marks, because everybody already knows what they mean.
export const TRAIL = {
  easy: svg('<circle cx="16" cy="16" r="13" fill="#2f8f4e"/>', '0 0 32 32'),
  medium: svg('<path fill="#1f6fc4" d="M4 4h24v24H4z"/>', '0 0 32 32'),
  expert: svg('<path fill="#1b2330" d="M16 1 27 16 16 31 5 16zM40 1l11 15-11 15-11-15z"/>', '0 0 56 32'),
};
// A drift along the top edge of a board. Stretches to any width.
export const SNOWCAP = svg('<path fill="#b5cae4" d="M0 22c14-12 22-13 38-9 15-9 34-9 50-2 21-10 42-8 58 0 19-9 45-10 62 0 15-7 36-7 50 1 20-9 44-8 58 0 20-7 44-7 58 5 11 2 20 6 26 10-20 6-33-3-49 1-22 5-34-5-54-1-23 7-41-3-62 0-26 6-45-4-70 0-22 5-43-3-63 1-21 5-34-4-52-1-18 5-36-2-52-5z"/><path fill="#fff" d="M0 21c14-12 22-13 38-9 15-9 34-9 50-2 21-10 42-8 58 0 19-9 45-10 62 0 15-7 36-7 50 1 20-9 44-8 58 0 20-7 44-7 58 5 11 2 20 4 26 9-22 2-33-5-49-1-22 4-34-5-54-1-23 5-41-4-62-1-26 5-45-4-70 0-22 4-43-4-63 0-21 4-34-4-52-1-18 4-36-1-52-0z"/>', '0 0 400 32', 'preserveAspectRatio="none"');

// ---- the eight looks
export const LOOK = {
  grandma: { name: 'Grandma', line: 'Started this in 1974. Intends to finish it.', art: '<circle cx="32" cy="9" r="7"/><path d="M12 33C12 18 20 12 32 12s20 6 20 21q0 8-4 13H16q-4-5-4-13z"/><path class="p" d="M19 34q0-12 13-13 13 1 13 13 0 15-13 15T19 34z"/><path fill="none" stroke="currentColor" stroke-width="3" d="M20 33a5.500 5.500 0 1 0 11 0 5.500 5.500 0 1 0-11 0zM33 33a5.500 5.500 0 1 0 11 0 5.500 5.500 0 1 0-11 0zM27 43q5 3 10 0"/><path d="M10 62q3-13 22-10 19-3 22 10z"/>' },
  mailman: { name: 'The Mailman', line: 'Neither rain nor sleet. Snow, he takes personally.', art: '<path d="M14 24q0-16 18-16t18 16l5 4q-8 4-23 4T9 28z"/><path class="p" d="M29 13h6v7h-6zM18 32q14 3 28 0v6q0 12-14 13-14-1-14-13z"/><path d="M24 34h4v4h-4zM36 34h4v4h-4zM20 45q6-6 12-3 6-3 12 3-6 3-12 0-6 3-12 0z"/><path d="M10 62q2-10 14-10l8 6 8-6q12 0 14 10z"/>' },
  lumberjack: { name: 'Lumberjack', line: 'Splits logs, ties and friendships.', art: '<path d="M16 22Q16 6 32 6t16 16z"/><path d="M13 21h38v8H13z"/><path class="p" d="M18 31h28v10H18z"/><path d="M23 33h5v4h-5zM36 33h5v4h-5zM16 39q8 3 12-1h8q4 4 12 1 1 21-16 23-17-2-16-23z"/><path class="p" d="M27 45h10v3H27z"/>' },
  skipro: { name: 'Ski Pro', line: 'Has not skied since 2009. Will mention skiing.', art: '<path d="M13 27Q13 7 32 7t19 20z"/><path d="M8 24h48v15q-9 5-20 3l-4-4-4 4q-11 2-20-3z"/><path class="p" d="M14 28h36v7q-7 3-13 2l-5-4-5 4q-6 1-13-2z"/><path d="M19 28h7l-6 8h-5zM38 28h7l-6 8h-3z"/><path class="p" d="M19 43q5 1 9-1l4-2 4 2q4 2 9 1-2 11-13 11T19 43z"/><path d="M24 45h16q-1 6-8 6t-8-6zM12 62q3-7 20-5 17-2 20 5z"/>' },
  goth: { name: 'The Goth', line: 'Finally, some weather. Still not impressed.', art: '<path d="M11 58Q8 8 32 8t21 50l-8 1V56H19v3z"/><path class="p" d="M20 30l8-3 2-6 4 6 10 2q1 23-12 24-12-1-12-23z"/><path d="M22 32h8l-2 5h-4zM35 32h8l-3 5h-3zM28 44h8l-4 3z"/><path d="M22 54h20v4H22zM14 63q4-5 18-5t18 5z"/>' },
  goalie: { name: 'The Goalie', line: 'Thirty years of stopping things. Not allowed to catch.', art: '<path d="M12 30Q12 6 32 6t20 24q0 16-7 23-5 5-13 5t-13-5q-7-7-7-23z"/><path class="p" d="M18 24h11v9H18zM35 24h11v9H35zM30 11h4v9h-4zM21 38h4v4h-4zM30 38h4v4h-4zM39 38h4v4h-4zM25 46h4v4h-4zM35 46h4v4h-4zM20 14h5v4h-5zM39 14h5v4h-5z"/>' },
  kid: { name: 'The Kid', line: 'School is closed. Nobody is coming to save you.', art: '<circle cx="32" cy="8" r="6.500"/><path d="M14 27q0-15 18-15t18 15z"/><path d="M11 25h42v8H11z"/><path class="p" d="M15 35h34q1 19-17 20-18-1-17-20z"/><circle cx="24" cy="40" r="3"/><circle cx="40" cy="40" r="3"/><path d="M25 46h14q-1 6-7 6t-7-6z"/><path class="p" d="M31 46h4v3h-4z"/><path d="M12 63q3-6 20-5 17-1 20 5z"/>' },
  yeti: { name: 'The Yeti', line: 'A person in a costume. Allegedly.', art: '<path d="M10 4q1 11 9 13l-6 7q-9-8-3-20zM54 4q-1 11-9 13l6 7q9-8 3-20z"/><path d="M32 8l5 4 6-1 2 6 6 3-1 6 4 5-4 5 1 6-6 3-2 6-6-1-5 5-5-5-6 1-2-6-6-3 1-6-4-5 4-5-1-6 6-3 2-6 6 1z"/><path class="p" d="M20 27q12-8 24 0 3 19-12 21-15-2-12-21z"/><path d="M23 29h6v5h-6zM35 29h6v5h-6zM24 39h16l-2 5-2-3-4 0-4 0-2 3z"/><path d="M14 63l4-6 5 3 4-4 5 4 5-4 4 4 5-3 4 6z"/>' },
};
export const LOOK_IDS = Object.keys(LOOK);
export const lookArt = id => svg((LOOK[id] || LOOK.kid).art, '0 0 64 64', 'fill="currentColor"');

// ---- keys, in words people use. Follows the device in hand and every rebinding.
const KEYS = { forward: 'W', left: 'A', back: 'S', right: 'D', throw: 'Left mouse', aim: 'Right mouse', roll: 'Space', sprint: 'Shift', crouch: 'C', pack: 'E', build: 'F', view: 'V', shoulder: 'Q', emote1: '1', emote2: '2', emote3: '3', emote4: '4', scores: 'Tab', menu: 'Esc' };
export function keyName(app, action) { const i = app.input; return i?.prompt ? i.prompt(action) || (i.device === 'touch' ? '' : 'unbound') : KEYS[action] || '?'; }
export const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const roomLink = code => { const u = new URL(location.href); const keep = u.searchParams.get('net'); u.search = ''; u.hash = ''; if (keep) u.searchParams.set('net', keep); u.searchParams.set('join', code); return u.href; };
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older way */ }
  const t = h('textarea', { style: 'position:fixed;opacity:0', readonly: true }); t.value = text; document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* the code is on the screen anyway */ } t.remove(); return ok;
}
// A snowball that has arrived. The same seed gives the same splat.
export function splat(seed = 1) {
  let a = seed * 7919 % 2147483647; const rnd = () => (a = a * 48271 % 2147483647) / 2147483647, n = 22, dots = [];
  const blob = (cx, cy, R, wild) => { const p = Array.from({ length: n }, (_, i) => { const w = i / n * Math.PI * 2, r = R * (i % 2 ? 1 - wild * (.4 + rnd() * .6) : 1 + wild * rnd() * 1.1); return [cx + Math.cos(w) * r, cy + Math.sin(w) * r]; }), m = (q, r) => [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2], f = q => q.map(v => v.toFixed(1)).join(' '); let d = 'M' + f(m(p[n - 1], p[0])); for (let i = 0; i < n; i++) d += 'Q' + f(p[i]) + ' ' + f(m(p[i], p[(i + 1) % n])); return d + 'Z'; };
  for (let i = 0; i < 9; i++) { const w = rnd() * 6.28, r = 72 + rnd() * 24; dots.push([100 + Math.cos(w) * r, 100 + Math.sin(w) * r, 2 + rnd() * 6]); }
  const body = blob(100, 100, 58, .34), bits = dots.map(([x, y, r]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g fill="#a9c1de" transform="translate(3 6)"><path d="${body}"/>${bits}</g><g fill="#fff"><path d="${body}"/>${bits}</g><path fill="#dbe7f4" d="${blob(106, 110, 30, .3)}"/><path fill="#fff" d="${blob(98, 100, 25, .3)}"/></svg>`;
}
