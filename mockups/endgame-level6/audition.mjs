// Rates each Level 6 candidate in candidates.mjs the way it would be rated in the game: with it in renewal's
// place in the score and pinned to level 6, so every score and every slot is what the game would get if it won.
//   node mockups/endgame-level6/audition.mjs                 (ratings and slots, checked against the targets)
//   node mockups/endgame-level6/audition.mjs --render DIR    (also writes DIR/<id>-explore.wav and -fight.wav,
//                                                                 two loops each, current renewal included)
import fs from 'node:fs';
import path from 'node:path';
import { createBank, SR } from '../../the-endgame-is-me/js/sfc.js';
import { BANK } from '../../the-endgame-is-me/js/sfc-bank.js';
import { SFC_TRACKS, renderStem } from '../../the-endgame-is-me/js/sfc-score.js';
import { rate } from '../../the-endgame-is-me/tools/sfc-rate.mjs';
import { CANDIDATES } from './candidates.mjs';

const TARGET = { intensity: [8, 9], epicness: [5, 8], creepiness: [2, 5], calmness: [0.6, 3] };
const out = [], ORIG = [...SFC_TRACKS];
for (const c of CANDIDATES) {
  const tracks = SFC_TRACKS.map(t => t.id === 'renewal' ? { ...c, id: 'renewal' } : t);
  let res, err = null;
  SFC_TRACKS.splice(0, SFC_TRACKS.length, ...tracks);
  try { res = rate(); } catch (e) { err = e.message; res = { rows: e.cause, slots: null }; }
  SFC_TRACKS.splice(0, SFC_TRACKS.length, ...ORIG);
  const r = res.rows.find(x => x.id === 'renewal');
  const miss = Object.entries(TARGET).filter(([q, [lo, hi]]) => r[q] < lo || r[q] > hi).map(([q]) => q);
  console.log(c.name.padEnd(22), ...Object.keys(TARGET).map(q => (q.slice(0, 5) + ' ' + r[q].toFixed(1)).padEnd(11)), miss.length ? 'MISS ' + miss.join(',') : 'ok', err ? '\n   slots: ' + err : '');
  if (process.argv.includes('-v') && res.slots) console.log('   ', JSON.stringify(res.slots), res.rows.map(x => x.id + ' ' + x.calmness).join(', '));
  out.push({ id: c.id, name: c.name, key: c.key, bpm: c.bpm, desc: c.desc, seconds: +c.seconds.toFixed(2), ...Object.fromEntries(Object.keys(TARGET).map(q => [q, r[q]])), slots: res.slots, slotError: err });
}
const cur = rate().rows.find(x => x.id === 'renewal');

const di = process.argv.indexOf('--render');
if (di > 0) {
  const dir = process.argv[di + 1];
  fs.mkdirSync(dir, { recursive: true });
  const bank = createBank(BANK, 1);
  const rms = chs => Math.sqrt(chs.reduce((s, c) => s + c.reduce((a, x) => a + x * x, 0), 0) / (chs.length * chs[0].length));
  const wav = (file, L, R) => {
    const n = L.length, buf = Buffer.alloc(44 + n * 4);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
    buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.tanh(L[i]) * 32000), 44 + i * 4); buf.writeInt16LE(Math.round(Math.tanh(R[i]) * 32000), 46 + i * 4); }
    fs.writeFileSync(path.join(dir, file), buf);
  };
  // the game's mix (music.js renderSfc): base to RMS 0.12 x level, the fight layer to 0.12 x 0.5, then two loops
  for (const t of [...CANDIDATES, SFC_TRACKS.find(t => t.id === 'renewal')]) {
    const base = renderStem(t, 'base', bank), fight = renderStem(t, 'fight', bank);
    const gb = 0.12 * (t.level ?? 1) / rms([base.L, base.R]), gf = 0.12 * 0.5 / rms([fight.L, fight.R]);
    const n = base.L.length, L = new Float32Array(n * 2), R = new Float32Array(n * 2), FL = new Float32Array(n * 2), FR = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) {
      const j = i % n;
      L[i] = base.L[j] * gb * 2.2; R[i] = base.R[j] * gb * 2.2;
      FL[i] = L[i] + fight.L[j] * gf * 2.2; FR[i] = R[i] + fight.R[j] * gf * 2.2;
    }
    wav(t.id + '-explore.wav', L, R); wav(t.id + '-fight.wav', FL, FR);
    console.log('rendered', t.id);
  }
  fs.writeFileSync(path.join(dir, 'ratings.json'), JSON.stringify({ candidates: out, current: { id: 'renewal', intensity: cur.intensity, epicness: cur.epicness, creepiness: cur.creepiness, calmness: cur.calmness } }, null, 2));
}
