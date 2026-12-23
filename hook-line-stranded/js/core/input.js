// Keyboard and mouse. Keys are KeyboardEvent.code. Mouse buttons: 0 left, 2 right.
//   down(code) held | pressed(code) went down this frame | mouseDown(b) / mousePressed(b) / mouseReleased(b)
//   look: {x,y} mouse movement since last frame (pointer lock, or drag when not locked)
// Touch UI can drive the same state with setKey / setMouse / addLook.
export function createInput(canvas) {
  const keys = new Set(), hit = new Set(), buttons = new Set(), bhit = new Set(), brel = new Set();
  const look = { x: 0, y: 0 };
  let wheel = 0, wantLock = false, dragging = false, gaveBack = false, refused = 0;
  const lock = () => canvas.requestPointerLock?.();
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName);
  const setKey = (code, on) => { if (on) { if (!keys.has(code)) hit.add(code); keys.add(code); } else keys.delete(code); };
  const setMouse = (b, on) => { if (on) { if (!buttons.has(b)) bhit.add(b); buttons.add(b); } else if (buttons.delete(b)) brel.add(b); };
  addEventListener('keydown', e => { if (typing(e)) return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (!e.repeat) setKey(e.code, true); });
  addEventListener('keyup', e => setKey(e.code, false));
  addEventListener('blur', () => { keys.clear(); buttons.clear(); });
  // a lock can be granted late, after a menu has opened: give it straight back or the menu cannot be clicked
  document.addEventListener('pointerlockchange', () => {
    if (!wantLock && document.pointerLockElement === canvas) { gaveBack = true; document.exitPointerLock?.(); }
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('mousedown', e => {
    dragging = true; // unlocked, a drag still turns the view (and the fish you are holding)
    if (wantLock && document.pointerLockElement !== canvas) {
      // this click only captures the mouse; if the browser keeps refusing to, clicks must still play the game
      lock()?.then?.(() => { refused = 0; }, () => { refused++; });
      if (e.button === 0 && refused < 2) return;
    }
    setMouse(e.button, true);
  });
  addEventListener('mouseup', e => { dragging = false; setMouse(e.button, false); });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas || (dragging && e.buttons)) { look.x += e.movementX; look.y += e.movementY; }
  });
  addEventListener('wheel', e => { wheel += Math.sign(e.deltaY); }, { passive: true });
  return {
    down: c => keys.has(c), pressed: c => hit.has(c),
    mouseDown: b => buttons.has(b), mousePressed: b => bhit.has(b), mouseReleased: b => brel.has(b),
    look, get wheel() { return wheel; },
    get locked() { return document.pointerLockElement === canvas; },
    // modes that steer the camera ask for the pointer; menus give it back
    // a lock we gave back ourselves may be taken again without a click, so a catch card or a shop does not cost one
    setWantLock(v) {
      wantLock = v;
      if (!v && document.pointerLockElement === canvas) { gaveBack = true; document.exitPointerLock?.(); }
      else if (v && gaveBack) { gaveBack = false; if (document.pointerLockElement !== canvas) lock()?.catch?.(() => {}); }
    },
    setKey, setMouse, addLook(x, y) { look.x += x; look.y += y; },
    endFrame() { hit.clear(); bhit.clear(); brel.clear(); look.x = look.y = 0; wheel = 0; },
  };
}
