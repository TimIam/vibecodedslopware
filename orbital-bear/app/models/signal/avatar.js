// Signal, a small robot built from plain geometry. His face is drawn onto the screen as a picture,
// so it always sits flat on the glass, whatever way he turns.
import * as THREE from 'three';
import { clamp } from '../../core/state.js';
import { studioLight } from '../../core/light.js';
import { armDriver, createHelmet } from '../../core/toy.js';
import { createGear } from '../../core/gear.js';
import { between, mixCrown, perch } from '../../core/santa.js';

export async function create(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0, 0); renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 50);
  const lights = studioLight(renderer, scene, { reach: 2 });
  const cream = new THREE.MeshStandardMaterial({color:0xe8dfc7, roughness:.7});
  const charcoal = new THREE.MeshStandardMaterial({color:0x303a3d, roughness:.65});
  const screenMat = new THREE.MeshStandardMaterial({color:0x102e30, roughness:.32, metalness:.1});
  const amber = new THREE.MeshBasicMaterial({color:0xffbd5b});
  const root = new THREE.Group(); scene.add(root);
  function box(w,h,d,r,mat,x,y,z,parent=root) {
    const shape = new THREE.Shape(); const a=-w/2,b=-h/2;
    shape.moveTo(a+r,b); shape.lineTo(a+w-r,b); shape.quadraticCurveTo(a+w,b,a+w,b+r);
    shape.lineTo(a+w,b+h-r); shape.quadraticCurveTo(a+w,b+h,a+w-r,b+h);
    shape.lineTo(a+r,b+h); shape.quadraticCurveTo(a,b+h,a,b+h-r);
    shape.lineTo(a,b+r); shape.quadraticCurveTo(a,b,a+r,b);
    const geo = new THREE.ExtrudeGeometry(shape,{depth:d-0.06, bevelEnabled:true, bevelSize:.03, bevelThickness:.03, bevelSegments:3, curveSegments:8});
    geo.translate(0,0,-(d-0.06)/2); const mesh=new THREE.Mesh(geo,mat); mesh.position.set(x,y,z); parent.add(mesh); return mesh;
  }
  function sphere(r,mat,x,y,z,parent=root) { const m=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),mat); m.position.set(x,y,z); parent.add(m); return m; }
  function rod(a,b,r,mat,parent=root) { const dir=new THREE.Vector3().subVectors(b,a); const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),12),mat); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()); parent.add(m); return m; }
  // Stout feet and a small body keep the monitor silhouette readable at overlay size.
  box(.59,.47,.34,.12,cream,0,.32,0); box(.35,.13,.05,.05,charcoal,0,.36,.2);
  sphere(.035,amber,0,.36,.236);
  box(.25,.13,.34,.06,charcoal,-.22,.065,.04); box(.25,.13,.34,.06,charcoal,.22,.065,.04);
  // arms hang from the shoulders and follow the streamer's: upper arm, then forearm and hand
  const arms = [-1, 1].map((sx) => {
    const upper = new THREE.Group(), lower = new THREE.Group(); upper.position.set(sx * .30, .45, 0); root.add(upper); lower.position.y = -.17; upper.add(lower);
    sphere(.062, charcoal, 0, 0, 0, upper); rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.17, 0), .05, charcoal, upper);
    sphere(.052, charcoal, 0, 0, 0, lower); rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.13, 0), .046, charcoal, lower); sphere(.083, cream, 0, -.17, 0, lower);
    return { upper, lower, side: sx };
  }), moveArms = armDriver(arms);
  const head = new THREE.Group(); head.position.y=1.07; root.add(head);
  box(1.32,.92,.58,.18,cream,0,0,0,head);
  box(1.18,.78,.10,.16,charcoal,0,0,.30,head);
  box(1.04,.64,.065,.13,screenMat,0,.015,.37,head);
  // the face: a picture on the glass, with a soft glow and scan lines
  const pic = new OffscreenCanvas(832, 512), g = pic.getContext('2d'), tex = new THREE.CanvasTexture(pic); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0 * 512 / 832), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glass.position.set(0, .015, .437); head.add(glass);
  let drawn = -1;
  function face(p) {
    if (p.t - drawn < 0.03 && p.t > drawn) return; drawn = p.t; // thirty a second is plenty for a little screen
    const cx = 416 + clamp(p.gazeX, -1, 1) * 26 + p.yaw * 30, cy = 200 + clamp(p.gazeY, -1, 1) * 16 + p.pitch * 26, mood = p.smile - p.frown * 1.2;
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 832, 512);
    g.shadowColor = '#3dffb4'; g.shadowBlur = 34; g.fillStyle = g.strokeStyle = p.reaction === 'angry' && p.mix > .5 ? '#ff9a7a' : '#8bffcf'; g.lineCap = g.lineJoin = 'round';
    if (p.afk > .5) { g.font = '900 210px ui-monospace, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = .75 + .25 * Math.sin(p.t * 3); g.fillText('AFK', 416, 262); g.globalAlpha = 1; }
    else {
      [[-1, p.blinkL], [1, p.blinkR]].forEach(([sx, b]) => {
        const x = cx + sx * 190, wide = 1 + .14 * Math.max(0, p.brow), hh = 100 * wide * (1 - b * .93), ww = 72 * wide;
        g.save(); g.beginPath(); if (mood > .45 && b < .6) { g.lineWidth = 34; g.arc(x, cy + 44, 66, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.restore(); return; }
        g.roundRect(x - ww, cy - hh, ww * 2, Math.max(16, hh * 2), Math.min(58, hh)); 
        if (p.brow < -.1 && b < .6) { g.clip(); g.beginPath(); const t = -p.brow * 95; g.moveTo(x - sx * 110, cy - 130 + t + 30); g.lineTo(x + sx * 110, cy - 130 + 8); g.lineTo(x + sx * 110, cy + 150); g.lineTo(x - sx * 110, cy + 150); }
        g.fill(); g.restore();
      });
      const mx = cx * .5 + 208, my = 398 + p.pitch * 14, hw = 96 * (1 + .25 * p.smile - .55 * p.pucker), o = p.mouth;
      g.beginPath();
      if (o > .06) { const d = 24 + o * 92; g.moveTo(mx - hw, my - mood * 14); g.quadraticCurveTo(mx, my + 4 - mood * 2, mx + hw, my - mood * 14); g.bezierCurveTo(mx + hw * .95, my + d, mx - hw * .95, my + d, mx - hw, my - mood * 14); g.fill(); g.lineWidth = 16; g.stroke(); }
      else { g.lineWidth = 24; g.moveTo(mx - hw, my - mood * 18); g.quadraticCurveTo(mx, my + 6 + mood * 36, mx + hw, my - mood * 18); g.stroke(); }
    }
    g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,.20)'; for (let y = (p.t * 24) % 8; y < 512; y += 8) g.fillRect(0, y, 832, 3);
    tex.needsUpdate = true;
  }
  // A spring of thin coils flexes as a unit, with its warm lamp at the end.
  const aerial = new THREE.Group(); aerial.position.set(.30,.45,0); head.add(aerial);
  const pts=[]; for(let i=0;i<=72;i++){const t=i/72; pts.push(new THREE.Vector3(Math.cos(t*Math.PI*8)*.045,t*.38,Math.sin(t*Math.PI*8)*.045));}
  aerial.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),100,.013,8,false),charcoal));
  sphere(.075,amber,0,.41,0,aerial);
  // the helmet is wide enough for the monitor; hats sit on top of it, or on him
  const HALF = [.99, .83, .74], helmet = createHelmet(head, { half: HALF, at: [0, .02, 0], cut: -.72, metal: new THREE.MeshStandardMaterial({ color: 0xc3ccd2, roughness: .3, metalness: 1 }) });
  const gear = createGear({ head, body: root, fit: {
    hat: { at: [0, .505, .02], s: [.86, .84, .66], lift: .305, lean: .02, up: { outlaw: .02, propeller: .065 } },
    eye: [-.228, .082, .445], eyeR: .12, eyeBulge: .22, eyeFront: .02, mouth: [0, -.17, .46], lip: [0, -.095, .465], faceS: .92, edge: [.60, -.30, .37],
    strap: [[-.70, .03, .1], [-.68, .04, .30], [-.60, .045, .415], [-.36, .07, .45], [-.1, .15, .445], [.3, .29, .435], [.52, .36, .40], [.62, .42, .30], [.60, .47, .1]],
    neck: [0, .545, .0], neckS: .86, neckHalf: [.36, .285], badge: [-.19, .475, .215], bodyS: .72, back: [0, .40, -.17], packX: .43,
    harness: [[.24, .60, -.12], [.23, .60, .12], [.21, .54, .205], [.21, .30, .21], [.27, .14, .17]], poncho: { w: .47, d: .34, drop: .36 } } });
  const v = new THREE.Vector3();
  let height = 0, seen = 1, last = 0, hatted = 0, low = 0;
  function render(p, w, h) {
    face(p); const f = p.frame;
    head.rotation.set(p.pitch * .8, p.yaw, -p.roll); head.position.y = 1.07 + p.squash * 1.2; head.scale.setScalar(1 + p.pop);
    root.position.set((p.body.x + p.shake) * 1.6, p.breath * .008 + p.body.bob * .8, 0); root.rotation.z = -p.body.roll;
    aerial.rotation.set(-p.pitch * .2 + p.ears[0].y * 6, 0, p.roll * .25 + p.ears[0].x * 8); root.scale.setScalar(p.body.zoom);
    moveArms(p); helmet(p.helmet); gear.update(p, p.helmet);
    hatted += ((p.hat || p.santa ? 1 : 0) - hatted) * (1 - Math.exp(-p.dt * 14)); aerial.visible = hatted < .97; aerial.scale.set(1, 1 - .45 * p.helmet - (1 - .45 * p.helmet) * hatted + .001, 1); // the spring folds away under a hat
    if (last !== w + 'x' + h) { renderer.setSize(w, h, false); last = w + 'x' + h; }
    // whatever he has on his head has to stay in the picture
    const top = 1.55 + .335 * p.helmet + (gear.tall ? gear.tall + .07 : 0), base = f === 2 ? .36 : -.06, wide = p.helmet > .5 ? 2.2 : 1.95;
    camera.aspect = w / h; const need = Math.max(f === 2 ? 1.86 : f === 0 ? 2.5 : 2.25, (gear.tall || p.helmet > .5 ? top + .1 - base : 0) * (f === 0 ? 1.12 : 1), (f === 2 ? (p.helmet > .5 ? 2.1 : gear.tall ? 1.7 : 1.5) : wide) / camera.aspect), k = height ? 1 - Math.exp(-p.dt * 6) : 1;
    height += (need - height) * k; low += (base - low) * k; seen = height * p.room; const cy = low + seen / 2;
    camera.position.set(0, cy, seen / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + .3); camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return { parts: { head, hat: gear.hat }, render, anchor(p, w, h) { v.set(0, 0, 0); head.getWorldPosition(v); const y = v.y; v.project(camera); return { x: v.x / 2 + .5, y: .5 - v.y / 2, r: .62 / seen }; },
    crown(p, w, h) { // on his head, on the glass, or on whatever hat he already has
      const g = gear.crown, on = p.helmet, px = (c) => (x) => { v.set(c.x + x, c.y, 0).applyMatrix4(head.matrixWorld).project(camera); return [(v.x / 2 + .5) * w, (.5 - v.y / 2) * h]; }, spot = (c) => { const f = px(c); return between(f(-c.half), f(c.half), { yaw: p.yaw + (c.turn || 0), pitch: p.pitch * .8 }); };
      const b = g && gear.block, bare = { x: 0, y: .50, half: .35 }; return { skull: g ? b && perch(g, b.at, b.size) : on < .5 ? perch(bare, [0, 0, 0], [.64, .45, .30], true) : null, ...(g ? spot(g) : mixCrown(spot({ x: 0, y: .50, half: .35 }), spot({ x: 0, y: .78, half: .40 }), on)), rise: .68 - .4 * on };
    },
    dispose() { lights.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); } };
}
