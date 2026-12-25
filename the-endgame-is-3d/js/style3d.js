// Keep visual settings independent of run saves and the desktop's Classic button.
import { realms } from './realms3d.js';
import { canPlay, storeBuild } from '/the-endgame-is-me/js/edition.js';
import { REAL } from './look3d.js';
const key = 'bosshours.style3d';
export const styles = { ashen: 'Ashen Crown', moonrise: 'Moonrise', storybook: 'Storybook', sugar: 'Sugarbell', storm: realms.storm.name, choir: realms.choir.name, dust: realms.dust.name, brass: realms.brass.name };
const names = Object.keys(styles).filter(canPlay);
// The stylized-realism look (js/look3d.js) is one more choice in the Graphics chooser, `real`. It is not a style: it
// swaps the models and the whole render chain, so it is fixed for a page load, and while it is on the style stays
// Storybook, which it is drawn on. `graphics()` is what the chooser shows as the current choice.
export const graphicsNames = { ...styles, real: 'Realism' };
export const graphics = () => REAL ? 'real' : style;
export let style = storeBuild ? 'storybook' : 'ashen';
const requested = new URLSearchParams(location.search).get('graphics');
if (REAL) style = 'storybook';
else {
  try {
    const saved = localStorage.getItem(key);
    if (names.includes(saved)) style = saved;
  } catch {}
  if (names.includes(requested)) {
    style = requested;
    try { localStorage.setItem(key, style); } catch {}
  }
}
export let moonrise = style === 'moonrise';
export let ashen = style === 'ashen';
export let sugar = style === 'sugar';
export let realm = realms[style];
export const nextStyle = () => names[(names.indexOf(style) + 1) % names.length];
const handlers = new Set();
export function onStyleChange(fn) { handlers.add(fn); }

export function setStyle(name) {
  if (!names.includes(name) || style === name) return;
  style = name;
  realm = realms[name];
  moonrise = style === 'moonrise';
  sugar = style === 'sugar';
  ashen = style === 'ashen';
  try { localStorage.setItem(key, style); } catch {}
  for (const update of handlers) update();
}
