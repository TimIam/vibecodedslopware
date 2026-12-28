// Gives the reference pictures to the Unreal game: Content/Pictures/<gem or cuts>/<sign>-1|2.jpg and names.txt, which says what stone is in each.
//   node gemstone-inspection/tools/to-unreal.mjs <Unreal project>     (needs Python with Pillow, because Unreal reads no WebP)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import PICS from '../pics.js'; import { loadRules } from '../rules.js';
const from = fileURLToPath(new URL('../pics', import.meta.url)), to = path.join(process.argv[2] || '', 'Content/Pictures');
if (!process.argv[2] || !fs.existsSync(path.join(process.argv[2], 'GemstoneInspection.uproject'))) { console.log('say where the Unreal project is'); process.exit(1); }
const T = (await loadRules(fs.readFileSync(new URL('../gem.wasm', import.meta.url)))).statics(), names = [], files = [];
for (const d in PICS) { fs.mkdirSync(path.join(to, d), { recursive: true }); for (const k in PICS[d]) {
  names.push([`${d}/${k}`, ...PICS[d][k].map((c, i) => { files.push(`${d}/${k}-${i + 1}`); if (d === 'cuts') return i ? 'From the side' : 'From above'; const [cls, when] = [c].flat(); return T.classes[cls].name + (when ? ', ' + when : ''); })].join('|'));
} }
fs.writeFileSync(path.join(to, 'names.txt'), names.join('\n') + '\n');
execFileSync('python', ['-c', `import sys\nfrom PIL import Image\na,b=sys.argv[1:3]\nfor f in sys.stdin.read().split(): Image.open(f'{a}/{f}.webp').convert('RGB').save(f'{b}/{f}.jpg',quality=90)`, from, to], { input: files.join('\n'), stdio: ['pipe', 'inherit', 'inherit'] });
console.log(`${files.length} pictures in ${to}`);
