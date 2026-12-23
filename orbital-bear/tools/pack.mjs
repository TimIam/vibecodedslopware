// Builds the download: one zip for Windows and Mac. Written by hand because Windows zip tools drop the
// "may be run" flag that start.command needs on a Mac.   node orbital-bear/tools/pack.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = fileURLToPath(new URL('../app/', import.meta.url)), VERSION = /VERSION = '([\d.]+)'/.exec(readFileSync(join(APP, 'server.cjs'), 'utf8'))[1], OUT = fileURLToPath(new URL(`../OrbitalBear-${VERSION}.zip`, import.meta.url));
const walk = (d) => readdirSync(join(APP, d), { withFileTypes: true }).flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? walk(d + e.name + '/') : [d + e.name])).sort();
const parts = [], central = []; let at = 0;
for (const f of walk('')) {
  let data = readFileSync(join(APP, f)); const name = Buffer.from('OrbitalBear/' + f), run = f.endsWith('.command');
  if (run) data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n')); if (f.endsWith('.cmd') || f.endsWith('.txt')) data = Buffer.from(data.toString('utf8').replace(/\r?\n/g, '\r\n'));
  const packed = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5d95, 8); h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(packed.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
  parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, name, packed);
  const c = Buffer.alloc(46); c.write('PK\x01\x02', 0, 'latin1'); c.writeUInt16LE(0x0314, 4); h.copy(c, 6, 0, 24); c.writeUInt32LE(((0o100000 | (run ? 0o755 : 0o644)) << 16) >>> 0, 38); c.writeUInt32LE(at, 42); central.push(c, name); at += 30 + name.length + packed.length;
}
const dir = Buffer.concat(central), end = Buffer.alloc(22), n = central.length / 2; end.write('PK\x05\x06', 0, 'latin1'); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
writeFileSync(OUT, Buffer.concat([...parts, dir, end])); console.log(`${OUT.split(/[\\/]/).pop()}: ${n} files, ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
