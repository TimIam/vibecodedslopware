import { broken, segments } from './bones.js';
import R from '../vendor/rapier-0.19.3.mjs';
import { Vector3, Quaternion } from '../vendor/three.js';
import { STEP, RECOVERY, clamp, weapons } from './arena.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const up = v(0, 1, 0);
const zero = v();

// Each body starts in the last displayed pose. Its orientation represents a
// rotation relative to that pose, so all joint anchors share the same rest frame.
export function startFall(rig, state, terminal) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 8;
  world.createCollider(R.ColliderDesc.cuboid(18, 0.15, 18).setTranslation(0, -0.15, 0).setFriction(0.85));
  rig.root.updateWorldMatrix(true, true);
  const parts = [];
  const hit = state.reaction;
  const pushX = -Math.sin(state.face) * 1.05 + (hit ? hit.x * hit.strength * 1.45 : 0);
  const pushZ = -Math.cos(state.face) * 1.05 + (hit ? hit.z * hit.strength * 1.45 : 0);
  function segment(node, endLocal, radius, mass, parent, hinge) {
    endLocal = endLocal.clone();
    const start = node.getWorldPosition(v());
    const initial = node.getWorldQuaternion(new Quaternion());
    const delta = node.localToWorld(endLocal.clone()).sub(start);
    const index = segments.indexOf(node.name);
    const weakened = broken(state, index);
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(start.x, start.y, start.z)
        .setLinvel(state.vx * 0.36 + pushX * start.y, 0.05, state.vz * 0.36 + pushZ * start.y)
        .setAngularDamping(weakened ? 0.52 : 1.1)
        .setLinearDamping(0.28)
    );
    const center = delta.clone().multiplyScalar(0.5);
    const shape = R.ColliderDesc.capsule(Math.max(0.007, center.length() - radius), radius)
      .setTranslation(center.x, center.y, center.z)
      .setRotation(new Quaternion().setFromUnitVectors(up, delta.clone().normalize()))
      .setMass(mass)
      .setFriction(0.68);
    world.createCollider(shape, body);
    if (parent) {
      const pivot = start.clone().sub(parent.start);
      // A failed segment loses its hinge constraint. Keep the pivot
      // connected, but allow the distal body to twist under inertia.
      const joint =
        hinge && !weakened && !parent.weakened
          ? R.JointData.revolute(pivot, zero, hinge)
          : R.JointData.spherical(pivot, zero);
      const connection = world.createImpulseJoint(joint, parent.body, body, true);
      connection.setContactsEnabled(false);
      if (hinge && !weakened && !parent.weakened) connection.setLimits(-1.65, 1.65);
    }
    const part = {
      node,
      weakened,
      body,
      start,
      initial,
      endLocal,
      delta,
      mass,
      targetPos: v(),
      targetRot: new Quaternion()
    };
    parts.push(part);
    return part;
  }
  const hips = segment(rig.Hips, rig.Chest.position, 0.145, 7);
  const chest = segment(rig.Chest, rig.Head.position, 0.16, 9, hips);
  segment(rig.Head, v(0, 0.22, 0), 0.12, 3, chest);
  const lateral = v(Math.cos(state.face), 0, -Math.sin(state.face));
  for (const side of ['L', 'R']) {
    const thigh = rig['Thigh' + side],
      shin = rig['Shin' + side];
    const arm = rig['UpperArm' + side],
      forearm = rig['Forearm' + side];
    const leg = segment(thigh, shin.position, 0.085, 4, hips);
    segment(shin, v(0, -0.39, 0.025), 0.075, 2.8, leg, lateral);
    if (state['lost' + side]) continue;
    const shoulder = segment(arm, forearm.position, 0.07, 2.3, chest);
    const elbow = forearm.getWorldPosition(v());
    const elbowAxis = elbow
      .clone()
      .sub(arm.getWorldPosition(v()))
      .cross(rig['Hand' + side].getWorldPosition(v()).sub(elbow));
    segment(
      forearm,
      rig['Hand' + side].position,
      0.062,
      1.6,
      shoulder,
      elbowAxis.lengthSq() > 0.000001 ? elbowAxis.normalize() : lateral
    );
  }
  if (hit) {
    const name = ['Head', 'Chest', 'ForearmL', 'ForearmR', 'ShinL', 'ShinR'][hit.region];
    const struck = parts.find((part) => part.node === rig[name]) ?? chest;
    const impulse = hit.strength * struck.mass * 1.8;
    struck.body.applyImpulse(v(hit.x * impulse, hit.y * impulse, hit.z * impulse), true);
  }
  const gear = [];
  for (const side of ['L', 'R']) {
    const id = side === 'L' ? state.left : state.right;
    const item = rig.gearByHand[side][id];
    if (!item) continue;
    gear.push({ item, hand: rig['Hand' + side], goal: v() });
    if (terminal) segment(item, v(0, weapons[id].reach / item.scale.y, 0), 0.038, id === 2 ? 2.2 : 1.4);
  }

  // During a recoverable fall, kinematic targets pull the ends of the limbs
  // through damped springs. The first moments of the fall remain unpowered.
  let driven = false,
    carry = 0;
  function attachSprings() {
    for (const p of parts) {
      const goal = p.node.localToWorld(p.endLocal.clone());
      p.anchor = world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(goal.x, goal.y, goal.z)
      );
      world.createImpulseJoint(
        R.JointData.spring(
          0,
          p.mass * (p.weakened ? 23 : 115),
          p.mass * (p.weakened ? 5 : 14),
          p.delta,
          zero
        ),
        p.body,
        p.anchor,
        true
      );
    }
    driven = true;
  }
  return {
    terminal,
    update(dt, recovery = 0) {
      if (!terminal) {
        if (!driven && RECOVERY - recovery >= 0.34) attachSprings();
        for (const held of gear) held.hand.getWorldPosition(held.goal);
        for (const p of parts) {
          p.node.getWorldPosition(p.targetPos);
          p.node.getWorldQuaternion(p.targetRot);
          if (p.anchor) p.goal = p.node.localToWorld(p.endLocal.clone());
        }
      }
      carry += clamp(dt, 0, 0.12);
      // Feed the springs a continuous path even if one draw covers multiple
      // physics steps. Jumping straight to the final goal kicks the limbs.
      while (carry >= STEP) {
        const remaining = Math.floor(carry / STEP);
        for (const p of parts)
          if (p.anchor) {
            const last = p.anchor.translation();
            p.anchor.setNextKinematicTranslation(v(last.x, last.y, last.z).lerp(p.goal, 1 / remaining));
          }
        world.step();
        carry -= STEP;
      }
      const rise = terminal ? 0 : 1 - clamp(recovery / 0.59, 0, 1);
      const blend = rise * rise * (3 - 2 * rise);
      for (const p of parts) {
        const pos = v().copy(p.body.translation());
        const rot = new Quaternion().copy(p.body.rotation()).multiply(p.initial);
        if (blend) {
          pos.lerp(p.targetPos, blend);
          rot.slerp(p.targetRot, blend);
        }
        p.node.position.copy(p.node.parent.worldToLocal(pos));
        p.node.quaternion.copy(p.node.parent.getWorldQuaternion(new Quaternion()).invert()).multiply(rot);
        p.node.updateWorldMatrix(false, true);
      }
      if (!terminal)
        for (const held of gear) held.item.position.add(held.hand.getWorldPosition(v()).sub(held.goal));
    },
    dispose() {
      world.free();
    }
  };
}
