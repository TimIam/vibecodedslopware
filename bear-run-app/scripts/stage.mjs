// Copies the web game from ../bear-run into www/ for the Android app:
//  - three.js comes from node_modules instead of the CDN, so the app plays with no connection,
//  - the site's nav bar comes off and the page is told it is native (body.native: the game takes the
//    whole screen and keeps its controls clear of the camera cutout).
// Run before `npx cap sync` (npm run sync does both).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const web = path.resolve(app, '../bear-run');
const www = path.join(app, 'www');
const three = path.join(app, 'node_modules/three/build');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.min.js';

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'vendor'), { recursive: true });
fs.cpSync(path.join(web, 'assets'), path.join(www, 'assets'), { recursive: true });

// three's minified build is two files: the module and the core it imports.
for (const f of ['three.module.min.js', 'three.core.min.js']) fs.copyFileSync(path.join(three, f), path.join(www, 'vendor', f));
const ver = JSON.parse(fs.readFileSync(path.join(three, '../package.json'), 'utf8')).version;
if (!CDN.includes(`three@${ver}/`)) throw new Error(`node_modules has three ${ver}, the game asks for ${CDN}`);

// Every file that imports three from the CDN gets the local copy instead.
const local = (file, to) => {
  const code = fs.readFileSync(path.join(web, file), 'utf8');
  if (!code.includes(CDN)) throw new Error(`${file} no longer imports three from ${CDN}`);
  fs.writeFileSync(path.join(www, file), code.replaceAll(CDN, to));
};
local('game.js', './vendor/three.module.min.js');
for (const f of fs.readdirSync(path.join(web, 'vendor'))) local(path.join('vendor', f), './three.module.min.js');

let html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const before = html.length;
html = html
  .replace(/<nav class="site-topbar"[\s\S]*?<\/nav>\s*/, '')
  .replace('<script src="/site-nav.js"></script>\n', '')
  .replace('<link rel="stylesheet" href="/site-nav.css">\n', '')
  .replace('<body>', '<body class="native">');
if (/site-nav|site-topbar/.test(html) || !html.includes('<body class="native">')) throw new Error('could not take the site nav bar off index.html');
fs.writeFileSync(path.join(www, 'index.html'), html);

const left = fs.readdirSync(www, { recursive: true }).filter(f => /\.(js|html)$/.test(f)).filter(f => /https?:\/\/(?!www\.w3\.org)/.test(fs.readFileSync(path.join(www, f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')));
if (left.length) throw new Error(`these staged files still reach for the network: ${left.join(', ')}`);
const size = fs.readdirSync(www, { recursive: true }).reduce((n, f) => { const s = fs.statSync(path.join(www, f)); return n + (s.isFile() ? s.size : 0); }, 0);
console.log(`staged www/: three ${ver} vendored, nav bar removed (${before - html.length} bytes), ${(size / 1048576).toFixed(1)} MB`);
