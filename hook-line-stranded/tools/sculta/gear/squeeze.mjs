// Second packing pass over assets/gear/*.bin: vertices in the order they are used, 14-bit positions, every channel as a
// zigzag difference in its own byte plane, then gzip. About half the size. Files already squeezed are left alone.
//   node tools/sculta/gear/squeeze.mjs            (run after pack.mjs or hands.py)
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync, gunzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../assets/gear'); let total = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.bin'))) {
  const file = path.join(dir, f), b = gunzipSync(fs.readFileSync(file)), hl = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + hl));
  if (!head.enc) {
    const out = []; let off = 0;
    for (const p of head.parts) {
      const n = p.nv, wide = n > 65535, o = 4 + hl + p.off, P = i => b.readUInt16LE(o + i * 2), N = o + n * 8, C = N + n * 4, I = C + n * 4, ids = new Int32Array(n).fill(-1), order = [], idx = [];
      for (let i = 0; i < p.ni; i++) { const v = wide ? b.readUInt32LE(I + i * 4) : b.readUInt16LE(I + i * 2); if (ids[v] < 0) { ids[v] = order.length; order.push(v); } idx.push(ids[v]); }
      const m = order.length, planes = [], zz = (d, w) => { const s = w - 1; d = (d << (32 - w)) >> (32 - w); return ((d << 1) ^ (d >> s)) >>> 0 & (w === 8 ? 255 : 65535); };
      const put16 = get => { const a = Buffer.alloc(m), h = Buffer.alloc(m); let l = 0; for (let i = 0; i < m; i++) { const v = get(order[i]), z = zz(v - l, 16); l = v; a[i] = z & 255; h[i] = z >> 8; } planes.push(a, h); };
      const put8 = get => { const a = Buffer.alloc(m); let l = 0; for (let i = 0; i < m; i++) { const v = get(order[i]); a[i] = zz(v - l, 8); l = v; } planes.push(a); };
      for (let k = 0; k < 3; k++) put16(v => Math.min(16383, (P(v * 4 + k) + 2) >> 2));
      for (let k = 0; k < 3; k++) put8(v => b.readInt8(N + v * 4 + k)); for (let k = 0; k < 4; k++) put8(v => Math.min(255, (b[C + v * 4 + k] + 1) >> 1 << 1));
      // indices: distance back from the newest vertex so far
      const a = Buffer.alloc(p.ni), c = Buffer.alloc(p.ni), e = Buffer.alloc(p.ni); let top = 0; idx.forEach((v, i) => { const d = top - v; if (v === top) top++; a[i] = d & 255; c[i] = d >> 8 & 255; e[i] = d >> 16; }); planes.push(a, c, e);
      const buf = Buffer.concat(planes); Object.assign(p, { nv: m, sc: p.sc * 4, off }); off += buf.length; out.push(buf);
    }
    head.enc = 2; const j = Buffer.from(JSON.stringify(head)), h = Buffer.alloc(4); h.writeUInt32LE(j.length); fs.writeFileSync(file, gzipSync(Buffer.concat([h, j, ...out]), { level: 9 }));
  }
  const s = fs.statSync(file).size; total += s; console.log(f, Math.round(s / 1024) + ' KB');
}
console.log('total', (total / 1048576).toFixed(2), 'MB');
