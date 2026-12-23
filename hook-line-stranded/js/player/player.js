// First-person walker. Feet at pos; the camera sits eye height above. yaw = camera.rotation.y (0 looks -Z, PI looks +Z).
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';

export function createPlayer(ctx) {
  const pos = new THREE.Vector3(), vel = new THREE.Vector2();
  let yaw = Math.PI, pitch = -0.06, bob = 0, stepAcc = 0, eyeY = 1.7, promptText = null, groundY = 0;
  const EYE = 1.68;
  function teleport(x, z, y_ = yaw) { pos.set(x, ctx.world.walkY(x, z), z); groundY = pos.y; eyeY = pos.y + EYE; yaw = y_; vel.set(0, 0); }
  function lookUpdate() {
    const s = 0.0022 * ctx.state.data.settings.sens, l = ctx.input.look;
    yaw -= l.x * s; pitch = clamp(pitch - l.y * s, -1.35, 1.25);
  }
  function move(dt) {
    const i = ctx.input;
    let fx = 0, fz = 0;
    if (i.down('KeyW') || i.down('ArrowUp')) fz += 1;
    if (i.down('KeyS') || i.down('ArrowDown')) fz -= 1;
    if (i.down('KeyA') || i.down('ArrowLeft')) fx -= 1;
    if (i.down('KeyD') || i.down('ArrowRight')) fx += 1;
    const n = Math.hypot(fx, fz) || 1, speed = (i.down('ShiftLeft') ? 6.2 : 3.6) * (ctx.state.starving ? 0.72 : 1);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tx = (-sin * fz + cos * fx) / n * speed, tz = (-cos * fz - sin * fx) / n * speed;
    vel.x = damp(vel.x, tx, 12, dt); vel.y = damp(vel.y, tz, 12, dt);
    const tryMove = (nx, nz) => { if (ctx.world.canStand(nx, nz, pos.y)) { pos.x = nx; pos.z = nz; return true; } return false; };
    const nx = pos.x + vel.x * dt, nz = pos.z + vel.y * dt;
    if (!tryMove(nx, nz)) { if (!tryMove(nx, pos.z)) tryMove(pos.x, nz); }
    groundY = ctx.world.walkY(pos.x, pos.z);
    pos.y = damp(pos.y, groundY, 14, dt);
    const v = Math.hypot(vel.x, vel.y);
    if (v > 0.6) {
      bob += dt * v * 2.1; stepAcc += v * dt;
      if (stepAcc > 1.55) { stepAcc = 0; ctx.events.emit('sfx', { name: ctx.world.surfaceAt(pos.x, pos.z) === 'wood' ? 'step_wood' : 'step_sand', volume: 0.5 }); }
    }
  }
  function interact() {
    const list = ctx.world.current?.interactables || [];
    let best = null, bd = 1e9;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const it of list) {
      if (it.enabled && !it.enabled()) continue;
      const dx = it.pos.x - pos.x, dz = it.pos.z - pos.z, d = Math.hypot(dx, dz);
      if (d > it.radius) continue;
      if (d > 1.2 && (dx * fx + dz * fz) / d < 0.2) continue;
      if (d < bd) { bd = d; best = it; }
    }
    const text = best ? (typeof best.label === 'function' ? best.label() : best.label) : null;
    if (text !== promptText) { promptText = text; ctx.events.emit('prompt', { text }); }
    if (best && ctx.input.pressed('KeyE')) best.action();
  }
  function applyCamera() {
    const moving = Math.min(1, Math.hypot(vel.x, vel.y) / 4);
    eyeY = pos.y + EYE + Math.sin(bob * 2) * 0.028 * moving;
    ctx.camera.position.set(pos.x, eyeY, pos.z);
    ctx.camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  return {
    pos,
    get yaw() { return yaw; }, set yaw(v) { yaw = v; },
    get pitch() { return pitch; }, set pitch(v) { pitch = v; },
    get speed() { return Math.hypot(vel.x, vel.y); },
    EYE, teleport,
    // walk: full control. fish: look only (the rod is out). Other modes leave the camera to whoever owns it.
    update(dt) {
      const m = ctx.mode;
      if (m === 'walk') { lookUpdate(); move(dt); interact(); applyCamera(); }
      else if (m === 'fish') {
        lookUpdate(); vel.set(0, 0); pos.y = damp(pos.y, ctx.world.walkY(pos.x, pos.z), 14, dt); applyCamera();
        if (promptText) { promptText = null; ctx.events.emit('prompt', { text: null }); }
      } else if (m === 'menu' || m === 'catch') { pos.y = ctx.world.walkY(pos.x, pos.z); applyCamera(); }
    },
    applyCamera,
  };
}
