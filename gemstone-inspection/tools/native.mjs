// Compares gem.wasm with the same code built by g++ (test_bridge.cpp, output in out/native.txt): same stones, same facts, same cases.
import fs from 'node:fs'; import { loadRules } from '../rules.js';
const g = await loadRules(fs.readFileSync(new URL('../gem.wasm', import.meta.url))); let bad = 0, n = 0, worst = 0;
const say = (...a) => { if (bad++ < 12) console.log(...a); };
for (const line of fs.readFileSync(new URL('./out/native.txt', import.meta.url), 'utf8').trim().split('\n')) {
  n++; const [k, a, b] = line.split(' ');
  if (k === 'p') {
    g.startPractice(+a, +b); const j = line.indexOf('} '), facts = line.slice(line.indexOf('{'), j + 1); if (JSON.stringify(g.facts()) !== facts) say('facts', a, b);
    const want = new Float32Array(736 * 4); for (const t of line.slice(j + 2).split(' ')) { const [i, v] = t.split(':'); want[i] = v; }
    const have = g.scene(); for (let i = 0; i < want.length; i++) { const d = Math.abs(want[i] - have[i]) / Math.max(1, Math.abs(want[i])); if (d > worst) worst = d; if (d > 2e-3) { say('scene', a, b, 'number', i, want[i], have[i]); break; } }
  } else if (k === 'r') { g.startPractice(+a, +b); const w = JSON.parse(line.slice(line.indexOf('"'))), h = g.dial(13); if (w !== h) say('report', a, b, w.split('\n').find((l, i) => l !== h.split('\n')[i])); }
  else if (k === 'c') { g.startCaseSeed(+a, +b); const w = JSON.parse(line.slice(line.indexOf('{'))), h = g.state(); for (const f in w) if (JSON.stringify(w[f]) !== JSON.stringify(h[f])) say('case', a, b, f, JSON.stringify(w[f]), JSON.stringify(h[f])); }
  else if (k === 'm') { g.startCreate(+a, 7); g.makeCut(+a % 17, 1 + 0.05 * a); g.hold(0); g.moveHeld(0.3, 0.2, -0.1); const w = JSON.parse(line.slice(line.indexOf('{'))), h = g.making(); w.moved.forEach((t, i) => t.forEach((v, j) => { if (Math.abs(v - h.moved[i]?.[j]) > 2e-3) say('moved', a, t, h.moved[i]); })); delete w.moved; delete h.moved; if (JSON.stringify(w) !== JSON.stringify(h)) say('making', a, JSON.stringify(w), JSON.stringify(h)); }
  else { g.startLesson(+a); if (JSON.stringify(g.facts()) !== line.slice(line.indexOf('{'))) say('lesson', a); }
}
console.log(`native: ${n} stones, ${bad} differences, largest rounding ${worst.toExponential(1)}`); process.exit(bad ? 1 : 0);
