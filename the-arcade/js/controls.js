// Walking the floor: keys, drag to look, click or tap, thumb stick, gamepad, and the glide between machines.
import * as THREE from 'three';
import { HALF_WIDTH } from './cabinets.js';

const EYE = 1.62;
const RADIUS = 0.24;
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
const TURN = { ArrowLeft: 1, ArrowRight: -1, KeyQ: 1, KeyE: -1 };

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function lookAngles(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

export function createWalker({ camera, dom, plan, calm, on }) {
  const pos = new THREE.Vector3(0, EYE, plan.startZ);
  const velocity = new THREE.Vector2();
  const keys = new Set();
  const stick = { x: 0, y: 0 };
  let yaw = 0, pitch = -0.02, glide = null, locked = false, bob = 0, stride = 0;

  const solid = (x, z) =>
    Math.abs(x) > HALF_WIDTH - 0.35 || z < plan.endZ + 0.9 || z > plan.startZ + 1.9 ||
    plan.blocks.some((b) => x > b.x0 - RADIUS && x < b.x1 + RADIUS && z > b.z0 - RADIUS && z < b.z1 + RADIUS);

  const clearLine = (a, b) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let i = 1; i <= steps; i++) if (solid(a.x + (b.x - a.x) * i / steps, a.z + (b.z - a.z) * i / steps)) return false;
    return true;
  };

  // Fly to a spot and a heading. When machines are in the way, go over the top of them.
  function go(to, heading, { duration, arc, instant } = {}) {
    glide?.resolve(false);
    velocity.set(0, 0);
    const distance = pos.distanceTo(to);
    if (instant || calm) {
      pos.copy(to);
      ({ yaw, pitch } = heading);
      glide = null;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      glide = {
        from: pos.clone(), to: to.clone(), t: 0, resolve,
        duration: duration ?? THREE.MathUtils.clamp(0.55 + distance * 0.085, 0.6, 2.3),
        lift: arc ?? (clearLine(pos, to) ? 0 : Math.max(0, 3.0 - Math.max(pos.y, to.y))),
        yaw0: yaw, yawD: angle(heading.yaw - yaw), pitch0: pitch, pitch1: heading.pitch,
      };
    });
  }

  // ---- pointer: a short press is a click, a drag turns the head
  let press = null;
  const ndc = (e) => {
    const r = dom.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  dom.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || press) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), dragged: false };
    dom.setPointerCapture(e.pointerId);
    on.touched?.(e);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!press || press.id !== e.pointerId) {
      if (e.pointerType === 'mouse') on.hover?.(ndc(e), e);
      return;
    }
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7) press.dragged = true;
    if (press.dragged && !locked && !glide) {
      const k = e.pointerType === 'mouse' ? 0.0032 : 0.0048;
      yaw += (e.clientX - press.lx) * k;
      pitch = THREE.MathUtils.clamp(pitch + (e.clientY - press.ly) * k, -0.75, 0.75);
      on.hover?.(null);
    }
    press.lx = e.clientX;
    press.ly = e.clientY;
  });
  const release = (e) => {
    if (!press || press.id !== e.pointerId) return;
    const click = !press.dragged && performance.now() - press.t < 600 && e.type === 'pointerup';
    press = null;
    if (click && !locked) on.pick?.(ndc(e));
  };
  dom.addEventListener('pointerup', release);
  dom.addEventListener('pointercancel', release);
  dom.addEventListener('pointerleave', () => on.hover?.(null));
  dom.addEventListener('wheel', (e) => {
    if (locked) return;
    e.preventDefault();
    on.moved?.();
    if (glide) return;
    const push = THREE.MathUtils.clamp(-e.deltaY * 0.012, -2.2, 2.2);
    velocity.x += -Math.sin(yaw) * push;
    velocity.y += -Math.cos(yaw) * push;
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if (locked || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, .site-topbar')) return;
    if (on.key?.(e)) return;
    if (MOVE[e.code] || e.code in TURN) {
      e.preventDefault();
      keys.add(e.code);
      on.moved?.();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // ---- gamepad: left stick walks, right stick looks, A plays, B steps back, bumpers change machine
  let held = [];
  function pad(dt) {
    const gp = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (!gp) return { x: 0, y: 0 };
    const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);
    const down = gp.buttons.map((b) => b.pressed);
    down.forEach((v, i) => { if (v && !held[i]) on.button?.(i); });
    held = down;
    if (!locked && !glide) {
      yaw -= dead(gp.axes[2] || 0) * dt * 2.4;
      pitch = THREE.MathUtils.clamp(pitch - dead(gp.axes[3] || 0) * dt * 1.7, -0.75, 0.75);
    }
    const x = dead(gp.axes[0] || 0), y = -dead(gp.axes[1] || 0);
    if (x || y) on.moved?.();
    return { x, y };
  }

  function update(dt) {
    const gp = pad(dt);
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / glide.duration);
      const k = ease(glide.t);
      pos.lerpVectors(glide.from, glide.to, k);
      pos.y += Math.sin(Math.PI * k) * glide.lift;
      yaw = glide.yaw0 + glide.yawD * k;
      pitch = glide.pitch0 + (glide.pitch1 - glide.pitch0) * k - Math.sin(Math.PI * k) * glide.lift * 0.14;
      if (glide.t === 1) {
        const { resolve } = glide;
        glide = null;
        resolve(true);
      }
    } else if (!locked) {
      let x = stick.x + gp.x, y = stick.y + gp.y, turn = 0;
      for (const code of keys) {
        if (MOVE[code]) { x += MOVE[code][0]; y += MOVE[code][1]; }
        else turn += TURN[code] || 0;
      }
      yaw += turn * dt * 2.1;
      const len = Math.max(1, Math.hypot(x, y));
      const speed = 3.4;
      const wantX = (Math.cos(yaw) * (x / len) - Math.sin(yaw) * (y / len)) * speed;
      const wantZ = (-Math.sin(yaw) * (x / len) - Math.cos(yaw) * (y / len)) * speed;
      const blend = 1 - Math.exp(-dt * 9);
      velocity.x += (wantX - velocity.x) * blend;
      velocity.y += (wantZ - velocity.y) * blend;
      const nx = pos.x + velocity.x * dt, nz = pos.z + velocity.y * dt;
      // Each axis on its own, so you slide along a row instead of sticking to it.
      if (!solid(nx, pos.z) || solid(pos.x, pos.z)) pos.x = nx; else velocity.x = 0;
      if (!solid(pos.x, nz) || solid(pos.x, pos.z)) pos.z = nz; else velocity.y = 0;
      pos.y += (EYE - pos.y) * (1 - Math.exp(-dt * 6));
    }
    const moving = !glide && !locked && !calm ? Math.min(1, velocity.length() / 3) : 0;
    stride += dt * 9 * moving;
    bob += (Math.sin(stride) * 0.022 * moving - bob) * Math.min(1, dt * 12);
    camera.position.set(pos.x, pos.y + bob, pos.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  return {
    pos, stick, update, go, solid,
    get gliding() { return !!glide; },
    get heading() { return { yaw, pitch }; },
    lock(v) { locked = v; keys.clear(); velocity.set(0, 0); press = null; },
    place(x, z, y, p = 0) { pos.set(x, EYE, z); yaw = y; pitch = p; glide = null; },
  };
}
