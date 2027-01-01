// Copies the browser game into app/game/ for the desktop build, made to work offline and without the website:
// the site's top bar and its links go, the studio splash and the Silkscreen font come from inside the app, and the
// page keeps the whole window. The game's own source is never edited here; run this before every build.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '..');
const src = path.join(repo, 'the-endgame-is-me'), out = path.join(here, 'app', 'game');
// Looks the website has and the store builds do not, yet. The Steam page sells seven Remastered looks, so Brasswick
// waits for Tim's yes. To ship it: empty this list, put 'brass' back in app/main.cjs (twice) and in the workflow's
// pack check, and send all four depots up together.
const HELD = ['brass'];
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

// Storybook and the renderer ship with Classic. Only extra art goes in the
// shared Remastered depot. A free build works with no dlc3d directory at all.
const src3 = path.join(repo, 'the-endgame-is-3d'), out3 = path.join(out, 'the-endgame-is-3d');
const dlc = path.join(here, 'dlc3d');
fs.rmSync(dlc, { recursive: true, force: true });
fs.mkdirSync(dlc, { recursive: true });
fs.cpSync(path.join(src, 'graphics'), path.join(out, 'graphics'), { recursive: true, filter: f => !HELD.includes(path.basename(f, '.webp')) });
for (const d of ['js','vendor','crest.svg','playControls.css']) fs.cpSync(path.join(src3,d), path.join(out3,d), {recursive:true});
fs.cpSync(path.join(src3, 'assets-real'), path.join(dlc, 'assets-real'), { recursive: true, filter: f => !f.endsWith('.md') });
fs.copyFileSync(path.join(src3, 'moonrise.webp'), path.join(dlc, 'moonrise.webp'));
for (const asset of fs.readdirSync(path.join(src3,'assets'), {withFileTypes:true})) {
  if (asset.name.endsWith('.md') || HELD.includes(asset.name)) continue;
  const rel = path.join('assets', asset.name);
  fs.cpSync(path.join(src3,rel), path.join(asset.isDirectory() ? dlc : out3,rel), {recursive:true,filter:f=>!f.endsWith('.md')});
}
html = fs.readFileSync(path.join(src3, 'index.html'), 'utf8');
const fontFace3 = [400, 700].map(w => `@font-face{font-family:"Silkscreen";font-style:normal;font-weight:${w};font-display:block;src:url("/fonts/silkscreen-${w}.woff2") format("woff2")}`).join('');
swap('<link rel="preconnect" href="https://fonts.googleapis.com">', '');
swap('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>', '');
swap('<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" rel="stylesheet">', `<style>${fontFace3}</style>`);
swap('<link rel="stylesheet" href="/site-nav.css">', '');
swap(/<nav class="site-topbar"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '<nav class="site-topbar"', '');
swap('<script src="/site-nav.js"></script>', '');
swap('inset:52px 0 0', 'inset:0', true);
swap('<title>The Endgame is 3D</title>', '<title>The Endgame is Me</title>');
swap('<a href="/the-endgame-is-me/">Play the 2D game</a>', '<a href="/index.html">Play the 2D game</a>');   // no WebGL: back to the base game
if (/https?:\/\/fonts|\/site-nav|buymeacoffee/.test(html)) throw new Error('stage.mjs: something from the website is still linked in the 3D page');
fs.writeFileSync(path.join(out3, 'index.html'), html);
console.log('staged', path.relative(here, out3));

// Take the held looks out of the staged Graphics chooser, and out of what a save or ?graphics= can ask for.
if (HELD.length) {
  const edit = (file, pairs) => {
    const f = path.join(out, 'js', file); let s = fs.readFileSync(f, 'utf8');
    for (const [from, to] of pairs) {
      if (s.search(from) < 0) throw new Error(`stage.mjs: js/${file} no longer has ${from}; update stage.mjs`);
      s = s.replace(from, to);
    }
    fs.writeFileSync(f, s);
  };
  const words = ['six', 'seven', 'eight', 'nine', 'ten'], word = n => words[n - 6];
  edit('graphics.js', [...HELD.map(id => [new RegExp(`^  ${id}: \\[.*\\],\\r?\\n`, 'm'), '']),
    [/All ten looks/, `All ${word(10 - HELD.length)} looks`], [/unlocks eight more looks/, `unlocks ${word(8 - HELD.length)} more looks`]]);
  edit('edition.js', [[/canPlay = id => (.*);/, `canPlay = id => !${JSON.stringify(HELD)}.includes(id) && ($1);`]]);
}
