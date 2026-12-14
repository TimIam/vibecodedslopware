// Run in the game directory with Three.js matching index.html.
// npm install --prefix . --no-save --no-package-lock three@0.160.0
// node --test tools/swing.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vector3 } from 'three';
import { lib, manifest } from '../js/assets.js';
import { Swing, Golfer, CLUBS } from '../js/golfer.js';
import { Assist } from '../js/controls.js';

// Fit the collision surfaces to the same meshes the browser displays.
for (const name of ['clubs', 'golfer']) {
  const path = ext => new URL('../assets/' + name + '.' + ext, import.meta.url);
  manifest[name] = JSON.parse(await readFile(path('json')));
  const data = await readFile(path('glb'));
  const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  for (const child of scene.children) lib.set(child.name, child);
}

function setup(club = 3, fps = 60) {
  const swing = new Swing();
  swing.calibrate();
  swing.setClub(club);
  const grip = new Assist(swing);
  const dt = 1 / fps, sub = Math.max(6, Math.ceil(dt * 360));
  let hit = null;
  function move(seconds, dx = 0, dy = 0) {
    const frames = Math.round(seconds * fps);
    for (let frame = 0; frame < frames; frame++) {
      grip.update(dt, dx / frames, dy / frames);
      for (let i = 0; i < sub; i++) {
        swing.step(dt / sub, true);
        const result = grip.strike();
        if (!result) continue;
        assert.equal(hit, null, 'one stroke per grip');
        hit = result;
      }
    }
    return hit;
  }
  grip.press();
  return { swing, grip, move };
}

function stroke({ club = 3, fps, back = 250, across = 2 * back, dy = 0, duration = 0.14 } = {}) {
  const { move } = setup(club, fps);
  move(0.25, -back);
  assert.equal(move(0.15), null);
  move(duration, across, dy);
  return move(0.35); // Keep holding through impact.
}

test('grip duration and releasing a backswing cannot play a shot', () => {
  for (const distance of [0, -35, -250, -1000]) {
    const { grip, move } = setup();
    move(0.25, distance);
    assert.equal(move(1.5), null);
    grip.release();
    assert.equal(move(0.75), null);
    assert.ok(grip.aiming);
  }
});

for (const [club, c] of CLUBS.entries()) {
  test(c.name + ' reaches its reference shot at 20, 30, 60, 120 and 144 fps', () => {
    for (const fps of [20, 30, 60, 120, 144]) {
      const hit = stroke({ club, fps });
      assert.equal(hit?.kind, club === 0 ? 'putt' : 'pure');
      assert.ok(Math.abs(hit.v.length() / (c.fullHead * c.smash) - 1) < 0.07);
      assert.ok(Math.abs(hit.launch * 180 / Math.PI - c.loft) < 1.5);
      assert.ok(Math.abs(Math.atan2(hit.v.z, hit.v.x)) < 0.035);
    }
  });
}

test('swing speed, draw length and wrist height all affect contact', () => {
  const reference = stroke();
  assert.ok(stroke({ duration: 0.4 }).v.length() < reference.v.length() * 0.65);
  assert.ok(stroke({ back: 0, across: 500 }).v.length() < 8);
  for (const dy of [-20, 20]) assert.ok(stroke({ dy }).v.length() > 27);
  const dug = stroke({ dy: 100 });
  assert.ok(dug.v.z > reference.v.z + 2 && dug.spin > reference.spin);
  assert.equal(stroke({ dy: -80 }).kind, 'topped');
  assert.equal(stroke({ dy: -200 }), null);
  const tap = stroke({ club: 0, back: 20 });
  assert.ok(tap.v.length() > 0.4 && tap.v.length() < 1 && tap.spin === 0);
});

test('single-frame reversal after a full backswing still makes swept contact', () => {
  for (const fps of [30, 60, 120]) {
    const { grip, move } = setup(3, fps);
    move(0.25, -500);
    move(0.25);
    move(1 / fps, 1200);
    grip.release();
    assert.ok(move(0.3)?.v.x > 25);
  }
});

test('release after a miss reopens aiming and permits a clean retry', () => {
  const { grip, move } = setup();
  move(0.25, -250);
  move(0.15);
  move(0.14, 500, -200);
  assert.equal(move(0.3), null);
  grip.release();
  assert.equal(move(0.5), null);
  assert.ok(grip.aiming);
  grip.press();
  move(0.25, -250);
  move(0.15);
  move(0.14, 500);
  assert.equal(move(0.3)?.kind, 'pure');
});

test('free grip retains independent turning, lift and reach controls', () => {
  const { swing, grip } = setup();
  grip.reset();
  swing.golf = false;
  swing.input(600, -170);
  assert.ok(swing.turn > 0 && swing.target.y > 0);
  swing.input(0, 150, true);
  assert.ok(swing.reach < 0.9);
  for (let i = 0; i < 150; i++) swing.step(1 / 360, true);
  assert.ok(swing.head.y > 0.35 && Number.isFinite(swing.head.length()));
});

test('the animated grip and shaft follow the simulated club through a reversal', () => {
  const { swing, move } = setup();
  const golfer = new Golfer({ skin: '#f4c09a', shirt: '#fc5147', pants: '#0a4d48', hat: '#ffc343', hatType: 'cap' });
  const V = (...args) => new Vector3(...args);
  for (const dx of [-250, 500, 0]) {
    move(0.25, dx);
    const club = swing.head.clone().sub(swing.hand).normalize();
    const pose = { G: V(), f: V(1, 0, 0), w: V(0, 0, 1), feet: [V(0.15, 0.06, 0), V(-0.15, 0.06, 0)],
      hands: [swing.hand, swing.hand.clone().addScaledVector(club, 0.075)], club, faceRef: swing.faceAt(swing.hand, V()) };
    swing.stance(pose);
    golfer.pose(pose, 1 / 60, 0);
    golfer.root.updateMatrixWorld();
    golfer.root.traverse(part => assert.ok(part.matrixWorld.elements.every(Number.isFinite)));
    const model = golfer.clubs[3];
    assert.ok(model.position.clone().addScaledVector(club, 0.03).distanceTo(swing.hand) < 1e-6);
    assert.ok(V(0, -1, 0).applyQuaternion(model.quaternion).distanceTo(club) < 1e-6);
  }
});
