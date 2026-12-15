// Copies the browser game into app/game/ for the desktop build, made to work offline and without the website:
// the site's top bar and its links go, the studio splash and the Silkscreen font come from inside the app, and the
// page keeps the whole window. The game's own source is never edited here; run this before every build.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '..');
const src = path.join(repo, 'the-endgame-is-me'), out = path.join(here, 'app', 'game');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(src, 'js'), path.join(out, 'js'), { recursive: true });
fs.copyFileSync(path.join(repo, 'splash.js'), path.join(out, 'splash.js'));
const fonts = path.join(here, 'node_modules', '@fontsource', 'silkscreen', 'files');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const w of [400, 700]) fs.copyFileSync(path.join(fonts, `silkscreen-latin-${w}-normal.woff2`), path.join(out, 'fonts', `silkscreen-${w}.woff2`));

let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const swap = (from, to, all = false) => {
  const n = html.split(from).length - 1;
  if (!n) throw new Error(`stage.mjs: the game page no longer has ${JSON.stringify(from.slice(0, 70))}; update stage.mjs`);
  html = all ? html.split(from).join(to) : html.replace(from, to);
};
const fontFace = [400, 700].map(w => `@font-face{font-family:"Silkscreen";font-style:normal;font-weight:${w};font-display:block;src:url("./fonts/silkscreen-${w}.woff2") format("woff2")}`).join('');
swap('<link rel="preconnect" href="https://fonts.googleapis.com">', '');
swap('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>', '');
swap('<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" rel="stylesheet">', `<style>${fontFace}</style>`);
swap('<link rel="stylesheet" href="/site-nav.css">', '');
swap('<script src="/splash.js" data-manual></script>', '<script src="./splash.js" data-manual></script>');
swap(/<nav class="site-topbar"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '<nav class="site-topbar"', '');
swap('<script src="/site-nav.js"></script>', '');
swap('inset:52px 0 0', 'inset:0', true);
if (/https?:\/\/fonts|\/site-nav|"\/splash/.test(html)) throw new Error('stage.mjs: something from the website is still linked');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('staged', path.relative(here, out));

// ------------------------------------------------------------------------------------------------ the Remastered add-on
// The 3D game (../the-endgame-is-3d/), sold on Steam as the Remastered DLC. It is staged beside the app, in dlc3d/,
// and is NOT packed into it: Steam installs that folder next to the game only for people who own the DLC, and
// app/main.cjs offers the 3D game when the folder is there. The 3D game keeps importing the rules from the 2D game by
// absolute path (/the-endgame-is-me/js/...); main.cjs serves those from app/game/, so nothing is copied twice. The
// font and the studio splash also come from the base game (/fonts/, /splash.js).
const src3 = path.join(repo, 'the-endgame-is-3d'), out3 = path.join(here, 'dlc3d');
fs.rmSync(out3, { recursive: true, force: true });
for (const d of ['js', 'vendor']) fs.cpSync(path.join(src3, d), path.join(out3, d), { recursive: true });
// Keep the picker assets with the paid content. Classic only loads them for DLC owners.
fs.cpSync(path.join(src, 'graphics'), path.join(out3, 'graphics'), { recursive: true });
for (const f of ['crest.svg', 'moonrise.webp', 'playControls.css']) fs.copyFileSync(path.join(src3, f), path.join(out3, f));
fs.cpSync(path.join(src3, 'assets'), path.join(out3, 'assets'), { recursive: true, filter: f => !f.endsWith('.md') });
// (the Realism look's own models: js/look3d.js)
fs.cpSync(path.join(src3, 'assets-real'), path.join(out3, 'assets-real'), { recursive: true, filter: f => !f.endsWith('.md') });
html = fs.readFileSync(path.join(src3, 'index.html'), 'utf8');
const fontFace3 = [400, 700].map(w => `@font-face{font-family:"Silkscreen";font-style:normal;font-weight:${w};font-display:block;src:url("/fonts/silkscreen-${w}.woff2") format("woff2")}`).join('');
swap('<link rel="preconnect" href="https://fonts.googleapis.com">', '');
swap('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>', '');
swap('<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" rel="stylesheet">', `<style>${fontFace3}</style>`);
swap('<link rel="stylesheet" href="/site-nav.css">', '');
swap(/<nav class="site-topbar"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '<nav class="site-topbar"', '');
swap('<script src="/site-nav.js"></script>', '');
swap('inset:52px 0 0', 'inset:0', true);
swap('<a href="/the-endgame-is-me/">Play the 2D game</a>', '<a href="/index.html">Play the 2D game</a>');   // no WebGL: back to the base game
if (/https?:\/\/fonts|\/site-nav|buymeacoffee/.test(html)) throw new Error('stage.mjs: something from the website is still linked in the 3D page');
fs.writeFileSync(path.join(out3, 'index.html'), html);
console.log('staged', path.relative(here, out3));

// Free Storybook data: shared renderer and common models, with no premium model directories or previews.
const base3 = path.join(here, 'app', 'storybook');
fs.rmSync(base3, { recursive: true, force: true });
fs.mkdirSync(base3, { recursive: true });
for (const f of ['js', 'vendor', 'crest.svg', 'playControls.css']) {
  fs.cpSync(path.join(out3, f), path.join(base3, f), { recursive: true });
}
fs.writeFileSync(path.join(base3, 'index.html'), html.replace('<link rel="preload" href="./moonrise.webp" as="image">', ''));
fs.mkdirSync(path.join(base3, 'assets'));
for (const e of fs.readdirSync(path.join(out3, 'assets'), { withFileTypes: true })) {
  if (e.isFile()) fs.copyFileSync(path.join(out3, 'assets', e.name), path.join(base3, 'assets', e.name));
}
fs.mkdirSync(path.join(base3, 'graphics'));
for (const f of ['chooser.css', 'pixel.webp', 'storybook.webp']) {
  fs.copyFileSync(path.join(out3, 'graphics', f), path.join(base3, 'graphics', f));
}
