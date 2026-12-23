// Keyboard, mouse, gamepad and touch, turned into the one thing the match understands: { mx, mz, yaw, pitch, btn }.
//
//   const input = createInput(canvas, app)
//   input.update(dt, app)   once a frame, first thing. input.sample() -> { mx, mz, yaw, pitch, btn } for session.sendInput. input.enable(bool)
//   input.yaw .pitch        where the player looks, newer than anything in a view. input.setLook(yaw, pitch) turns the head
//   input.first .left       first person / left shoulder    input.aiming   tighter aim is held    input.scores   the scoreboard key is held
//   input.held(action)  input.tapped(action)     down now / went down since the last frame (action ids: ACTIONS below)
//   input.device            'mouse' | 'pad' | 'touch', whatever was used last; <body> wears in-mouse / in-pad / in-touch
//   input.locked            the mouse is ours    input.on('device' | 'settings' | 'binds' | 'menu', fn) -> off()
//
// For the settings page:
//   input.settings          read it; write with input.set(key, value) (saved at once); input.resetSettings(); DEFAULTS below lists the keys
//   input.binds[action]     [key, key, pad, pad] codes or null. input.bind(action, slot, code) -> the action it was taken from, or null
//   input.capture(fn, 'keys' | 'pad' | 'any')    next thing pressed: fn(code), or fn(null) after Esc. input.capture(null) stops waiting
//   input.unbind(action, slot)  input.resetBinds()  input.label(code) -> 'W', 'Left mouse', 'RT'   input.prompt(action) -> label for the device in hand
//   input.fullscreen()      call from a click: full screen, and the browser keeps its hands off Ctrl+W and Esc
//
// Esc: with the mouse captured the browser swallows the key, so we send the page an Escape keydown ourselves (also for the Start button
// and the pause button on glass). Whoever draws the menu only has to listen for Escape and to set app.paused while the menu is up.
// While a menu is up, a gamepad moves the focus between the buttons on the page, A clicks and B is Escape.
import { BTN, spawnYaw } from './shared/sim.js';
import { AIM } from './shared/tune.js';

export const ACTIONS = [
  { id: 'forward', label: 'Forward', group: 'Move' }, { id: 'back', label: 'Back', group: 'Move' },
  { id: 'left', label: 'Left', group: 'Move' }, { id: 'right', label: 'Right', group: 'Move' },
  { id: 'sprint', label: 'Sprint', group: 'Move' }, { id: 'crouch', label: 'Crouch', group: 'Move' }, { id: 'roll', label: 'Dodge roll', group: 'Move' },
  { id: 'throw', label: 'Wind up, throw', group: 'Snow' }, { id: 'aim', label: 'Tighter aim, cancel throw', group: 'Snow' },
  { id: 'pack', label: 'Pack a snowball', group: 'Snow' }, { id: 'build', label: 'Build a wall', group: 'Snow' },
  { id: 'view', label: 'First or third person', group: 'Look' }, { id: 'shoulder', label: 'Swap shoulder', group: 'Look' },
  { id: 'scores', label: 'Scoreboard', group: 'Look' }, { id: 'menu', label: 'Menu', group: 'Look', fixed: true },
  { id: 'emote1', label: 'Wave', group: 'Manners' }, { id: 'emote2', label: 'Taunt', group: 'Manners' },
  { id: 'emote3', label: 'Dance', group: 'Manners' }, { id: 'emote4', label: 'Snow angel', group: 'Manners' },
];
const BINDS = {
  forward: ['KeyW', 'ArrowUp', null, null], back: ['KeyS', 'ArrowDown', null, null], left: ['KeyA', 'ArrowLeft', null, null], right: ['KeyD', 'ArrowRight', null, null],
  sprint: ['ShiftLeft', null, 'Pad10', null], crouch: ['KeyC', 'ControlLeft', 'Pad1', null], roll: ['Space', null, 'Pad0', 'Pad5'],
  throw: ['Mouse0', null, 'Pad7', null], aim: ['Mouse2', null, 'Pad6', null], pack: ['KeyE', null, 'Pad2', null], build: ['KeyF', null, 'Pad3', null],
  view: ['KeyV', null, 'Pad11', null], shoulder: ['KeyQ', null, 'Pad4', null], scores: ['Tab', null, 'Pad8', null], menu: ['Escape', null, 'Pad9', null],
  emote1: ['Digit1', null, 'Pad12', null], emote2: ['Digit2', null, 'Pad15', null], emote3: ['Digit3', null, 'Pad13', null], emote4: ['Digit4', null, 'Pad14', null],
};
export const DEFAULTS = {
  sens: 1, aimSens: .75, padSens: 1, touchSens: 1,        // 1 = 0.126 degrees a mouse count; aimSens multiplies while aiming tighter
  invertY: false, toggleCrouch: false, toggleSprint: false, toggleAim: false,
  friction: true,                                         // gamepad and touch slow down a little when the crosshair passes over somebody
  rumble: true,
  fov: 60, fovFirst: 74, motion: 1,                       // camera.js: degrees up and down; how much it leans and bumps, 0..1
  arc: true,                                              // camera.js: the flight path while aiming tighter
};
const RANGE = { sens: [.05, 8], aimSens: [.2, 1.5], padSens: [.2, 3], touchSens: [.2, 3], fov: [45, 80], fovFirst: [55, 100], motion: [0, 1] };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick', 'Right stick', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const PS_NAMES = ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS'];
const KEY_NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', CapsLock: 'Caps Lock', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`' };
const BITS = { throw: BTN.fire, aim: BTN.cancel, roll: BTN.roll, pack: BTN.pack, build: BTN.build, emote1: BTN.e1, emote2: BTN.e2, emote3: BTN.e3, emote4: BTN.e4 };
const COUNT = .0022, GLASS = .0062;                       // radians for one mouse count, for one css pixel of finger
const STICK = { inner: .13, outer: .96, curve: 1.75, yaw: 3.5, pitch: 2.1, boost: .55, boostIn: .35 };
const REPEATS = new Set(['forward', 'back', 'left', 'right', 'sprint', 'crouch', 'pack', 'build']);   // still held after a menu or alt-tab: carry on

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const read = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const typing = t => !!t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit)$/.test(t.type)));

// A stick as it should feel: round dead zone, gentle in the middle. Returns the new length 0..1; direction stays.
export function stickCurve(x, y, power = STICK.curve) {
  const d = Math.hypot(x, y); if (d <= STICK.inner) return 0;
  return Math.pow(Math.min(1, (d - STICK.inner) / (STICK.outer - STICK.inner)), power) / d;
}

export function createInput(canvas, app) {
  // ---- settings and keys ----
  const settings = { ...DEFAULTS }, saved = read('sbs.controls'), listeners = {};
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) settings.motion = 0;
  const fits = (k, v) => typeof v === typeof DEFAULTS[k] && (typeof v !== 'number' || Number.isFinite(v));
  const tidy = (k, v) => (RANGE[k] ? clamp(v, ...RANGE[k]) : v);
  for (const k in DEFAULTS) if (fits(k, saved[k])) settings[k] = tidy(k, saved[k]);
  const custom = {}; for (const k in DEFAULTS) if (fits(k, saved[k])) custom[k] = settings[k];
  const binds = {}, base = a => [...BINDS[a]];
  { const s = read('sbs.binds'); for (const a in BINDS) binds[a] = Array.isArray(s[a]) && s[a].length === 4 && a !== 'menu' ? s[a].map(c => (typeof c === 'string' && c.length < 24 ? c : null)) : base(a); }
  let byCode = new Map();
  const index = () => { byCode = new Map(); for (const a in binds) for (const c of binds[a]) if (c) byCode.set(c, a); };
  index();
  const emit = (n, v) => { for (const f of [...(listeners[n] || [])]) { try { f(v); } catch (e) { console.error('[snow] input', e); } } };
  const saveBinds = () => { const d = {}; for (const a in binds) if (binds[a].some((c, i) => c !== BINDS[a][i])) d[a] = binds[a]; write('sbs.binds', d); index(); letGo(); emit('binds'); };

  // ---- what is down ----
  const down = new Map();                                 // code -> when; keys, mouse buttons, pad buttons and glass buttons ('Touch:throw')
  const taps = new Set(), fresh = new Set(), wheel = new Map();   // actions that went down since the last frame / as of this frame
  let clock = 0, enabled = false, device = 'mouse', abort = 0, crouchOn = false, sprintOn = false, aimOn = false, aimSpoilt = false, calledOff = false, capturing = null;
  let padX = 0, padY = 0, lookX = 0, lookY = 0, boost = 0, padIndex = -1, padStyle = PAD_NAMES, slow = 1;
  const prefs = read('sbs.view'), out = { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0 };
  const held = a => { if (down.has('Touch:' + a)) return true; for (const c of binds[a]) if (c && down.has(c)) return true; return false; };
  const active = () => enabled && !app.paused && !capturing;
  const press = (code, action = byCode.get(code)) => { if (down.has(code)) return; down.set(code, ++clock); if (action) taps.add(action); };
  const release = code => down.delete(code);
  // Everything up at once: focus lost, menu opened. A ball in a raised hand must not fly off because of that, so the throw is called off.
  function letGo() {
    if (active0 && (held('throw') || touch.throwing)) abort = .24;
    down.clear(); taps.clear(); wheel.clear(); padX = padY = lookX = lookY = 0; padEaten = true; touch.drop();
  }
  let active0 = false;

  const setDevice = d => {
    if (d === device) return; const was = device; device = d; const c = document.body.classList; c.remove('in-' + was); c.add('in-' + d); touch.show(); emit('device', d);
  };

  const input = {
    yaw: 0, pitch: 0, first: !!prefs.first, left: !!prefs.left, settings, binds, ACTIONS, DEFAULTS,
    get device() { return device; }, get locked() { return document.pointerLockElement === canvas; }, get active() { return active(); },
    get aiming() { return active() && !aimSpoilt && (settings.toggleAim ? aimOn : held('aim')) || touch.throwing; },
    get scores() { return enabled && held('scores'); },
    get friction() { return slow; }, lookedAt: -1e9,
    held, tapped: a => fresh.has(a),
    on(n, f) { (listeners[n] ||= new Set()).add(f); return () => listeners[n].delete(f); },
    setLook(yaw, pitch) { input.yaw = wrap(yaw); input.pitch = clamp(pitch, -AIM.maxPitch, AIM.maxPitch); },
    set(k, v) { if (!(k in DEFAULTS) || !fits(k, v)) return; settings[k] = custom[k] = tidy(k, v); write('sbs.controls', custom); if (k.startsWith('toggle')) crouchOn = sprintOn = aimOn = false; emit('settings', k); },
    resetSettings() { Object.assign(settings, DEFAULTS); for (const k in custom) delete custom[k]; write('sbs.controls', custom); emit('settings'); },
    bind(action, slot, code) {
      if (action === 'menu' || !binds[action] || !(slot >= 0 && slot < 4) || code === 'Escape' || code === 'Pad9' || /^Pad/.test(code) !== slot > 1) return null;
      const from = byCode.get(code) || null; for (const a in binds) binds[a] = binds[a].map(c => (c === code ? null : c));
      binds[action][slot] = code; saveBinds(); return from === action ? null : from;
    },
    unbind(action, slot) { if (action !== 'menu' && binds[action]) { binds[action][slot] = null; saveBinds(); } },
    resetBinds() { for (const a in binds) binds[a] = base(a); saveBinds(); },
    capture(fn, kind = 'any') { capturing = fn ? { fn, kind, since: performance.now() } : null; letGo(); },
    label(code) {
      if (!code) return ''; if (/^Pad/.test(code)) return padStyle[+code.slice(3)] || code; if (KEY_NAMES[code]) return KEY_NAMES[code];
      return layout?.get(code)?.toUpperCase() || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
    },
    prompt(action) { const b = binds[action]; if (!b) return ''; if (device === 'touch') return ''; const c = device === 'pad' ? b[2] || b[3] : b[0] || b[1]; return input.label(c); },
    rumble(strong, weak, ms) {
      if (!settings.rumble) return;
      if (device === 'pad') { const p = pads()[padIndex]; p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => { }); }
      else if (device === 'touch' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.round(ms * Math.max(strong, weak)));
    },
    fullscreen() {
      if (document.fullscreenElement) return document.exitFullscreen().catch(() => { });
      const go = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); return Promise.resolve(go).then(() => { screen.orientation?.lock?.('landscape').catch(() => { }); }).catch(() => { });
    },
    enable(on) {
      on = !!on; letGo(); enabled = on; active0 = active(); if (!on) abort = 0; seen = ''; crouchOn = sprintOn = aimOn = aimSpoilt = false; touch.show();
      if (on) { if (device === 'mouse') lock(); } else unlock();
    },
    update, sample, resync, dispose,
  };

  // ---- the mouse ----
  let raw = true, loose = 0, wantLock = 0, letting = false, refused = 0, lastMove = 0, escAt = -1e9;
  async function ask(click) {
    try { await canvas.requestPointerLock(raw ? { unadjustedMovement: true } : undefined); refused = 0; }
    catch (e) { if (raw && e?.name === 'NotSupportedError') { raw = false; return ask(click); } if (click) refused++; }
  }
  function lock() { if (input.locked || !canvas.requestPointerLock) return; wantLock = 1.8; retry = 0; }
  function unlock() { wantLock = 0; if (input.locked) { letting = true; document.exitPointerLock(); } }
  let retry = 0;
  // After Esc the browser refuses to capture the mouse again for a second and a bit: keep asking, and look around without it meanwhile.
  function chaseLock(dt) {
    if (!wantLock || input.locked || !active() || device !== 'mouse') return;
    retry -= dt; wantLock = Math.max(0, wantLock - dt); if (retry <= 0) { retry = .25; if (navigator.userActivation ? navigator.userActivation.isActive : true) ask(); }
  }
  function look(dx, dy, k) { input.yaw = wrap(input.yaw - dx * k); input.pitch = clamp(input.pitch - dy * k * (settings.invertY ? -1 : 1), -AIM.maxPitch, AIM.maxPitch); if (dx || dy) input.lookedAt = performance.now(); }
  const zoom = () => (input.aiming ? settings.aimSens : 1);
  const onMove = e => {
    if (!active() || performance.now() - touch.at < 900) return;              // browsers send fake mouse events after a touch
    const mine = input.locked; if (!mine && !(wantLock > 0 || refused > 3)) return;
    // Lost button releases: the browser knows what is really down.
    if (device === 'mouse') { if (!(e.buttons & 1)) release('Mouse0'); if (!(e.buttons & 2)) release('Mouse2'); if (!(e.buttons & 4)) release('Mouse1'); }
    const dx = e.movementX || 0, dy = e.movementY || 0, m = Math.abs(dx) + Math.abs(dy); if (!m) return;
    const spike = m > 900 && lastMove < m / 20; lastMove = m; if (spike) return;                  // some drivers report one huge jump after a capture
    setDevice('mouse'); look(dx, dy, COUNT * settings.sens * zoom());
  };
  const onMouse = e => {
    if (performance.now() - touch.at < 900) return; const code = 'Mouse' + e.button;
    if (capturing) { if (e.type === 'mousedown' && capturing.kind !== 'pad') { e.preventDefault(); e.stopPropagation(); caught(code); } return; }
    if (e.type === 'mouseup') { release(code); if (enabled && e.button > 2) e.preventDefault(); return; }
    if (!active()) return; if (e.target !== canvas && !input.locked && !(e.target instanceof Element && e.target.closest('.sbs-click'))) return;
    e.preventDefault(); canvas.focus({ preventScroll: true }); setDevice('mouse');
    if (!input.locked) { const free = refused > 3; wantLock = 1.8; retry = .25; ask(true); if (!free) return; }        // the click that captures the mouse does not throw
    press(code);
  };
  const onWheel = e => { if (!active()) return; if (e.target !== canvas && !input.locked) return; e.preventDefault(); const c = e.deltaY < 0 ? 'WheelUp' : 'WheelDown'; if (byCode.has(c) && !wheel.has(c)) { press(c); } wheel.set(c, .06); };
  const onLock = () => {
    if (input.locked) { wantLock = 0; refused = 0; lastMove = 0; return; }
    const ours = letting; letting = false; if (ours || !enabled || app.paused) return;
    letGo(); if (performance.now() - escAt > 120) openMenu();                                      // Esc, alt-tab, or the browser took it away
  };
  function openMenu() {
    if (!enabled) return; emit('menu');
    const e = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }); e.fromInput = true; (document.activeElement || document.body).dispatchEvent(e);
  }

  // ---- the keyboard ----
  let layout = null; navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; emit('binds'); }, () => { });
  function caught(code) { const c = capturing; if (!c) return; capturing = null; letGo(); eaten = code; c.fn(code); }
  let eaten = null, padEaten = false;
  const onKey = e => {
    if (e.fromInput) return;
    const code = e.code || e.key, isDown = e.type === 'keydown';
    if (capturing && isDown) { if (e.repeat) return; e.preventDefault(); e.stopImmediatePropagation(); if (code === 'Escape') { const c = capturing; capturing = null; c.fn(null); } else if (capturing.kind !== 'pad') caught(code); return; }
    if (!isDown) { release(code); if (code === eaten) eaten = null; if (/^(Meta|OS)/.test(code)) letGo(); if (active() && byCode.has(code) && !typing(e.target)) e.preventDefault(); return; }
    if (code === 'Escape') { escAt = performance.now(); if (enabled) letGo(); return; }
    if (!active() || typing(e.target) || code === eaten) return;
    // Keep the browser's own shortcuts out of a snowball fight. Reload (F5), full screen and the developer tools stay.
    const free = /^F\d+$/.test(code) || (e.ctrlKey && e.shiftKey) || e.metaKey;
    if (!free) e.preventDefault(); if (e.metaKey) return;
    if (!e.shiftKey) { release('ShiftLeft'); release('ShiftRight'); } if (!e.ctrlKey) { release('ControlLeft'); release('ControlRight'); }        // releases that never arrived
    const a = byCode.get(code); if (!a) return; if (e.repeat && (down.has(code) || !REPEATS.has(a))) return;
    setDevice('mouse'); press(code); if (e.repeat) taps.delete(a);
    if (!input.locked && refused <= 3) { wantLock = Math.max(wantLock, .6); }
  };
  // Ctrl is crouch and W is forward, and together they close the tab. No page can stop that, but it may ask first.
  const onUnload = e => { if (active() && (down.has('ControlLeft') || down.has('ControlRight'))) { e.preventDefault(); e.returnValue = ''; } };
  const onBlur = () => letGo(), onHide = () => { if (document.hidden) letGo(); };
  const onContext = e => { if (enabled && !typing(e.target)) e.preventDefault(); };
  const onFull = () => { if (document.fullscreenElement) navigator.keyboard?.lock?.(['Escape', 'KeyW', 'KeyT', 'KeyN', 'KeyQ', 'Tab', 'ControlLeft']).catch(() => { }); else navigator.keyboard?.unlock?.(); };

  // ---- gamepads ----
  const pads = () => { try { return navigator.getGamepads?.() || []; } catch { return []; } };
  function readPad(dt) {
    padX = padY = lookX = lookY = 0; if (!document.hasFocus()) return;
    let g = pads()[padIndex];
    for (const p of pads()) if (p?.connected && p.index !== padIndex && (!g?.connected || p.buttons.some(b => b.pressed))) { padIndex = p.index; g = p; padStyle = /054c|dualsense|dualshock|playstation|wireless controller/i.test(p.id) ? PS_NAMES : PAD_NAMES; if (device === 'pad') emit('device', 'pad'); }
    if (!g?.connected) { for (const c of [...down.keys()]) if (/^Pad/.test(c)) release(c); return; }
    const ax = g.axes, lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0;
    // A button that was down when the menu came or went counts again only after it has been up.
    if (padEaten) { if (g.buttons.some(b => b.pressed)) return; padEaten = false; }
    let any = Math.hypot(lx, ly) > .35 || Math.hypot(rx, ry) > .35;
    for (let i = 0; i < Math.min(17, g.buttons.length); i++) {
      const c = 'Pad' + i, b = g.buttons[i], was = down.has(c), on = i === 6 || i === 7 ? b.value > (was ? .2 : .35) || (b.pressed && !b.value) : b.pressed;
      if (on && !was) { any = true; if (capturing) { if (capturing.kind !== 'keys' && c !== 'Pad9') { padEaten = true; caught(c); } return; } press(c); } else if (!on && was) release(c);
    }
    if (any) setDevice('pad'); if (device !== 'pad') return;
    const k = stickCurve(lx, ly, 1.15); padX = lx * k; padY = -ly * k;
    const r = stickCurve(rx, ry); lookX = rx * r; lookY = ry * r;
    boost = Math.hypot(rx, ry) > .93 ? Math.min(1, boost + dt / STICK.boostIn) : 0;                // held against the rim: turn around faster
  }
  // In menus the pad walks the page's own buttons.
  let navWait = 0;
  function padMenu(dt) {
    navWait -= dt; const g = pads()[padIndex]; if (device !== 'pad' || !g) return;
    if (padHit('Pad0')) { const f = document.activeElement; if (f && f !== document.body && f !== canvas) f.click(); else focusables()[0]?.focus(); }
    if (padHit('Pad1')) { const f = document.activeElement || document.body, e = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }); e.fromInput = true; f.dispatchEvent(e); }
    let x = (down.has('Pad15') ? 1 : 0) - (down.has('Pad14') ? 1 : 0), y = (down.has('Pad13') ? 1 : 0) - (down.has('Pad12') ? 1 : 0);
    if (!x && !y) { const lx = g.axes[0] || 0, ly = g.axes[1] || 0; if (Math.hypot(lx, ly) > .5) { if (Math.abs(lx) > Math.abs(ly)) x = Math.sign(lx); else y = Math.sign(ly); } }
    if (!x && !y) { navWait = 0; return; } if (navWait > 0) return; navWait = navWait === 0 || navWait < -.05 ? .34 : .14;
    const f = document.activeElement;
    if (x && f?.type === 'range') { const n = Math.max(1, Math.round((f.max - f.min) / (+f.step || 1) / 30)); if (x > 0) f.stepUp(n); else f.stepDown(n); f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const list = focusables(); if (!list.length) return; if (!list.includes(f)) { list[0].focus(); return; }
    const a = f.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, score = Infinity;
    for (const o of list) { if (o === f) continue; const b = o.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay, go = dx * x + dy * y, off = Math.abs(dx * y) + Math.abs(dy * x); if (go < 4) continue; const s = go + off * 2.2; if (s < score) { score = s; best = o; } }
    best?.focus(); best?.scrollIntoView?.({ block: 'nearest' });
  }
  const padSeen = new Set(); const padHit = c => { const on = down.has(c), was = padSeen.has(c); if (on) padSeen.add(c); else padSeen.delete(c); return on && !was; };
  const focusables = () => [...document.querySelectorAll('#ui button, #ui input, #ui select, #ui a[href], #ui [tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && !e.closest('.sbs-touch, .sbs-click') && e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false && e.getClientRects().length);

  // ---- glass ----
  const touch = createTouch(canvas, app, input, { press, release, taps, setDevice, openMenu, abort: () => { abort = .24; }, look: (dx, dy) => look(dx, dy, GLASS * settings.touchSens * slow), active, get enabled() { return enabled; }, get device() { return device; } });

  // Crossing somebody slows the turn a little, never pulls. Pad and glass only: a mouse needs no help.
  const ALIVE = { x: 0, y: 0, z: 0 };
  let sightT = 0, sightOn = -1, sightOk = false;
  function friction(dt) {
    slow = 1; const me = app.myView; if (!settings.friction || device === 'mouse' || !me?.alive || !app.views) return;
    const cp = Math.cos(input.pitch), dx = Math.sin(input.yaw) * cp, dy = Math.sin(input.pitch), dz = Math.cos(input.yaw) * cp;
    const s = input.first ? 0 : input.left ? -AIM.side : AIM.side, ox = me.x - Math.cos(input.yaw) * s, oy = me.y + AIM.y, oz = me.z + Math.sin(input.yaw) * s;
    let best = 0, who = -1;
    for (const v of app.views) {
      if (!v || !v.alive || v.team === me.team) continue; const h = v.height || 1.74, tx = v.x - ox, tz = v.z - oz, d = Math.hypot(tx, tz); if (d > 32 || d < 1) continue;
      const t = tx * dx + tz * dz; if (t <= 0) continue; const side = Math.hypot(tx - dx * t, tz - dz * t), up = oy + dy * t - (v.y + h * .55);
      const k = 1 - clamp((Math.hypot(side / (.45 + d * .018), up / (h * .6 + d * .03))) - .35, 0, .65) / .65; if (k > best) { best = k; who = v.slot; Object.assign(ALIVE, { x: v.x, y: v.y + h * .7, z: v.z }); }
    }
    if (who < 0) return; sightT -= dt; if (who !== sightOn || sightT <= 0) { sightOn = who; sightT = .12; sightOk = !app.world || !app.world.ray(me.x, me.y + 1.6, me.z, ALIVE.x, ALIVE.y, ALIVE.z); }
    if (sightOk) slow = 1 - .42 * best;
  }

  // ---- once a frame ----
  let seen = '';
  // A new round puts everybody back on their own line, facing the other team. The eyes have to follow.
  function resync() {
    const st = app.state, p = st?.players?.[app.me]; if (!p) { seen = ''; return; }
    const key = p.team + ':' + st.levelId + ':' + st.matchNo + ':' + (st.phase === 'prep' || st.phase === 'warmup' ? st.phase : 'on');
    if (key === seen) return; const was = seen; seen = key;
    if (!was) { input.setLook(Number.isFinite(p.yaw) ? p.yaw : spawnYaw(p.team), 0); return; }
    if (st.phase === 'warmup' || (st.phase === 'prep' && was.split(':')[3] !== 'warmup')) { input.setLook(spawnYaw(p.team), 0); crouchOn = sprintOn = false; }
  }
  function update(dt) {
    const on = active(); if (on !== active0) { if (!on) { letGo(); if (app.paused) unlock(); } else { down.clear(); taps.clear(); padEaten = true; if (device === 'mouse') lock(); } active0 = on; touch.show(); }
    if (abort > 0 && !(app.paused && app.session?.mode === 'solo')) abort -= dt;                   // alone, the world stands still in the menu: so does this
    fresh.clear(); for (const [c, t] of wheel) { if (t - dt <= 0) { wheel.delete(c); release(c); } else wheel.set(c, t - dt); }
    readPad(dt); chaseLock(dt);
    if (!enabled) { taps.clear(); padMenu(dt); return; }
    if (!on) { if (taps.has('menu') && app.paused) openMenu(); taps.clear(); padMenu(dt); hint(false); return; }
    padHit('Pad0'); padHit('Pad1');
    for (const a of taps) fresh.add(a); taps.clear(); resync();
    if (fresh.has('menu')) { openMenu(); return; }
    const me = app.myView, winding = me?.act === 'windup';
    if (me?.alive !== false) {
      if (fresh.has('view')) { input.first = !input.first; write('sbs.view', { first: input.first, left: input.left }); }
      if (fresh.has('shoulder')) { input.left = !input.left; write('sbs.view', { first: input.first, left: input.left }); }
    }
    if (settings.toggleCrouch || device === 'pad' || device === 'touch') { if (fresh.has('crouch')) crouchOn = !crouchOn; if (fresh.has('roll') || fresh.has('sprint')) crouchOn = false; } else crouchOn = false;
    // Called off with the throw button still down: that button is done until it has been let go.
    if (fresh.has('throw') || !held('throw')) calledOff = false; if (fresh.has('aim') && winding) calledOff = true;
    if (fresh.has('aim')) { aimSpoilt = winding; if (settings.toggleAim && !winding) aimOn = !aimOn; } else if (!held('aim')) aimSpoilt = false;
    if (settings.toggleSprint || device === 'pad') { if (fresh.has('sprint')) sprintOn = !sprintOn; if (axes().mz < .3) sprintOn = false; } else sprintOn = false;
    friction(dt);
    if (lookX || lookY) { const k = settings.padSens * slow * (input.aiming ? .55 : 1) * dt; look(lookX * STICK.yaw * (1 + STICK.boost * boost), lookY * STICK.pitch, k); }
    if (touch.sprint) crouchOn = false;
    touch.update(dt, me); hint(device === 'mouse' && !input.locked && !wantLock && refused <= 3);
  }
  const ax = { mx: 0, mz: 0 };
  // Both ways at once: the key pressed last wins, so a quick change of direction never stalls.
  function when(a) { let t = down.get('Touch:' + a) || 0; for (const c of binds[a]) if (c) t = Math.max(t, down.get(c) || 0); return t; }
  function axes() {
    const l = when('left'), r = when('right'), f = when('forward'), b = when('back');
    ax.mx = clamp((r > l ? 1 : l > r ? -1 : 0) + padX + touch.mx, -1, 1); ax.mz = clamp((f > b ? 1 : b > f ? -1 : 0) + padY + touch.mz, -1, 1);
    const d = Math.hypot(ax.mx, ax.mz); if (d > 1) { ax.mx /= d; ax.mz /= d; } return ax;
  }
  function sample() {
    out.yaw = input.yaw; out.pitch = input.pitch; out.mx = out.mz = 0;
    let btn = (input.first ? BTN.first : 0) | (input.left ? BTN.left : 0);
    if (active()) {
      const m = axes(); out.mx = m.mx; out.mz = m.mz;
      for (const a in BITS) if (held(a) || fresh.has(a)) btn |= BITS[a];
      if (settings.toggleAim && !fresh.has('aim')) btn &= ~BTN.cancel;                              // a toggled aim must not hold the cancel button down
      if (touch.sprint || (settings.toggleSprint || device === 'pad' ? sprintOn : held('sprint'))) btn |= BTN.sprint;
      if (settings.toggleCrouch || device === 'pad' || device === 'touch' ? crouchOn : held('crouch')) btn |= BTN.crouch;
    } else if (crouchOn) btn |= BTN.crouch;
    if (calledOff) btn &= ~BTN.fire;
    // Calling a throw off needs a fresh press of cancel, so let go of it for a moment first. The arm comes down in the same breath, or it would go straight up again.
    if (abort > 0) btn = (btn & ~(BTN.cancel | BTN.fire)) | (abort < .19 ? BTN.cancel : BTN.fire);
    out.btn = btn; return out;
  }

  // ---- a line for people whose mouse is still theirs ----
  const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'sbs-click'; chip.hidden = true; chip.textContent = 'Click to take aim'; chip.tabIndex = -1;
  const hint = on => { if (chip.hidden === on) chip.hidden = !on; };
  style(); (document.querySelector('#ui') || document.body).append(chip);

  const wires = [[document, 'mousemove', onMove], [document, 'mousedown', onMouse, true], [document, 'mouseup', onMouse, true], [document, 'wheel', onWheel, { passive: false }], [document, 'pointerlockchange', onLock],
    [document, 'keydown', onKey, true], [document, 'keyup', onKey, true], [window, 'blur', onBlur], [document, 'visibilitychange', onHide], [window, 'pagehide', onBlur], [document, 'contextmenu', onContext], [window, 'beforeunload', onUnload], [document, 'fullscreenchange', onFull]];
  for (const [t, n, f, o] of wires) t.addEventListener(n, f, o);
  function dispose() { unlock(); for (const [t, n, f, o] of wires) t.removeEventListener(n, f, o); chip.remove(); touch.dispose(); }
  document.body.classList.add('in-mouse');
  if (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) setDevice('touch');
  return input;
}

// ------------------------------------------------------------------------------------------------------------- glass
// Left thumb: a stick that appears where you put it; pushed past its rim it sprints. Right thumb: look anywhere, buttons in an arc around it.
// Hold the big one to wind up, keep dragging to aim, let go to throw; slide onto the cross to call it off.
const ICON = {
  throw: '<circle cx="12" cy="12" r="7.2" fill="currentColor" stroke="none"/><path d="M8.6 10.2a4 4 0 0 1 3-2.4" stroke="#7f9fc0"/>',
  roll: '<path d="M19 12a7 7 0 1 1-2.6-5.4"/><path d="M19.6 3.2v4.4h-4.4"/>',
  pack: '<path d="M4 13c0 4.6 3.4 7 8 7s8-2.4 8-7"/><circle cx="12" cy="9" r="4.6"/>',
  crouch: '<path d="m5 7 7 6 7-6M5 13l7 6 7-6"/>',
  build: '<path d="M3 6h18v13H3zM3 12.5h18M9 6v6.5M15 12.5V19"/>',
  view: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  shoulder: '<path d="M8 7 3.5 11.5 8 16M3.5 11.5h17M16 7l4.5 4.5L16 16"/>',
  emote: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 14c1.8 2.6 5.6 2.6 7.4 0M9 9.4v.2M15 9.4v.2"/>',
  menu: '<path d="M8.5 5v14M15.5 5v14"/>', scores: '<path d="M4 19v-7h4.6v7M8.6 19V5h5.8v14M14.4 19v-9H20v9z"/>', cancel: '<path d="m6 6 12 12M18 6 6 18"/>',
  emote1: '<path d="M7 12V7.2a1.4 1.4 0 0 1 2.8 0V5.6a1.4 1.4 0 0 1 2.8 0v1.2a1.4 1.4 0 0 1 2.8 0v2a1.3 1.3 0 0 1 2.6 0V14c0 4-2.4 6.4-6 6.4-3 0-4.4-1.4-5.8-4L4.6 13.2a1.4 1.4 0 0 1 2.4-1.2z"/>',
  emote2: '<circle cx="12" cy="12" r="8.5"/><path d="M8 9.5 10.5 10.5M16 9.5 13.5 10.5M9.5 14h5v1.8a2.5 2.5 0 0 1-5 0z"/>',
  emote3: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  emote4: '<circle cx="12" cy="6" r="2.6"/><path d="M12 9v6M12 10 4 7c0 4 2 6 8 6 6 0 8-2 8-6zM12 14l-5 6h10z"/>',
};
function createTouch(canvas, app, input, io) {
  const root = document.createElement('div'); root.className = 'sbs-touch'; root.hidden = true;
  const btn = (a, cls = '') => `<div class="b ${a} ${cls}" data-a="${a}" role="button" aria-label="${a}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[a]}</svg></div>`;
  root.innerHTML = `<div class="stick"><i></i></div>${btn('throw')}${btn('roll')}${btn('pack')}${btn('crouch')}${btn('build')}${btn('shoulder', 'small')}${btn('view', 'small')}${btn('emote', 'small')}${btn('menu', 'small')}${btn('scores', 'small')}<div class="b cancel" data-a="cancel" aria-hidden="true"><svg viewBox="0 0 24 24">${ICON.cancel}</svg></div><div class="row" hidden>${[1, 2, 3, 4].map(n => btn('emote' + n, 'small')).join('')}</div>`;
  (document.querySelector('#ui') || document.body).prepend(root);
  const $ = c => root.querySelector(c), stick = $('.stick'), knob = stick.querySelector('i'), big = $('.throw'), cross = $('.cancel'), row = $('.row'), buildB = $('.build'), crouchB = $('.crouch'), packB = $('.pack');
  const fingers = new Map(); let full = false, R = 56;
  const t = { mx: 0, mz: 0, sprint: false, throwing: false, at: -1e9 };
  const over = (el, x, y, pad = 14) => { const r = el.getBoundingClientRect(); return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad; };
  function stickTo(f, x, y) {
    let dx = x - f.x0, dy = y - f.y0; const d = Math.hypot(dx, dy);
    if (d > R * 1.5) { const k = (d - R * 1.5) / d; f.x0 += dx * k; f.y0 += dy * k; dx = x - f.x0; dy = y - f.y0; place(f.x0, f.y0); }       // the base follows a thumb that wanders off
    const e = Math.hypot(dx, dy), n = e < R * .16 ? 0 : Math.min(1, (e - R * .16) / (R * .7)) / e;
    t.mx = dx * n; t.mz = -dy * n; t.sprint = e > R * 1.18 && -dy > Math.abs(dx) * .8; stick.classList.toggle('fast', t.sprint);
    const s = Math.min(1, R / (e || 1)); knob.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
  }
  const place = (x, y) => { const r = root.getBoundingClientRect(); stick.style.left = x - r.left + 'px'; stick.style.top = y - r.top + 'px'; stick.style.bottom = 'auto'; };
  function start(e) {
    if (e.pointerType === 'mouse') return; e.preventDefault(); io.setDevice('touch'); if (!io.active()) return;
    R = stick.offsetWidth / 2 || 56; const b = e.target instanceof Element ? e.target.closest('.b') : null, a = b?.dataset.a, x = e.clientX, y = e.clientY, f = { kind: 'look', a: null, b: null, x0: x, y0: y, x, y };
    try { root.setPointerCapture(e.pointerId); } catch { }
    if (a === 'emote') { row.hidden = !row.hidden; return; } if (a && a !== 'cancel') {
      f.a = a; f.b = b; b.classList.add('on'); if (a.startsWith('emote')) row.hidden = true;
      if (a === 'throw') { f.kind = 'throw'; t.throwing = true; root.classList.add('winding'); } else f.kind = 'button';
      io.press('Touch:' + a, a);
    } else if (x < innerWidth * .42 && ![...fingers.values()].some(o => o.kind === 'move')) { f.kind = 'move'; place(x, y); stick.classList.add('on'); stickTo(f, x, y); }
    fingers.set(e.pointerId, f);
  }
  function move(e) {
    const f = fingers.get(e.pointerId); if (!f) return; e.preventDefault(); const list = e.getCoalescedEvents?.() || [], x = e.clientX, y = e.clientY;
    if (f.kind === 'move') stickTo(f, x, y);
    else {                                                 // every other finger also looks, so no thumb is ever stuck on a button
      const dx = x - f.x, dy = y - f.y, v = Math.hypot(dx, dy) / Math.max(1, list.length), k = 1 + Math.min(.8, v / 26);           // a flick turns further
      if (f.kind !== 'button' || Math.hypot(x - f.x0, y - f.y0) > 12) io.look(dx * k, dy * k);
      if (f.kind === 'throw') cross.classList.toggle('on', over(cross, x, y));
    }
    f.x = x; f.y = y;
  }
  function end(e) {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
    if (f.kind === 'move') { t.mx = t.mz = 0; t.sprint = false; rest(); return; }
    if (f.a) { f.b.classList.remove('on'); io.release('Touch:' + f.a); }
    if (f.kind === 'throw') { t.throwing = false; root.classList.remove('winding'); if (e.type === 'pointercancel' || over(cross, e.clientX, e.clientY)) io.abort(); cross.classList.remove('on'); }
    if (f.a === 'menu' && e.type === 'pointerup') return;
    if (!full && e.type === 'pointerup' && !document.fullscreenElement && Math.min(screen.width, screen.height) < 600) { full = true; input.fullscreen(); }               // once: the address bar eats a third of a phone
  }
  const rest = () => { stick.classList.remove('on', 'fast'); stick.style.left = stick.style.top = stick.style.bottom = ''; knob.style.transform = ''; };
  const wires = [['pointerdown', start], ['pointermove', move], ['pointerup', end], ['pointercancel', end]]; for (const [n, f] of wires) root.addEventListener(n, f, { passive: false });
  // The first touch arrives while the mouse layout is up: the canvas has to notice it.
  const first = e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') { t.at = performance.now(); if (e.type === 'pointerdown') io.setDevice('touch'); } }; for (const n of ['pointerdown', 'pointerup']) window.addEventListener(n, first, true);
  const still = e => { if (io.enabled && io.device === 'touch' && (e.target === canvas || root.contains(e.target))) e.preventDefault(); }; document.addEventListener('touchmove', still, { passive: false }); root.addEventListener('touchstart', still, { passive: false });
  let shown = '';
  return Object.assign(t, {
    show() { const on = io.enabled && io.device === 'touch' && !app.paused; if (root.hidden === on) { root.hidden = !on; if (!on) this.drop(); } },
    drop() { fingers.clear(); t.mx = t.mz = 0; t.sprint = t.throwing = false; root.classList.remove('winding'); for (const b of root.querySelectorAll('.b.on')) b.classList.remove('on'); rest(); },
    update(dt, me) {
      if (root.hidden || !me) return; const phase = app.state?.phase, live = phase === 'fight' || phase === 'whiteout', charge = me.act === 'windup' ? me.charge : 0;
      const k = [live && me.ammo?.length ? 1 : 0, phase === 'prep' && me.builds > 0 ? 1 : 0, me.crouch, (me.ammo?.length ?? 0) < 5 && (live || phase === 'prep') ? 1 : 0, me.alive ? 1 : 0, Math.round(charge * 40), me.cool > 0 ? 1 : 0].join();
      if (k === shown) return; shown = k; const [ammo, build, low, pack, alive, , cool] = k.split(',').map(Number);
      big.classList.toggle('dim', !ammo && !!alive); big.style.setProperty('--charge', charge); buildB.hidden = !build || !alive; crouchB.classList.toggle('lit', !!low); packB.classList.toggle('dim', !pack);
      $('.roll').classList.toggle('dim', !!cool); root.classList.toggle('out', !alive);
    },
    dispose() { root.remove(); for (const n of ['pointerdown', 'pointerup']) window.removeEventListener(n, first, true); document.removeEventListener('touchmove', still); },
  });
}
function style() {
  if (document.getElementById('sbs-touch-css')) return; const s = document.createElement('style'); s.id = 'sbs-touch-css';
  s.textContent = `
.sbs-click { position: absolute; left: 50%; bottom: 24%; transform: translateX(-50%); z-index: 6; border: 0; border-radius: 999px; padding: 12px 22px; font: 700 17px/1.2 system-ui, "Segoe UI", sans-serif; color: #17304e; background: rgba(255,255,255,.92); box-shadow: 0 6px 24px rgba(8,20,40,.35); cursor: pointer; }
.sbs-click[hidden] { display: none; }
.sbs-touch { position: absolute; inset: 0; z-index: 3; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; overflow: hidden; --u: clamp(.78px, min(100vw / 780, 100vh / 390), 1.35px); --r: env(safe-area-inset-right, 0px); --l: env(safe-area-inset-left, 0px); --b: env(safe-area-inset-bottom, 0px); }
@supports (height: 1dvh) { .sbs-touch { --u: clamp(.78px, min(100dvw / 780, 100dvh / 390), 1.35px); } }
@media (orientation: portrait) { .sbs-touch { --u: clamp(.78px, min(100vw / 430, 100vh / 700), 1.35px); } }
.sbs-touch[hidden], .sbs-touch [hidden] { display: none !important; }
.sbs-touch .b, .sbs-touch .stick { position: absolute; border-radius: 50%; box-sizing: border-box; color: #fff; background: rgba(16,34,62,.38); border: 1.5px solid rgba(255,255,255,.42); box-shadow: 0 2px 10px rgba(6,16,34,.28), inset 0 1px 0 rgba(255,255,255,.18); }
.sbs-touch .b { width: calc(var(--s) * var(--u)); height: calc(var(--s) * var(--u)); right: calc(var(--x) * var(--u) + var(--r)); bottom: calc(var(--y) * var(--u) + var(--b)); --s: 58; display: grid; place-items: center; transition: transform .08s, background .12s, opacity .15s; }
.sbs-touch .b svg { width: 52%; height: 52%; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; filter: drop-shadow(0 1px 2px rgba(0,0,0,.35)); }
.sbs-touch .b.on { transform: scale(.92); background: rgba(255,255,255,.34); }
.sbs-touch .b.lit { background: rgba(255,214,140,.4); border-color: rgba(255,226,170,.9); }
.sbs-touch .b.dim { opacity: .45; }
.sbs-touch .throw { --s: 88; --x: 30; --y: 30; border-width: 2px; }
.sbs-touch .throw::after { content: ""; position: absolute; inset: calc(-7 * var(--u)); border-radius: 50%; background: conic-gradient(#ffd68c calc(var(--charge, 0) * 360deg), transparent 0); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px)); mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px)); }
.sbs-touch .roll { --s: 66; --x: 134; --y: 22; }
.sbs-touch .pack { --s: 62; --x: 118; --y: 104; }
.sbs-touch .crouch { --s: 56; --x: 34; --y: 138; }
.sbs-touch .build { --s: 56; --x: 194; --y: 92; }
.sbs-touch .shoulder { --s: 44; --x: 24; --y: 210; }
.sbs-touch .cancel { --s: 54; --x: 214; --y: 24; opacity: 0; pointer-events: none; border-color: rgba(255,150,130,.8); }
.sbs-touch.winding .cancel { opacity: 1; } .sbs-touch.winding .cancel.on { background: rgba(232,84,47,.75); transform: scale(1.12); }
.sbs-touch.winding .build { opacity: 0; }
.sbs-touch .small { --s: 44; }
.sbs-touch .view, .sbs-touch .emote, .sbs-touch .menu, .sbs-touch .scores { bottom: auto; top: calc(10 * var(--u) + env(safe-area-inset-top, 0px)); right: calc(var(--x) * var(--u) + var(--r)); }
.sbs-touch .menu { --x: 14; } .sbs-touch .scores { --x: 64; } .sbs-touch .view { --x: 114; } .sbs-touch .emote { --x: 164; }
.sbs-touch .row { position: absolute; top: calc(62 * var(--u) + env(safe-area-inset-top, 0px)); right: calc(40 * var(--u) + var(--r)); display: flex; gap: calc(8 * var(--u)); }
.sbs-touch .row .b { position: static; }
.sbs-touch .stick { width: calc(112 * var(--u)); height: calc(112 * var(--u)); left: calc(104 * var(--u) + var(--l)); top: auto; bottom: calc(-26 * var(--u) + var(--b)); transform: translate(-50%, -50%); opacity: .5; background: rgba(16,34,62,.24); pointer-events: none; }
.sbs-touch .stick:not(.on) { transform: translate(-50%, -62%); }
.sbs-touch .stick.on { opacity: .95; } .sbs-touch .stick.fast { border-color: #ffd68c; box-shadow: 0 0 0 5px rgba(255,214,140,.25); }
.sbs-touch .stick i { position: absolute; left: 50%; top: 50%; width: 46%; height: 46%; margin: -23%; border-radius: 50%; background: rgba(255,255,255,.72); box-shadow: 0 2px 8px rgba(6,16,34,.35); }
.sbs-touch.out .throw, .sbs-touch.out .roll, .sbs-touch.out .pack, .sbs-touch.out .crouch, .sbs-touch.out .shoulder, .sbs-touch.out .view, .sbs-touch.out .stick { display: none; }`;
  document.head.append(s);
}
