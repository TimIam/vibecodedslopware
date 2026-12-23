// Water droplets: streaming off a landed fish, thrown by jumps, ticking off the line. One instanced mesh, world space.
import * as THREE from 'three';
export function createDrops(ctx, max = 260) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xeaf6fa, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.6, envMapIntensity: 1.8, specularIntensity: 1, depthWrite: false });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, max);
  mesh.frustumCulled = false; mesh.layers.set(ctx.LAYER_NOREFLECT); mesh.renderOrder = 6; mesh.count = 0; mesh.name = 'drops'; ctx.scene.add(mesh);
  const P = []; let ripT = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), s = new THREE.Vector3();
  const emit = (p, vx, vy, vz, size, life = 2.5) => { if (P.length >= max) P.shift(); P.push({ x: p.x, y: p.y, z: p.z, vx, vy, vz, size, life }); };
  return {
    emit,
    burst(p, n, power, size = 0.012, cone = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.random() * power * 0.55 * cone; emit(p, Math.cos(a) * r, power * (0.35 + Math.random() * 0.75), Math.sin(a) * r, size * (0.4 + Math.random() ** 2 * 1.4)); } },
    clear() { P.length = 0; mesh.count = 0; },
    update(dt) {
      ripT -= dt; let n = 0;
      for (let i = P.length - 1; i >= 0; i--) {
        const o = P[i]; o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.life -= dt;
        if (o.y < ctx.water.heightAt(o.x, o.z)) { if (ripT < 0 && o.size > 0.006) { ripT = 0.06; ctx.fx.ripple(d.set(o.x, 0, o.z), 0.12 + o.size * 8); } P.splice(i, 1); } else if (o.life < 0) P.splice(i, 1);
      }
      for (const o of P) {
        d.set(o.vx, o.vy, o.vz); const v = d.length(); q.setFromUnitVectors(up, v > 0.01 ? d.divideScalar(v) : up);
        const st = Math.min(2, 1 + v * 0.16); s.set(o.size / Math.sqrt(st), o.size * st, o.size / Math.sqrt(st)); d.set(o.x, o.y, o.z); m.compose(d, q, s); mesh.setMatrixAt(n++, m);
      }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
