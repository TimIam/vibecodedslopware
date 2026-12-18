// Browser standard gamepad layout. Keep the game responsible for physical
// steering inertia, race state and the actions shared with keyboard controls.
const byId = id => document.getElementById(id);
const A = 1, B = 1 << 1, BACK = 1 << 8, START = 1 << 9;
const clamp = v => Math.max(0, Math.min(1, v));
const trigger = value => clamp((value - .045) / .955);
const steer = x => {
  const t = clamp((Math.abs(x) - .13) / .84);
  return Math.sign(x) * t * (.68 + .32 * t);
};
const visible = el => !el.disabled && el.getClientRects().length > 0;
const wrap = (n, length) => (n + length) % length;

function readPad(pad) {
  const { axes, buttons } = pad;
  const value = i => buttons[i]?.value ?? +!!buttons[i]?.pressed;
  let down = 0;
  for (let i = 0; i < 16; i++) {
    if (buttons[i]?.pressed || value(i) > .5) down |= 1 << i;
  }
  const x = axes[0] || 0, y = axes[1] || 0;
  const rx = axes[2] || 0, ry = axes[3] || 0;
  const dx = value(15) - value(14), dy = value(13) - value(12);
  const gas = Math.max(trigger(value(7)), value(0));
  const brake = trigger(value(6));
  const moved = (Math.hypot(x, y) > .32 ? 1 : 0) | (Math.hypot(rx, ry) > .35 ? 2 : 0)
    | (gas > .1 ? 4 : 0) | (brake > .1 ? 8 : 0);
  return {
    down, moved,
    x: dx || x, y: dy || y, rx, ry,
    controls: { turn: dx || steer(x), gas, brake, boost: !!(down & B) }
  };
}

// Match the visible actions instead of synthesizing keyboard events. This
// keeps host-only actions, disabled buttons and dynamic results in sync.
function menuPage() {
  if (!byId('overlay').hidden) return byId('overlay');
  if (!byId('room').hidden) return byId('lobby').hidden ? byId('setup') : byId('lobby');
  return document.querySelector('#game > .screen:not([hidden])');
}

function menuRows(page) {
  const rows = [];
  function row(scope, selector) {
    const items = [...scope.querySelectorAll(selector)].filter(visible);
    if (items.length) rows.push(items);
  }
  if (page.id === 'home') row(document, '#tools button');
  const root = page.closest('.screen');
  for (const el of root.querySelectorAll('button,input')) {
    if (!visible(el) || el.matches('#prev, #next')) continue;
    if (el.closest('#seas,#choices')) {
      if (rows.at(-1)?.[0].parentElement !== el.parentElement) row(el.parentElement, 'button');
    } else rows.push([el]);
  }
  return rows;
}

function focus(el) {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function createPad({ onPause, onReset, onBack, onDisconnect, onTrick }) {
  let slot = null, active = false, page = null, edit = null;
  let held = '', repeatAt = 0, trickReady = true;
  const previous = new Map();

  // Controller-only entry for invite codes and names. Normal typing or
  // tapping a field immediately takes control back from the pad.
  function finishEdit(cancel = false) {
    if (!edit) return;
    if (cancel) edit.field.value = edit.original;
    edit.hint.remove();
    edit.field.setSelectionRange(edit.field.value.length, edit.field.value.length);
    edit = null;
  }
  function startEdit(field) {
    const hint = document.createElement('small');
    hint.textContent = '↑↓ Letter   → Add   ← Delete   A Done   B Cancel';
    hint.style.cssText = 'display:block;margin-top:9px;color:var(--lemon);letter-spacing:0';
    field.after(hint);
    edit = { field, hint, original: field.value };
    if (!field.value) field.value = 'A';
    field.setSelectionRange(field.value.length - 1, field.value.length);
    hint.scrollIntoView({ block: 'nearest' });
  }
  function type(dir) {
    const { field } = edit;
    const letters = field.id === 'code' ? 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .-';
    const text = field.value;
    if (dir === 'left') field.value = text.slice(0, -1);
    else if (dir === 'right') {
      if (text.length < field.maxLength) field.value += 'A';
    } else {
      const i = letters.indexOf(text.slice(-1).toUpperCase());
      field.value = text.slice(0, -1) + letters[wrap(i + (dir === 'up' ? 1 : -1), letters.length)];
    }
    field.setSelectionRange(Math.max(0, field.value.length - 1), field.value.length);
  }

  function release() {
    finishEdit();
    delete document.body.dataset.pad;
    active = false;
    page = null;
    held = '';
  }
  window.addEventListener('pointerdown', release, true);
  window.addEventListener('keydown', release, true);

  function move(dir, cur) {
    if (edit) return type(dir);
    const rows = menuRows(page);
    if (!rows.length) return;
    const i = rows.findIndex(row => row.includes(cur));
    if (i < 0) return focus(rows[0][0]);
    const horizontal = dir === 'right' || dir === 'left';
    const delta = dir === 'up' || dir === 'left' ? -1 : 1;
    const row = rows[i];
    if (horizontal && cur.id === 'launch') {
      byId(delta > 0 ? 'next' : 'prev').click();
    } else if (horizontal && row.length > 1) {
      const target = row[wrap(row.indexOf(cur) + delta, row.length)];
      focus(target);
      if (target.closest('#seas,#choices')) target.click();
    } else {
      const other = rows[wrap(i + delta, rows.length)];
      focus(other.find(el => el.matches('.active,[aria-pressed=true]')) || other[0]);
    }
  }

  function menu({ x, y }, pressed, time) {
    const next = menuPage();
    if (!next || next.id === 'race') return;
    const root = next.closest('.screen');
    let cur = document.activeElement;
    const inPage = root.contains(cur) || (next.id === 'home' && cur.closest('#tools'));
    if (page !== next || !inPage || cur.disabled || cur.closest('[hidden]')) {
      page = next;
      finishEdit();
      if (held !== 'racing') held = '';
      const items = menuRows(page).flat();
      cur = items.find(el => el.classList.contains('hot')) || items.find(el => el.id === 'copy') || items[0];
      focus(cur);
    }
    // A turn held across the finish line must not move the results selection.
    if (held === 'racing' && Math.max(Math.abs(x), Math.abs(y)) < .36) held = '';
    if (pressed & B) return edit ? finishEdit(true) : onBack?.();
    if (pressed & START && page.id === 'overlay' && !byId('race').hidden && !byId('results')) return onBack?.();
    if (!cur) return;
    if (pressed & A) {
      if (edit) return finishEdit();
      if (cur.matches('input')) return startEdit(cur);
      return cur.click();
    }

    if (held === 'racing') return;
    const dir = Math.max(Math.abs(x), Math.abs(y)) < (held ? .36 : .55) ? ''
      : Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
    if (dir && (dir !== held || time >= repeatAt)) {
      move(dir, cur);
      repeatAt = time + (dir === held ? 145 : 370);
    }
    held = dir;
  }

  function poll(racing) {
    let pads;
    try { pads = navigator.getGamepads?.(); } catch { return null; }
    if (!pads) return null;
    if (slot !== null && !pads[slot]?.connected) {
      const notify = active;
      release();
      slot = null;
      if (notify) onDisconnect?.();
    }

    let state, pressed;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad?.connected) { previous.delete(i); continue; }
      const input = readPad(pad), last = previous.get(i);
      previous.set(i, input);
      const edges = input.down & ~last?.down;
      if (!document.hidden && (edges || (input.moved & ~last?.moved))) {
        slot = i;
        if (!active) document.body.dataset.pad = 'true';
        active = true;
      }
      if (i === slot) { state = input; pressed = edges; }
    }
    if (!active || !state || document.hidden) return null;
    const { rx, ry } = state;
    const magnitude = Math.hypot(rx, ry);
    if (!racing) {
      trickReady = magnitude < .4;
      menu(state, pressed, performance.now());
    } else {
      page = null;
      held = Math.max(Math.abs(state.x), Math.abs(state.y)) > .36 ? 'racing' : '';
      if (pressed & START) onPause?.();
      else if (pressed & BACK) onReset?.();
      else if (trickReady && magnitude > .7) {
        trickReady = false;
        onTrick?.(Math.abs(rx) > Math.abs(ry) ? rx > 0 ? 'right' : 'left' : ry > 0 ? 'down' : 'up');
      }
      if (magnitude < .4) trickReady = true;
    }
    return state.controls;
  }

  function rumble(power, durationMs) {
    if (!active || document.hidden) return;
    try {
      const pad = navigator.getGamepads()[slot];
      const motor = pad?.vibrationActuator || pad?.hapticActuators?.[0];
      if (!motor) return;
      const intensity = clamp(power), duration = Math.max(0, Math.min(durationMs, 1000));
      const result = motor.playEffect
        ? motor.playEffect('dual-rumble', { duration, weakMagnitude: intensity, strongMagnitude: intensity ** 2 })
        : motor.pulse?.(intensity, duration);
      result?.catch(() => {});
    } catch { /* Optional hardware support, sometimes blocked by browser policy. */ }
  }

  return { poll, rumble };
}
