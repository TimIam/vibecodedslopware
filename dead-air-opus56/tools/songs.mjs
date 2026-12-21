// Check the score: every line fills its bars, and every note parses.
// Run: node dead-air-opus56/tools/songs.mjs
import { SONGS, getSong } from '../js/songs.js';
let bad = 0; const no = s => { bad++; console.log(s); };
for (const id in SONGS) {
  for (const [pn, p] of Object.entries(SONGS[id].parts)) {
    const bars = p.chords.split(' ').length;
    for (const ch of ['lead', 'lead2']) if (p[ch]) p[ch].split('|').forEach((b, i, L) => { const n = b.trim().split(/\s+/); if (n.length !== 16) no(`${id}.${pn}.${ch} bar ${i + 1}: ${n.length} steps`); if (L.length !== bars) no(`${id}.${pn}.${ch}: ${L.length} bars, chords ${bars}`); for (const t of n) if (!/^([.-]|[b#]?[1-7][',]*!?)$/.test(t)) no(`${id}.${pn}.${ch}: token ${t}`); });
    for (const k of ['bass', 'arp', 'gtr']) if (p[k] && p[k].length !== 16) no(`${id}.${pn}.${k}: ${p[k].length}`);
    for (const k in p.drums || {}) if (p.drums[k].length !== 16) no(`${id}.${pn}.drums.${k}: ${p.drums[k].length}`);
  }
  const c = getSong(id); console.log(id.padEnd(9), c.len.toFixed(1) + 's', c.events.length + ' events');
}
console.log(bad ? bad + ' problems' : 'score ok'); process.exit(bad ? 1 : 0);
