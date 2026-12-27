// Runs in the page. Which parts of a head stick up through the hat it wears? A point pokes through when the hat has
// cloth under it and none over it. Returns [how far, how many points, colour of the part] for each guilty mesh, worst first.
export function poke({ head, hat }, slack = 0.012) {
  head.updateWorldMatrix(true, true); const into = hat.matrixWorld.clone().invert(), shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, under = (o, g) => { for (; o; o = o.parent) if (o === g) return true; return false; };
  const N = 48, R = 1.4, cells = Array.from({ length: N * N }, () => []), at = (x) => Math.max(0, Math.min(N - 1, Math.floor((x + R) / (2 * R) * N)));
  const points = (o) => { const p = o.geometry.attributes.position, m = into.clone().multiply(o.matrixWorld).elements, out = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); for (let k = 0; k < 3; k++) out[i * 3 + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]; } return out; };
  hat.traverse((o) => { if (!o.isMesh || !shown(o)) return; const p = points(o), ix = o.geometry.index?.array, n = ix ? ix.length : p.length / 3;
    for (let i = 0; i < n; i += 3) { const t = []; for (let k = 0; k < 3; k++) { const j = (ix ? ix[i + k] : i + k) * 3; t.push(p[j], p[j + 1], p[j + 2]); }
      const x0 = at(Math.min(t[0], t[3], t[6])), x1 = at(Math.max(t[0], t[3], t[6])), z0 = at(Math.min(t[2], t[5], t[8])), z1 = at(Math.max(t[2], t[5], t[8])); for (let a = z0; a <= z1; a++) for (let b = x0; b <= x1; b++) cells[a * N + b].push(t); } });
  const bad = [];
  head.traverse((o) => { if (!o.isMesh || !shown(o) || under(o, hat) || o.material.isShaderMaterial || o.material.transparent) return; const p = points(o); let most = 0, count = 0;
    for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (y < -0.25 || Math.abs(x) > R || Math.abs(z) > R) continue; let below = -9, over = false;
      for (const t of cells[at(z) * N + at(x)]) { const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (Math.abs(d) < 1e-9) continue; const a = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, b = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, c = 1 - a - b; if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue; const h = a * t[1] + b * t[4] + c * t[7]; if (h > y) over = true; else if (h > below) below = h; }
      if (!over && below > -9 && y - below > slack) { count++; most = Math.max(most, y - below); } }
    if (count) bad.push([+most.toFixed(3), count, o.material.color?.getHexString() ?? '?']); });
  return bad.sort((a, b) => b[0] - a[0]);
}
