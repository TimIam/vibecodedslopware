// The Endgame is 3D: the picture of the controls at the lower right. A keyboard and mouse, or a controller when that
// was touched last, each part labelled with what it does right now (the player's own bindings, the abilities in the
// slots) and lit while it is pressed; the sticks and the mouse move as they are moved.

import { controls, keyAction, keyName, padName, SLOTS, stick } from '/the-endgame-is-me/js/controls.js';

const ABILITY = { swipe: 'Swipe', breath: 'Fire', stomp: 'Stomp', summon: 'Adds', beam: 'Beam', ice: 'Ice', charge: 'Charge', haste: 'Zoom', tail: 'Tail', roar: 'Roar', shake: 'Shake' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const text = (x, y, s, size, cls = '', fit = 0) => `<text x="${x}" y="${y}" font-size="${fit ? Math.min(size, fit / Math.max(1, s.length * 0.62)).toFixed(1) : size}" class="${cls}">${esc(s)}</text>`;

// ------------------------------------------------------------------------------------------------ keyboard, mouse

const SHORT_KEY = { 'Left Shift': 'L Shift', 'Right Shift': 'R Shift', Backspace: 'Back', Space: 'Space' };
const ARROW = { up: 'M-4 2L0-3 4 2', down: 'M-4-2L0 3 4-2', left: 'M2-4L-3 0 2 4', right: 'M-2-4L3 0-2 4' };
function cap(act, x, y, w, name, does) {
  const n = SHORT_KEY[name] || name, mid = x + w / 2, dim = does === null ? ' dim' : '';
  return `<g data-act="${act}" class="part${dim}"><rect x="${x}" y="${y}" width="${w}" height="29" rx="4"/>`
    + text(mid, y + (does === undefined ? 14 : 13.5), n, 12, 'name', w - 5)
    + (ARROW[act] ? `<path class="arrow" transform="translate(${mid} ${y + 22})" d="${ARROW[act]}"/>` : text(mid, y + 24.5, does || '–', 8, 'does', w - 2)) + '</g>';
}
function keyboardSvg(does, view, close) {
  const kb = controls.kb, X = i => 1 + i * 34;
  let s = cap('slot2', X(0), 1, 31, keyName(kb.slot2), does.slot2) + cap('up', X(1), 1, 31, keyName(kb.up)) + cap('slot3', X(2), 1, 31, keyName(kb.slot3), does.slot3)
    + cap('slot4', X(3), 1, 31, keyName(kb.slot4), does.slot4);
  if (view) s += cap('view', X(4), 1, 31, view, 'View');
  s += cap('left', X(0) + 8, 33, 31, keyName(kb.left)) + cap('down', X(1) + 8, 33, 31, keyName(kb.down)) + cap('right', X(2) + 8, 33, 31, keyName(kb.right))
    + cap('slot0', X(3) + 8, 33, 31, keyName(kb.slot0), does.slot0) + cap('slot1', X(4) + 8, 33, 31, keyName(kb.slot1), does.slot1);
  s += cap('space', X(0) + 8, 65, 99, keyName(kb.space), does.space) + cap('pause', X(3) + 8, 65, 65, 'P / Esc', 'Pause');
  s += `<g data-move="mouse"><g data-act="mouse0" class="part"><path d="M206 41V9h-2q-17 0-17 18v14z"/></g><g data-act="mouse1" class="part${does.slot1 === null ? ' dim' : ''}"><path d="M208 41V9h2q17 0 17 18v14z"/></g>
    <path class="line" d="M187 43h40v11q0 17-20 17t-20-17z"/><rect class="line wheel" x="204.5" y="16" width="5" height="13" rx="2.5"/></g>`
    + text(207, 82, `L ${does.slot0 || '–'}`, 8, 'does', 42) + text(207, 91, `R ${does.slot1 || '–'}`, 8, 'does', 42) + text(207, 57, close ? 'Look' : 'Aim', 8, 'does');
  return { box: '0 0 236 96', s };
}

// ------------------------------------------------------------------------------------------------ the controller

// standard button number → where it is on the picture
const ROUND = { 0: [180, 65, 'A'], 1: [193, 52, 'B'], 2: [167, 52, 'X'], 3: [180, 39, 'Y'] };
function padSvg(list) {
  const used = new Set(list.map(l => l.b)), u = b => used.has(b) ? '' : ' dim';
  let s = `<path class="body" d="M62 24q-20 0-27 19-13 34-14 57-1 17 13 17 10 0 18-12 9-14 18-14h92q9 0 18 14 8 12 18 12 14 0 13-17-1-23-14-57-7-19-27-19-10 0-15 5H77q-5-5-15-5z"/>`;
  const shoulder = (b, x, y, w, h, n) => `<g data-pad="${b}" class="part${u(b)}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>${text(x + w / 2, y + h / 2 + 3, n, 8, 'name')}</g>`;
  s += shoulder(6, 42, 0, 34, 11, 'LT') + shoulder(7, 156, 0, 34, 11, 'RT') + shoulder(4, 38, 13, 42, 10, 'LB') + shoulder(5, 152, 13, 42, 10, 'RB');
  for (const b in ROUND) s += `<g data-pad="${b}" class="part${u(+b)}"><circle cx="${ROUND[b][0]}" cy="${ROUND[b][1]}" r="7.5"/>${text(ROUND[b][0], ROUND[b][1] + 3, ROUND[b][2], 8.5, 'name')}</g>`;
  for (const [b, x, y] of [[12, 84, 68], [13, 84, 86], [14, 75, 77], [15, 93, 77]]) s += `<g data-pad="${b}" class="part${used.has(b) ? '' : ' dim'}"><rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1.5"/></g>`;
  for (const [b, x] of [[8, 101], [9, 131]]) s += `<g data-pad="${b}" class="part${b === 8 ? '' : u(9)}"><rect x="${x - 6}" y="48" width="12" height="7" rx="3.5"/></g>`;
  s += `<g data-pad="16" class="part dim"><circle cx="116" cy="38" r="5"/></g>`;
  for (const [side, b, x, y] of [['left', 10, 50, 52], ['right', 11, 148, 77]])
    s += `<circle class="well" data-well="${side}" cx="${x}" cy="${y}" r="13"/><g data-pad="${b}" data-move="${side}" class="part"><circle cx="${x}" cy="${y}" r="8.5"/>${text(x, y + 3, side === 'left' ? 'L' : 'R', 8.5, 'name')}</g>`;
  // what does what, three to a row
  list.forEach((l, i) => {
    const x = 2 + (i % 3) * 78, y = 122 + Math.floor(i / 3) * 14, w = Math.max(15, l.n.length * 5.2 + 6);
    s += `<g ${l.stick ? `data-well="${l.stick}"` : `data-pad="${l.b}"`} class="part key"><rect x="${x}" y="${y}" width="${w}" height="12" rx="3"/>${text(x + w / 2, y + 9, l.n, 8, 'name')}</g>` + `<text x="${x + w + 4}" y="${y + 9}" font-size="8.5" class="does start">${esc(l.does)}</text>`;
  });
  return { box: `0 -1 232 ${123 + Math.ceil(list.length / 3) * 14}`, s };
}

// ------------------------------------------------------------------------------------------------ the picture

// viewKeys: the keys that change the view and are free to; padView: the controller button that does
export function createControlsView(root, { viewKeys }) {
  const down = new Set(), buttons = new Set(), nudge = { x: 0, y: 0 };
  let sig = '', parts = [], movers = {}, wells = [];
  const clear = () => { down.clear(); buttons.clear(); };
  addEventListener('keydown', e => down.add(e.code), true);
  addEventListener('keyup', e => down.delete(e.code), true);
  addEventListener('blur', clear);
  addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') buttons.add(e.button); }, true);
  addEventListener('pointerup', e => buttons.delete(e.button), true);
  addEventListener('mousedown', e => buttons.add(e.button), true);   // (a second button held with the first sends no pointerdown)
  addEventListener('mouseup', e => buttons.delete(e.button), true);
  addEventListener('mousemove', e => {
    nudge.x = Math.max(-5, Math.min(5, nudge.x + (e.movementX || 0) * 0.16)); nudge.y = Math.max(-5, Math.min(5, nudge.y + (e.movementY || 0) * 0.16));
  }, true);

  function draw(g, close, shake, padView) {
    const does = { space: shake ? 'Shake' : 'Roar' };
    SLOTS.forEach((a, i) => { const k = g.slots?.[i]; does[a] = k ? ABILITY[k] || k : null; });
    let pic;
    if (controls.mode === 'pad') {
      const list = [], role = { move: 'Walk', tank: close ? 'Look' : 'Turn', aim: close ? 'Look' : 'Face' };
      for (const s of ['left', 'right']) list.push({ stick: s, n: s === 'left' ? 'L' : 'R', does: role[controls.sticks[s]] });
      const name = b => ({ Select: 'Sel', 'D-pad up': '↑', 'D-pad down': '↓', 'D-pad left': '←', 'D-pad right': '→' }[padName(b)] || padName(b));
      for (const a of SLOTS) if (does[a]) list.push({ b: controls.pad[a], n: name(controls.pad[a]), does: does[a] });
      list.push({ b: controls.pad.space, n: name(controls.pad.space), does: does.space });
      if (padView != null) list.push({ b: padView, n: name(padView), does: 'View' });
      list.push({ b: controls.pad.pause, n: name(controls.pad.pause), does: 'Pause' });
      pic = padSvg(list);
    } else pic = keyboardSvg(does, viewKeys().map(keyName).join('/'), close);
    root.innerHTML = `<svg viewBox="${pic.box}" role="img" aria-label="${controls.mode === 'pad' ? 'Controller' : 'Keyboard and mouse'} controls">${pic.s}</svg>`;
    parts = [...root.querySelectorAll('[data-act],[data-pad]')]; wells = [...root.querySelectorAll('[data-well]')];
    movers = Object.fromEntries([...root.querySelectorAll('[data-move]')].map(e => [e.dataset.move, e]));
  }

  return {
    clear,
    update(g, { close, shake, padView }) {
      const c = controls, s = JSON.stringify([c.mode, c.kb, c.pad, c.sticks, g.slots, close, shake, padView, viewKeys()]);
      if (s !== sig) { sig = s; draw(g, close, shake, padView); }
      if (c.mode === 'pad') {
        for (const p of parts) p.classList.toggle('on', !!c.gamepad.down[+p.dataset.pad]);
        const at = { left: stick('left'), right: stick('right') };
        for (const k of ['left', 'right']) movers[k]?.setAttribute('transform', `translate(${(at[k][0] * 6).toFixed(1)} ${(at[k][1] * 6).toFixed(1)})`);
        for (const w of wells) w.classList.toggle('on', Math.hypot(...at[w.dataset.well]) > 0.05);
        return;
      }
      const acts = new Set();
      for (const code of down) {
        // (in first and third person the spare left and right arrows turn the head)
        if (close && (code === 'ArrowLeft' || code === 'ArrowRight') && !Object.values(c.kb).includes(code)) continue;
        const a = keyAction(code);
        if (a) acts.add(a); else if (viewKeys().includes(code)) acts.add('view'); else if (code === 'KeyP' || code === 'Escape') acts.add('pause');
      }
      if (buttons.has(0)) acts.add('mouse0');
      if (buttons.has(2)) acts.add('mouse1');
      for (const p of parts) p.classList.toggle('on', acts.has(p.dataset.act));
      movers.mouse?.setAttribute('transform', `translate(${nudge.x.toFixed(1)} ${nudge.y.toFixed(1)})`);
      nudge.x *= 0.86; nudge.y *= 0.86;
    },
  };
}
