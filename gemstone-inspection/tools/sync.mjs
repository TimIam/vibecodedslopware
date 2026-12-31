// Copies the engine-independent half of the Unreal game into tools/, and writes optics.js (the shader as WebGL text).
//   node gemstone-inspection/tools/sync.mjs [path of the Unreal project]     without a path: only rewrites optics.js
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(path.dirname(fileURLToPath(import.meta.url))), from = process.argv[2];
if (from) {
  const core = path.join(from, 'Source/GemCore/Public');
  for (const f of fs.readdirSync(core).filter(f => f.endsWith('.h'))) {
    let t = fs.readFileSync(path.join(core, f), 'utf8');
    if (f === 'GemShaderShim.h') t = t.replace('"../../../Shaders/GemOptics.ush"', '"../GemOptics.ush"');
    fs.writeFileSync(path.join(here, 'tools/core', f), t);
  }
  fs.mkdirSync(path.join(here, 'tools/tests'), { recursive: true });
  for (const f of ['stones.cpp', 'cuts.cpp', 'test_core.cpp', 'test_play.cpp', 'test_instruments.cpp', 'visibility.cpp', 'test_make.cpp', 'render.h'])
    fs.writeFileSync(path.join(here, 'tools/tests', f), fs.readFileSync(path.join(from, 'Tests', f), 'utf8').replaceAll('../Source/GemCore/Public/', '../core/'));
  // the numbered source lists behind the handbook: code -> [text, link]
  const all = {};
  for (const [f, own, row] of [['diamonds', 'S', /^\| (S\d+b?) \| [^|]*\| (.*?) \|?\s*$/], ['rubies', 'R', /^- \*\*(S\d+)\*\* (.*)$/], ['emeralds', 'E', /^- \*\*(E\d+)\*\* (.*)$/], ['sapphires', 'B', /^- \*\*(B\d+)\*\* (.*)$/], ['cuts', 'C', /^- \*\*(C\d+)\*\* (.*)$/]])
    for (const l of fs.readFileSync(path.join(from, 'Docs/research', f + '.md'), 'utf8').split(/\r?\n/)) {
      const m = row.exec(l); if (!m) continue;
      const link = (/https?:\/\/[^\s;,)\]]+/.exec(m[2]) || [''])[0], text = m[2].replace(/https?:\/\/\S+/g, '').replace(/\*/g, '').replace(/\[[^\]]*\]/g, '').replace(/[\s;,.]+$/, '').replace(/\s+/g, ' ');
      all[own + m[1].slice(1)] = [text, link];
    }
  fs.writeFileSync(path.join(here, 'sources.js'), '// Written by tools/sync.mjs from the research notes of the Unreal project.\nexport default ' + JSON.stringify(all, null, 1) + ';\n');
  fs.copyFileSync(path.join(from, 'Shaders/GemOptics.ush'), path.join(here, 'tools/GemOptics.ush'));
}
const clean = f => fs.readFileSync(path.join(here, f), 'utf8').replace(/\r/g, '').split('\n').map(l => l.replace(/\/\/.*$/, '').replace(/^\t+/, '').trimEnd()).filter(Boolean).join('\n') + '\n';
const whole = clean('tools/GemOptics.ush'), web = clean('tools/web-optics.glsl');
let body = whole;
const swap = (was, now, times = 1) => { if (body.split(was).length !== times + 1) throw new Error('the shader has changed; look again at: ' + was); body = body.split(was).join(now); };
const find = (text, name) => {
  const m = new RegExp('^\\w+ ' + name + '\\(', 'm').exec(text); if (!m) throw new Error('no ' + name);
  let i = text.indexOf('{', m.index), deep = 0; do { if (text[i] === '{') deep++; else if (text[i] === '}') deep--; i++; } while (deep);
  return text.slice(m.index, i) + '\n';
};
// functions with web versions of their own
swap(find(body, 'GemNoise'), find(web, 'GemNoise') + web.split('\n').find(l => l.includes(' GemOctave(')) + '\n');
for (const f of ['GemFbm', 'GemPattern', 'GemPlateCover', 'GemStrain']) swap(find(body, f), find(web, f));
// loops of a fixed length get it from a uniform, or the compiler writes every round out
body = body.replace(/(for \(int (\w) = 0; \2 < )([346])(;)/g, '$1N$3$4');
// one colour a pass, so one copy of the path tracer and one loop less round it
swap(`uint s0 = rng; uint s1 = rng; uint s2 = rng;
float cr = GemPath(o, d, 0, dl, s0, h);
float cg = GemPath(o, d, 1, dl, s1, h);
float cb = GemPath(o, d, 2, dl, s2, h);
return float4(cr, cg, cb, h);`, `return float4(float3(GemPath(o, d, Channel, dl, rng, h)), h);`);
swap('float GemPath(', find(web, 'GemFilm') + 'float GemPath(');
swap('float glow = GemLoad(H_PATROT).y;\n', 'float glow = GemLoad(H_PATROT).y; float3 fr; float fh; float fg; float fv; GemFilm(q, ia.w, fp == P_FILLED ? 10 : (fp == P_SILK ? 0 : 3), fr, fh, fg, fv);\n');
swap('GemFbm(q * 2.4f, ia.w)', 'fg');
swap('float3(GemNoise(q * 7.0f, ia.w), GemNoise(q * 7.0f, ia.w + 3.0f), GemNoise(q * 7.0f, ia.w + 6.0f))', 'fr');
swap('GemNoise(q * 2.2f, ia.w + 11.0f)', 'fh');
swap('GemFbm(q * 1.5f, ia.w + 20.0f)', 'fv');
// the growth pattern is asked for in three places; one loop answers all of them
swap(`float m = GemPattern(p, int(fl2.w + 0.5f));
return rad + lerp(GemChan(GemXYZ(fl), ch), GemChan(GemXYZ(fl2), ch), m) * (0.55f + 0.45f * abs(dot(n, d)));`, 'deep = true;');
swap('float3 p = o + d * tIn;\n', 'float3 p = o + d * tIn; float3 surface = p; bool deep = false;\n');
swap(`float3 m = p + s * (th * along);
float pv = patType > 0 ? GemPattern(m, patType) : 0.0f;`, `float3 m = deep ? surface : p + s * (th * along); int ft = int(fl2.w + 0.5f); float pv = 0.0f; float fm = 0.0f;
for (int k2 = 0; k2 < N2; k2++) { int ty = k2 == 0 ? (deep ? 0 : patType) : ft; if (ty > 0) { float g = GemPattern(m, ty); if (k2 == 0) pv = g; else fm = g; } }
if (deep) { return rad + lerp(GemChan(GemXYZ(fl), ch), GemChan(GemXYZ(fl2), ch), fm) * (0.55f + 0.45f * abs(dot(n, d))); }`);
swap('int ft = int(fl2.w + 0.5f);\nfloat fm = ft > 0 ? GemPattern(m, ft) : 0.0f;\n', '');
// where the light enters the lens, its colour within the band and its polarisation: spread evenly by eyepiece.js instead of at random
swap('float a = GemRand(rng) * 2.0f * GEM_PI;\nfloat r = sqrt(GemRand(rng)) * cam.y;', 'float a = GemRand(rng); float r = GemRand(rng); if (Even) { a = Lens.x; r = Lens.y; } a *= 2.0f * GEM_PI; r = sqrt(r) * cam.y;');
swap('float dl = GemRand(rng) * 2.0f - 1.0f;', 'float dl = GemRand(rng); if (Even) { dl = Spare.x; } dl = dl * 2.0f - 1.0f;');
swap('bool eray = GemRand(rng) < 0.5f;', 'float side = GemRand(rng); if (Even) { side = Spare.y; } bool eray = side < 0.5f;');
if (/[`\\]|\$\{/.test(body)) throw new Error('the shader has a character that needs escaping');
fs.writeFileSync(path.join(here, 'optics.js'), '// Written by tools/sync.mjs from tools/GemOptics.ush and tools/web-optics.glsl. Do not edit.\nexport default `' + body + '`;\n');
console.log('optics.js', body.length, 'characters');
