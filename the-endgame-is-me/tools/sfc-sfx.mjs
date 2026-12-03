// Renders the 16-bit sound effect library (js/sfc-sfx.js) to 16-bit 32 kHz WAVs in the-endgame-is-me/sfx16/,
// one file per effect plus index.json (mono unless something in it is panned), so they are on hand outside the browser. Kept out of the website by .vercelignore.
//   node the-endgame-is-me/tools/sfc-sfx.mjs            (all of them)
//   node the-endgame-is-me/tools/sfc-sfx.mjs bolt cure  (just these)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBank, renderEvents, wav, rms, SR } from '../js/sfc.js';
import { BANK } from '../js/sfc-bank.js';
import { SFX16 } from '../js/sfc-sfx.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..', 'sfx16');
fs.mkdirSync(dir, { recursive: true });
const want = process.argv.slice(2);
const bank = createBank(BANK, 1);
const index = [];
for (const [name, fx] of Object.entries(SFX16)) {
  if (want.length && !want.includes(name)) continue;
  const { L, R } = renderEvents(bank, fx.ev, { seconds: fx.secs + 0.6, echo: fx.echo, seed: 5 });
  // trim the silent end, then bring every effect to the same peak so they sit together
  let end = L.length;
  while (end > SR * 0.05 && Math.abs(L[end - 1]) < 2e-4 && Math.abs(R[end - 1]) < 2e-4) end--;
  let peak = 1e-9;
  for (let i = 0; i < end; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.8 / peak, l = L.slice(0, end).map(x => x * g), r = R.slice(0, end).map(x => x * g);
  for (let i = 0; i < Math.min(64, end); i++) { const k = i / 64; l[end - 1 - i] *= k; r[end - 1 - i] *= k; }
  const stereo = fx.ev.some(e => e.pan);
  fs.writeFileSync(path.join(dir, name + '.wav'), wav(stereo ? [l, r] : [l.map((x, i) => (x + r[i]) / 2)]));
  index.push({ name, group: fx.group, desc: fx.desc, seconds: +(end / SR).toFixed(2), stereo, file: name + '.wav' });
  console.log(name.padEnd(13), fx.group.padEnd(7), (end / SR).toFixed(2) + ' s', 'rms', rms([l, r]).toFixed(3));
}
if (!want.length) fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ rate: SR, about: 'Original 16-bit style sound effects for The Endgame is Me, rendered by tools/sfc-sfx.mjs from js/sfc-sfx.js', effects: index }, null, 1) + '\n');
console.log(`${index.length} effects in ${path.relative(process.cwd(), dir)}`);
