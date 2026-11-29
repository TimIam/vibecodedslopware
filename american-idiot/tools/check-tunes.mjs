// Checks every tune: lead lines have 16 tokens a bar, grids divide 16, everything compiles.
// node american-idiot/tools/check-tunes.mjs
import { compile } from '../js/music.js';
const mods = ['shell', 'idiot', 'jos', 'city', 'heart', 'home'];
let bad = 0;
for (const m of mods) {
  const songs = (await import(`../js/tunes/${m}.js`)).default;
  for (const [id, s] of Object.entries(songs)) {
    for (const [pn, p] of Object.entries(s.parts)) {
      const bars = (p.chords || '').trim().split(/\s+/).filter(Boolean).length || p.bars || 1;
      for (const ch of ['lead', 'lead2']) if (p[ch]) {
        const n = p[ch].replace(/\|/g, ' ').trim().split(/\s+/).length;
        if (n !== bars * 16) { bad++; console.log(`${id}.${pn}.${ch}: ${n} tokens, want ${bars * 16}`); }
      }
      for (const ch of ['bass', 'arp']) if (p[ch]) { const n = p[ch].replace(/[\s|]/g, '').length; if (16 % n && n % 16) { bad++; console.log(`${id}.${pn}.${ch}: grid ${n}`); } }
      if (typeof p.pad === 'string') { const n = p.pad.replace(/[\s|]/g, '').length; if (16 % n && n % 16) { bad++; console.log(`${id}.${pn}.pad: grid ${n}`); } }
      for (const [k, gr] of Object.entries(p.drums || {})) { const n = gr.replace(/[\s|]/g, '').length; if (n !== 16) { bad++; console.log(`${id}.${pn}.drums.${k}: grid ${n}`); } }
    }
    try { const c = compile(s); console.log(`${id.padEnd(12)} ${String(s.bpm).padStart(3)} bpm  ${c.len.toFixed(1).padStart(5)} s  ${c.events.length} events`); }
    catch (e) { bad++; console.log(`${id}: ${e.message}`); }
  }
}
process.exit(bad ? 1 : 0);
