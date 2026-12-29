// The offline copy: the whole game in one HTML file, put together in the browser from the very files the website serves, so it is never older than the page.
// A file opened from disk may not load modules or fetch anything, so the modules go into an import map as data, and the rules and pictures into window.GEM_OFFLINE.
import PICS from './pics.js';

export const OFFLINE = globalThis.GEM_OFFLINE || null, SITE = 'https://vibecodedslopware.com/gemstone-inspection/';
export const picture = path => OFFLINE?.files[path] || path;
export const offlineRules = () => OFFLINE ? Uint8Array.from(atob(OFFLINE.wasm), c => c.charCodeAt(0)) : undefined;

const MODULES = ['game', 'rules', 'eyepiece', 'optics', 'sources', 'pics', 'dials', 'printer', 'offline'];
const get = async path => { const r = await fetch(new URL(path, import.meta.url)); if (!r.ok) throw new Error(path + ' ' + r.status); return r; };
const base64 = async path => {
  const blob = await (await get(path)).blob(), f = new FileReader();
  await new Promise((done, fail) => { f.onload = done; f.onerror = () => fail(f.error); f.readAsDataURL(blob); }); return f.result.slice(f.result.indexOf(',') + 1);
};
// text inside a script element: nothing in it may end the element
const inert = value => JSON.stringify(value).replace(/</g, '\\u003c');

export async function offlinePage(saveKey) {
  const paths = Object.entries(PICS).flatMap(([gem, signs]) => Object.entries(signs).flatMap(([k, l]) => l.map((_, i) => `pics/${gem}/${k}-${i + 1}.webp`)));
  const files = {}, imports = {}, queue = [...paths];
  const [page, css, wasm] = await Promise.all([get('index.html').then(r => r.text()), get('style.css').then(r => r.text()), base64('gem.wasm'),
    ...MODULES.map(async m => { const text = (await (await get(m + '.js')).text()).replace(/(\bfrom\s*|\bimport\s*)'\.\/([\w-]+)\.js'/g, "$1'gem/$2'"); imports['gem/' + m] = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(text); }),
    ...Array.from({ length: 8 }, async () => { for (let p; (p = queue.pop());) files[p] = 'data:image/webp;base64,' + await base64(p); })]);
  const data = { wasm, files, save: JSON.parse(localStorage.getItem(saveKey) || 'null'), made: new Date().toISOString().slice(0, 10) };
  const d = new DOMParser().parseFromString(page, 'text/html');
  // what belongs to the website stays there: top bar, search tags, visit counts, web fonts
  d.querySelectorAll('script, nav.site-topbar, link:not([rel=icon]), meta[property], meta[name^="twitter"]').forEach(e => e.remove());
  d.querySelectorAll('base').forEach(e => e.remove());
  const add = (tag, text, type) => { const e = d.createElement(tag); if (type) e.type = type; e.textContent = text; (tag === 'style' || type === 'importmap' ? d.head : d.body).append(e); };
  add('style', css); add('script', inert({ imports }), 'importmap');
  add('script', `window.GEM_OFFLINE=${inert(data)};`); add('script', "import 'gem/game';", 'module');
  return '<!doctype html>\n' + d.documentElement.outerHTML;
}
export async function makeOffline(saveKey) {
  const url = URL.createObjectURL(new Blob([await offlinePage(saveKey)], { type: 'text/html' })), a = document.createElement('a');
  a.href = url; a.download = 'Gemstone Inspection Simulator.html'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
