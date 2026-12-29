// Turning the camera by hand. main.js asks this before it takes a mouse button for itself.
//   - hold Alt, or the middle button, and move the mouse: turns the camera in every mode
//   - the middle button held STILL opens the order wheel instead (wheel: js/ui-orders.js). Whichever comes first decides for the
//     whole press: STILL pixels of movement and it is the camera's, HOLD ms without them and it is the wheel's. A pointer that is
//     creeping is about to turn, so the wheel also waits until it has rested for REST ms. With the pointer taken (mouse look) the
//     mouse turns the camera without a button, so there the middle button opens the wheel at once
//   - the middle button let go again within QUICK ms, before anything else came of it, is a click: an order without the wheel
//   - the right button held and dragged turns it too in third and first person; let go without a drag it is a right
//     click like any other, only on the way up (tap)
//   - "always mouse look" (settings) takes the pointer in third and first person: a click in the world starts it, Escape
//     or any open window gives the pointer back
//   - a double tap of Alt puts the classic camera back where it started
//   - the browser's own menu stays shut over the game and its panels, and wherever a right press that began on the world ends, in every
//     mode; a right click that begins in a text field or on a link keeps it
// It holds no game rules: createLook({ canvas, rig, prefs: { get }, busy, tap, note }).
//   busy()        a window, a menu or the chat has the pointer
//   tap(ev)       a right button came up that turned nothing (ev: { clientX, clientY, button })
export const SPEED = 0.0042;           // radians for a pixel at 100% sensitivity
const DRAG = 5;                        // pixels the pointer may wander in a click
export const HOLD = 200, REST = 70, STILL = 6, QUICK = 330;
const DOUBLE = 330;                    // ms between two taps of Alt

export function createLook({ canvas, rig, prefs, busy = () => false, tap = () => {}, wheel = null, doc = globalThis.document, win = globalThis, now = () => performance.now() }) {
  let alt = false, altAt = -1e9, altMoved = 0, drag = null, locked = false, relock = false, mine = false, px = 0, py = 0, used = 0;
  const from3 = () => rig.lens !== 'classic';
  const turn = (dx, dy) => {
    if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;           // a browser hiccup, not a hand
    const k = SPEED * (prefs.get('camSens') ?? 1); used += Math.abs(dx) + Math.abs(dy); rig.look(dx * k, dy * k * (prefs.get('camInvert') ? -1 : 1));
  };
  const wantLock = () => prefs.get('camLook') === true && from3() && !busy();
  const lock = () => { try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { } };
  const drop = () => { if (locked) { try { doc.exitPointerLock?.(); } catch { } } };
  const cursor = () => canvas.classList.toggle('turning', !!(drag?.on || alt) && !locked);

  win.addEventListener('mousemove', ev => {
    const dx = ev.movementX ?? ev.clientX - px, dy = ev.movementY ?? ev.clientY - py; px = ev.clientX; py = ev.clientY;
    if (wheel?.on) { if (drag?.wheel && !(ev.buttons & 4)) { drag = null; wheel.cancel(); } else wheel.move(dx, dy); return; }
    if (drag?.wheel) { if (!(ev.buttons & 4)) drag = null; if (!locked) return; }      // closed with Esc: the rest of that press is nobody's
    if (locked) { turn(dx, dy); return; }
    if (drag) {
      if (!(ev.buttons & (drag.b === 1 ? 4 : 2))) { drag = null; cursor(); return; }      // let go outside the window
      if (dx || dy) drag.moved = now();
      if (drag.b === 1 && wheel) drag.d = Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) - STILL + DRAG + 0.01;      // how far from where it went down: a hand shakes
      else drag.d += Math.abs(dx) + Math.abs(dy);
      if (!drag.on && drag.d > DRAG) { drag.on = true; cursor(); turn(ev.clientX - drag.x, ev.clientY - drag.y); return; }
      if (drag.on) turn(dx, dy);
    } else if (alt && !busy()) { altMoved += Math.abs(dx) + Math.abs(dy); turn(dx, dy); }
  });
  win.addEventListener('mouseup', ev => {
    if (!drag || ev.button !== drag.b) return;
    const d = drag; drag = null; cursor(); const quick = d.b === 1 && !d.on && d.seen && now() - d.t < QUICK;
    if (d.wheel) { if (!wheel.on) return; if (quick && !wheel.pick) { wheel.cancel(); wheel.click?.(d.seen); } else wheel.release(); return; }
    if (quick) { wheel.click?.(d.seen); return; }
    if (!d.on && d.b === 2) tap({ clientX: d.x, clientY: d.y, button: 2 });
  });
  win.addEventListener('keydown', ev => {
    if (ev.key === 'ContextMenu' || ev.key === 'F10') mine = false;      // a menu asked for with the keyboard is no press on the world
    if (ev.key !== 'Alt') return;
    ev.preventDefault();                              // or the browser's own menu takes the keyboard
    if (ev.repeat || alt) return;
    alt = true; altMoved = 0; cursor();
  });
  win.addEventListener('keyup', ev => {
    if (ev.key !== 'Alt') return;
    ev.preventDefault(); if (!alt) return; alt = false; cursor();
    const t = now(); if (altMoved > 12) { altAt = -1e9; return; }
    if (t - altAt < DOUBLE) { altAt = -1e9; rig.north(); } else altAt = t;
  });
  // (the menu comes with the button's way up, over whatever the pointer has got to by then: that may be the chat's text field.
  // Nor is it a right click on a bag slot or a pet's button that the press happens to end on: they never hear of it.
  // mine: the last right press began on the world, and its menu is still to come)
  win.addEventListener('mousedown', ev => { mine = ev.button === 2 && ev.target === canvas; }, true);
  win.addEventListener('contextmenu', ev => { if (mine || !ev.target?.closest?.('input, textarea, select, a[href]')) ev.preventDefault(); if (mine && ev.target !== canvas) ev.stopPropagation?.(); if (drag?.b !== 2) mine = false; }, true);
  win.addEventListener('blur', () => { alt = false; drag = null; wheel?.cancel(); cursor(); });
  doc.addEventListener('pointerlockchange', () => { locked = doc.pointerLockElement === canvas; cursor(); });

  return {
    get locked() { return locked; }, get alt() { return alt; }, get turning() { return !!drag?.on || locked || (alt && altMoved > 0); }, get used() { return used; },
    /** A button went down on the world. True: it is the camera's now. */
    down(ev) {
      if (ev.button === 2) mine = true;
      if (ev.button === 1) { ev.preventDefault?.(); const [x, y] = this.at(ev); if (locked && !wheel?.can()) return true; drag = { b: 1, x, y, d: 0, on: false, t: now(), moved: now(), seen: wheel?.can() ? wheel.look(x, y) : null, wheel: false }; if (locked) drag.wheel = wheel.hold(x, y, drag.seen); return true; }
      if (!locked && wantLock()) { lock(); return true; }
      if (ev.button === 2 && from3() && !locked) { drag = { b: 2, x: ev.clientX, y: ev.clientY, d: 0, on: false }; return true; }
      return false;
    },
    /** Where the pointer counts: the middle of the picture while the mouse turns the camera. */
    at(ev) { return locked ? [win.innerWidth / 2, win.innerHeight / 2] : [ev.clientX, ev.clientY]; },
    /** Once a frame. */
    tick(dt) {
      if (wheel?.on && !wheel.can()) wheel.cancel();      // you died, or a window came up
      if (drag?.b === 1 && !drag.on && !drag.wheel && drag.seen && now() - drag.t >= HOLD && now() - drag.moved >= REST) { if (wheel.hold(drag.x, drag.y, drag.seen)) drag.wheel = true; else drag.seen = null; cursor(); }
      if (locked && !wantLock()) { relock = busy(); drop(); }
      else if (!locked && relock && wantLock()) { relock = false; lock(); }      // the window that took the pointer is closed
      // Alt with the pointer against the edge of the screen: go on turning
      if (alt && !locked && !drag && !wheel?.on && altMoved > 0 && !busy()) { const w = win.innerWidth; if (px <= 1) turn(-520 * dt, 0); else if (px >= w - 2) turn(520 * dt, 0); }
    },
  };
}
