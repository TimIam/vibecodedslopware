import { controls, hit, keyAction, keyName, onChange, padName, setMode, spaceLabel } from '/the-endgame-is-me/js/controls.js';
import { spaceKey } from '/the-endgame-is-me/js/world.js';

// Extra shortcuts never displace the player's saved ability or movement bindings.
const hopKeys = ['ShiftLeft', 'ShiftRight', 'KeyH'];
const viewKeys = ['KeyT', 'KeyV'];
const free = code => !keyAction(code);

export function createPlayControls(canvas, camera, press, pause) {
  const panel = document.createElement('aside');
  panel.id = 'playControls';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Play controls');
  panel.innerHTML = `
    <div class="keyGuide"></div>
    <div class="touchGuide">
      <div class="walkPad" aria-label="Drag to walk"><i></i><span>Walk</span></div>
      <div class="actions3d">
        <button type="button" data-action="hop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16M12 16V4m-6 6 6-6 6 6"/></svg>Hop</button>
        <button type="button" data-action="view">View</button>
        <button type="button" data-action="pause" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14m8-14v14"/></svg></button>
      </div>
    </div>`;
  canvas.parentNode.append(panel);
  const guide = panel.querySelector('.keyGuide'), pad = panel.querySelector('.walkPad');
  const stick = pad.querySelector('i');
  const motion = { x:0, y:0 };
  let finger = null, padHop, padView, last, touch = matchMedia('(pointer:coarse)').matches;
  function bindings() {
    const available = [0,3,1,2].filter(i => !Object.values(controls.pad).includes(i));
    [padHop,padView] = available;
    last = '';
  }
  bindings();
  onChange(bindings);

  function reset() {
    finger = null;
    motion.x = motion.y = 0;
    stick.style.transform = '';
    pad.classList.remove('moving');
  }
  function move(e) {
    if (e.pointerId !== finger) return;
    const rect = pad.getBoundingClientRect(), radius = rect.width * .32;
    const x = e.clientX - rect.left - rect.width/2, y = e.clientY - rect.top - rect.height/2;
    const distance = Math.hypot(x,y);
    const scale = distance < radius * .12 ? 0 : 1 / Math.max(radius,distance);
    motion.x = x * scale; motion.y = y * scale;
    stick.style.transform = 'translate('+motion.x*radius+'px,'+motion.y*radius+'px)';
  }
  pad.addEventListener('pointerdown', e => {
    if (finger !== null) return;
    e.preventDefault();
    finger = e.pointerId;
    pad.setPointerCapture(finger);
    pad.classList.add('moving');
    move(e);
  });
  pad.addEventListener('pointermove', move);
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    pad.addEventListener(event, e => { if (e.pointerId === finger) reset(); });
  }
  panel.addEventListener('pointerdown', e => {
    const action = e.target.closest('button')?.dataset.action;
    if (!action) return;
    e.preventDefault();
    if (action === 'hop') press.hop = true;
    if (action === 'view') camera.cycle();
    if (action === 'pause') pause();
  });
  // A convertible can change input methods mid-run.
  addEventListener('pointerdown', e => {
    touch = e.pointerType === 'touch' || matchMedia('(pointer:coarse)').matches;
    if (touch) setMode('keyboard');
  }, true);
  addEventListener('keydown', () => { touch = false; });
  function key(e) {
    if (!free(e.code) || e.metaKey || e.ctrlKey || e.altKey) return false;
    const hop = hopKeys.includes(e.code);
    if (!hop && !viewKeys.includes(e.code)) return false;
    if (!e.repeat) {
      setMode('keyboard');
      if (hop) press.hop = true;
      else camera.cycle();
    }
    return true;
  }
  function gamepad() {
    if (padHop != null && hit(padHop)) press.hop = true;
    if (padView != null && hit(padView)) camera.cycle();
  }
  function row(action, label, binding) {
    if (!binding) return;
    const item = document.createElement('div');
    item.dataset.action = action;
    const cap = document.createElement('kbd');
    cap.textContent = binding;
    item.append(label,cap);
    guide.append(item);
  }
  function update(visible, g) {
    panel.toggleAttribute('hidden', !visible);
    if (!visible) { if (finger !== null) reset(); return; }
    const gamepad = controls.mode === 'pad', handheld = touch && !gamepad;
    const close = camera.current() !== 'overhead', shake = spaceKey(g) === 'shake';
    const signature = [gamepad,handheld,close,shake,document.pointerLockElement === canvas].join();
    if (signature !== last) {
      last = signature;
      panel.classList.toggle('touch',handheld);
      if (!handheld) {
        if (finger !== null) reset();
        guide.replaceChildren();
        const movement = ['up','left','down','right'].map(a => keyName(controls.kb[a]));
        const walk = movement.every(n => n.length===1) ? movement.join('') : movement.join(' ');
        const shift = hopKeys.filter(free);
        const hop = shift.includes('ShiftLeft') && shift.includes('ShiftRight') ? 'Shift' : shift.length ? keyName(shift[0]) : '';
        const view = viewKeys.filter(free).map(keyName).join(' / ');
        const stickFor = role => controls.sticks.left === role ? 'L stick' : controls.sticks.right === role ? 'R stick' : '';
        row('walk','Walk', gamepad ? stickFor('move') || 'D-pad' : walk);
        row('hop','Hop', gamepad && padHop != null ? padName(padHop) : hop);
        row('aim',close ? 'Look' : 'Aim', gamepad ? stickFor('aim') || stickFor('tank') : close && !document.pointerLockElement ? 'Click + drag' : 'Mouse');
        row('space',shake ? 'Shake' : 'Roar', spaceLabel(true));
        row('view','View', gamepad && padView != null ? padName(padView) : view);
        row('pause','Pause', gamepad ? padName(controls.pad.pause) : 'P / Esc');
      }
    }
    panel.classList.toggle('jumping',!!g.boss.hopT);
    panel.classList.toggle('walking',!!g.boss.moving);
  }
  return { motion, reset, key, gamepad, update, get touch() { return touch && controls.mode !== 'pad'; } };
}
