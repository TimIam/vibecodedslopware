// The service road on the left bank. Each stage begins and ends on the same
// line, so a cart can carry speed through the checkpoint onto the next climb.
import * as THREE from 'three';
import { toon } from './assets.js';
import { Collider } from './physics.js';

const LANE = -15.6;
const P = (x, y, offset = 0) => [x, y, LANE + offset];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0), Z = V(0, 0, 1);

function roadPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#48555c'; ctx.fillRect(0, 0, 256, 256);
  for (const y of [58, 170]) {
    ctx.fillStyle = '#424e54'; ctx.fillRect(0, y, 256, 28);
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 ? '#dbd6c320' : '#202f3920';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 2);
  }
  for (const y of [0, 238]) {
    ctx.fillStyle = '#fff0c0'; ctx.fillRect(0, y, 256, 18);
    ctx.fillStyle = '#ee6747'; ctx.fillRect(0, y, 128, 18);
  }
  ctx.beginPath(); ctx.moveTo(106, 103); ctx.lineTo(138, 128); ctx.lineTo(106, 153);
  ctx.strokeStyle = '#ffda71'; ctx.lineWidth = 9; ctx.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return toon(0xffffff, { unique: true, params: { map, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } });
}

// Forgiving first turns, then intermittent guardrails that narrow to painted
// kerbs on the upper passes. Sample the actual road spline for the collision boxes.
function rails(course, H, line, width, spans) {
  const boxes = [];
  for (const [start, end, side] of spans) {
    for (let i = 0; i < line.length - 1; i += 2) {
      const a = line[i], b = line[Math.min(i + 2, line.length - 1)];
      if (a.x < start || b.x > end) continue;
      const run = Math.hypot(b.x - a.x, b.z - a.z);
      const q = new THREE.Quaternion().setFromAxisAngle(Y, -Math.atan2(b.z - a.z, b.x - a.x))
        .multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.atan2(b.y - a.y, run)));
      for (const s of side ? [side] : [-1, 1]) {
        const pos = a.clone().lerp(b, 0.5).add(V(0, 0.36, s * (width / 2 - 0.06)).applyQuaternion(q));
        const length = a.distanceTo(b) + 0.14;
        course.world.add(new Collider('box', { pos: H.frame.w(pos.x, pos.y, pos.z), quat: H.frame.q.clone().multiply(q),
          half: V(length / 2, 0.32, 0.08), surf: 'metal', tag: 'rail', hole: H.i }));
        boxes.push(new THREE.Matrix4().compose(pos, q, V(length, 1, 1)));
      }
    }
  }
  for (const [w, h, y, color] of [[1, 0.22, 0.15, 0xffc143], [0.065, 0.56, -0.08, 0x214056]]) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, 0.15).translate(0, y, 0), toon(color), boxes.length);
    boxes.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = mesh.receiveShadow = true;
    H.group.add(mesh);
  }
}

// A readable signal on both sides of the bridge. Green means the deck is
// physically horizontal. Amber warns it will start moving within a second.
function bridgeLights(course, H, bridge, x, y, z, width) {
  const light = new THREE.MeshBasicMaterial();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.4, 8), toon(0x394b60));
    post.position.set(x - 0.25, y + 0.6, z + s * (width / 2 - 0.08)); H.group.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), light);
    lamp.position.copy(post.position); lamp.position.y += 0.7; H.group.add(lamp);
  }
  course.animators.push(t => light.color.setHex(bridge.down < 0.999 ? 0xff384a :
    bridge.until - t < 1 ? 0xffbb23 : 0x32ff92));
}

// Three large chevrons along a takeoff slope and broad brake stripes on
// the landing. Use the road samples so the paint hugs the crest.
function jumpPaint(H, line, width, landing) {
  const verts = [];
  for (let j = 1; j <= 3; j++) {
    const i = landing ? j : line.length - j - 1;
    const a = line[i], b = line[i + 1];
    for (const side of [-1, 1]) {
      const pt = (u, v) => [a.x + (b.x - a.x) * u, a.y + 0.02 + (b.y - a.y) * u,
        a.z + (b.z - a.z) * u + side * width * 0.4 * v];
      const lead = landing ? 0 : 0.6;
      const p = pt(0, 1), q = pt(0.34, 1), r = pt(lead + 0.34, 0), s = pt(lead, 0);
      verts.push(...p, ...q, ...r, ...p, ...r, ...s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  H.group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: landing ? 0x58f3ce : 0xffbd2d, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  })));
}

// Stop a cart at the tee line, leaving the entire width open to players and
// shots. The bumper hits the line, so reverse still works normally.
function cartBoundary(course, H) {
  const x = 8.65;
  course.sign(H, x, 4.55, 0, ['NO CARTS', '←  road on left'], -1.95);
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.012, 0.4), toon(0xfff2cd), 21);
  for (let i = 0; i < dashes.count; i++) dashes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.01, -8.7 + i * 0.7));
  H.group.add(dashes);
  course.world.add(new Collider('box', {
    pos: H.frame.w(x + 0.12, 0, 0), quat: H.frame.q, half: V(0.12, 6, 12.5),
    cartOnly: true, tag: 'cartstop', hole: H.i,
  }));
}

const signs = [null,
  ['WARM UP', 'follow the arrows'],
  ['TOLL BOOTH', 'honk at the arm'],
  ['DEADLINE', 'touch gold, then go'],
  ['FORK', 'left lane is safer'],
  ['FREIGHT', 'park on the lift'],
  ['BALLAST', 'push stone onto gold'],
  ['AIR MAIL', 'full gas at the lip'],
  ['TWO KEYS', 'hit both switches'],
  ['LAST CALL', 'honk, jump, dodge'],
];

export function buildAscentRoad(course) {
  course.puzzles = { gates: [], plates: [], bridges: [], bumpers: [], rocks: [], wreckers: [], lifts: [] };
  course.bays = [null]; course.cartRoute = [null];
  course._pathMat = roadPaint();
  course._pathSide = toon(0x213947, { params: { side: THREE.DoubleSide } });
  const hints = [], local = V();
  course.driveHint = p => {
    for (const H of course.H) {
      H.frame.local(p, local);
      if (local.x < -5 || local.x >= 75 || local.y < -2) continue;
      if (local.z > -9) return '<b>No carts on the fairway</b> · Reverse with S and take the road on the left';
      if (local.x > 57 && local.x < 73) return '<b>Brake before the crest</b> · Drive through the checkpoint';
      return hints[H.i](local.x) || '';
    }
    return '';
  };

  for (const H of course.H) {
    const n = H.i, route = course.cartRoute[n] = [];
    course.rec?.begin('road', H);
    cartBoundary(course, H);
    const width = [0, 3.8, 3.4, 3.1, 3, 2.8, 2.8, 2.7, 2.5, 2.45][n];
    const start = [P(1.5, 0), P(5, 0), P(6, 0)];
    const finish = [P(72, 18), P(73, 18), P(78, 18)];
    const road = (points, w = width, guards = [], alternate = false) => {
      const line = course.road(H, points, w, { step: 0.85, hang: true, lead: [false, false] });
      if (!alternate) for (const v of line) route.push(H.frame.w(v.x, v.y, v.z));
      if (guards.length) rails(course, H, line, w, guards);
      return line;
    };
    const bridge = (x, y, length, hold) => {
      const b = course.drawbridge(H, x, x + length, y, LANE, width);
      b.hold = hold;
      bridgeLights(course, H, b, x, y, LANE, width);
      return b;
    };
    const honk = '<b>Click</b> to honk within 10 m of the gate';
    // On the starting apron, face the driver coming uphill.
    course.sign(H, 2, -12.5, 0, signs[n], -1.95);
    if (n === 1) {
      road([...start, P(15, 2.8), P(24, 5, -1.2), P(33, 7.6, -4.2), P(41, 10, -4),
        P(52, 13, -0.3), P(61, 15), ...finish], width, [[5, 70]]);
      hints[n] = x => x < 58 && '<b>Follow the arrows</b> · Tap A/D to steer · Hold Space on a slope';
    }
    if (n === 2) {
      road([...start, P(23, 5.5), P(27, 5.5), P(33, 5.5), P(38, 7.2, -1),
        P(46, 10.4, -5), P(55, 13.2, -2.6), P(63, 15.1), ...finish], width,
        [[5, 33], [35, 51, -1], [54, 67, 1]]);
      course.boomGate(H, 29, LANE, 5.5, width);
      course.cone(H, 25, 5.5, LANE - 1.2);
      course.cone(H, 32, 5.5, LANE + 1.1);
      hints[n] = x => x < 30 ? honk : x < 56 && '<b>Hairpin</b> · Brake before the turn';
    }
    if (n === 3) {
      road([...start, P(21, 6), P(25, 6.5, -0.8), P(32, 6.5, -1.6), P(37, 6.5), P(40, 6.5)], width, [[8, 36]]);
      const b = bridge(40, 6.5, 7, 5);
      course.pressurePlate(H, 30, 6.5, LANE - 2, b);
      road([P(47, 6.5), P(50, 6.5), P(68, 17), ...finish], width, [[47, 57]]);
      hints[n] = x => x < 47 && (course.t >= b.until ? '<b>Drive over gold</b> on the left to lower the bridge' :
        b.down < 1 ? '<b>Wait for green</b> · Hold Space' : '<b>Cross now</b> · ' + Math.ceil(b.until - course.t) + ' s');
    }
    if (n === 4) {
      // The inner express lane saves two bends but the pendulum sweeps its full width.
      road([...start, P(15, 3), P(30, 7.5, -6), P(39, 10, -8), P(45, 12, -8),
        P(54, 14.5, -5), P(64, 16.5), ...finish], width, [[20, 60, -1]]);
      road([P(15, 3), P(31, 9), P(36, 9.5), P(42, 9.5), P(47, 10), P(64, 16.5)], 2.35, [], true);
      course.wrecker(H, 39, 9.5, LANE, 2.35);
      hints[n] = x => x < 38 && '<b>Choose a lane</b> · Left winds around the drop · Right is faster';
    }
    if (n === 5) {
      road([...start, P(22, 5), P(27, 5), P(30, 5)], width, [[20, 30]]);
      const lift = course.lift(H, 30, 34.4, LANE, 5, 10, 3.3);
      // Solid sill prevents the cart driving under the top landing.
      course.block(H, 34.4, 35.4, LANE - 1.5, LANE + 1.5, 10, 10, { thick: 5.6, noRock: true, mat: toon(0x526278), surf: 'stone' });
      road([P(35, 10), P(41, 10), P(49, 12, -3), P(54, 12.5, -3), P(63, 15), ...finish], width, [[36, 47, -1]]);
      hints[n] = x => x < 30 ? (lift.at(course.t) < 0.02 ? '<b>Board now</b> · Brake on the silver lift' :
        '<b>Stop at the edge</b> · Wait for the lift') : x < 34.5 && (lift.at(course.t) > 0.99 ?
          '<b>Go</b> · Drive off at the top' : '<b>Hold Space</b> · Ride to the top');
    }
    if (n === 6) {
      road([...start, P(15, 4.2, -1.65), P(20, 7, -1.9), P(24, 7, -1.9), P(34, 7, -1.9), P(39, 7)], width, [[9, 20]]);
      // A flat loading dock gives the driver space to line up and pass the rock.
      course.block(H, 22, 38.8, LANE - 4, LANE + 1.4, 7, 7, { thick: 0.5, noRock: true, mat: toon(0x647782) });
      const b = bridge(39, 7, 7, 9);
      const rock = course.pushRock(H, 26, 7, LANE - 1.9);
      const plate = course.pressurePlate(H, 34, 7, LANE - 1.9, b, { rock: true });
      // Gold runners on the loading dock keep the stone aligned until the socket
      // catches it. Wheels can cross either runner to back out and pass the stone.
      for (const side of [-1, 1]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.1, 0.12), toon(0xffc343));
        runner.position.set(29.55, 7.05, LANE - 1.9 + side * 0.65);
        H.group.add(runner);
      }
      const socket = plate.p.clone().addScaledVector(Y, rock.r);
      course.animators.push((t, dt) => {
        if (rock.lost > 0) return;
        const at = H.frame.local(rock.p);
        if (plate.on) {
          rock.v.set(0, 0, 0);
          rock.p.lerp(socket, 1 - Math.exp(-dt * 10));
          b.until = t + 9;
        } else if (rock.grounded && at.x >= 24 && at.x <= 35) {
          const lateral = rock.p.clone().sub(rock.home).dot(H.frame.in);
          rock.p.addScaledVector(H.frame.in, THREE.MathUtils.clamp(lateral, -0.11, 0.11) - lateral);
          rock.v.addScaledVector(H.frame.in, -rock.v.dot(H.frame.in));
        } else if (rock.grounded) {
          rock.lost = 1.5; rock.mesh.visible = false;
        }
      });
      road([P(46, 7), P(50, 7), P(66, 16), ...finish], width, [[46, 55]]);
      hints[n] = x => x < 46 && (plate.on ? '<b>Bridge unlocked</b> · Reverse, then pass on the right' :
        '<b>Push the rock</b> slowly onto gold · Use the left lane');
    }
    if (n === 7) {
      jumpPaint(H, road([...start, P(19, 3.6), P(27, 5.4), P(31, 6.7)], width, [[12, 31]]), width, false);
      jumpPaint(H, road([P(38, 6.5), P(44, 6.5), P(49, 7.2), P(57, 11.7, -3), P(64, 15.2, -1), ...finish],
        width, [[38, 48], [52, 63, -1]]), width, true);
      hints[n] = x => x < 38 ? '<b>Full throttle</b> · Straighten up to clear the gap' :
        x < 54 && '<b>Brake</b> · Left bend after landing';
    }
    if (n === 8) {
      road([...start, P(19, 6.6, -2.4), P(22, 7, -2.8), P(25, 7, -3), P(36, 7, 0.4), P(42, 7)]);
      course.block(H, 22, 41.9, LANE - 4.6, LANE + 1.9, 7, 7, { thick: 0.5, noRock: true, mat: toon(0x647782) });
      const b = bridge(42, 7, 7, 6);
      // Each plate charges one relay. Both need power together to drop the bridge.
      const a = { until: -9, hold: 7 }, z = { until: -9, hold: 7 };
      const left = course.pressurePlate(H, 26, 7, LANE - 3, a);
      const right = course.pressurePlate(H, 35, 7, LANE + 0.6, z);
      course.animators.push(t => {
        left.mesh.material.color.setHex(a.until > t ? 0x36e48d : 0xffcf33);
        right.mesh.material.color.setHex(z.until > t ? 0x36e48d : 0xffcf33);
        if (Math.min(a.until, z.until) > t) b.until = Math.max(a.until, z.until);
      });
      road([P(49, 7), P(52, 7), P(67, 16), ...finish], width, [[49, 56]]);
      hints[n] = x => x < 49 && (b.until > course.t ? (b.down < 1 ? '<b>Hold Space</b> · Wait for green' :
        '<b>Cross now</b> · ' + Math.ceil(b.until - course.t) + ' s') :
        a.until > course.t ? '<b>Now right</b> · ' + Math.ceil(a.until - course.t) + ' s to hit gold' :
        '<b>Two switches</b> · Hit left gold, then right within 7 s');
    }
    if (n === 9) {
      jumpPaint(H, road([...start, P(12, 1.7), P(19, 1.7), P(27.5, 6.55), P(31.5, 7.6)], width, [[10, 20]]), width, false);
      course.boomGate(H, 15, LANE, 1.7, width);
      jumpPaint(H, road([P(39.8, 7.4), P(48, 7.4), P(53, 7.4), P(55, 7.4), P(68, 16), ...finish],
        width, [[40, 48]]), width, true);
      course.wrecker(H, 53, 7.4, LANE, width);
      hints[n] = x => x < 16 ? honk : x < 40 ? '<b>Full gas</b> · Brake on landing' :
        x < 55 && '<b>Time the pendulum</b> · Go as it swings away';
    }
    course.parkingBay(H, n, 73, 83, -18.2, 18);
    course.rec?.end();
  }
}
