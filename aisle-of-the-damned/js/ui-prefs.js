// Aisle of the Damned: player settings and remembered UI state, kept in localStorage (one JSON blob per key).
// Nothing here touches the game rules; every reader has a default, so a blocked or full store just means defaults.
import { migrate } from './gfx.js';

const KEY = 'aotd.prefs.v1', WIN_KEY = 'aotd.windows.v1';
// shakeAmt / hitstop: strength of the camera shake and the hit pause, 0..1.5 (1 = as tuned; js/vfx.js setFeel). `shake` is
// round 2's on/off switch: it stays true so the render path is unchanged, and a saved "off" becomes shakeAmt 0 (below).
// cam*: the camera (js/camrig.js, js/cam-input.js): which of the three, mouse sensitivity, look upside down, field of view (0.74 =
// 74 degrees), always mouse look, how much the head bobs in first person, and whether it may turn by itself.
// gfx, gfxCustom, gfxAuto, fpsLimit, fpsShow: the Graphics page (js/ui-gfx.js); js/gfx.js migrate() puts an older or a
// damaged save right and leaves a saved auto / low / medium / high alone.
export const DEFAULTS = { partyNerve: 2, uiLayout: null, uiSnap: true, questArrowSmall: false, gfx: 'auto', gfxCustom: null, gfxAuto: null, fpsLimit: 0, fpsShow: false, uiScale: 1, volume: 0.8, music: 0.35, musicMute: true, sfx: 0.8, ambience: 0.7, uiVol: 0.7, camMode: 'classic', camSens: 1, camInvert: false, camFov: 0.74, camLook: false, camBob: 1, camDrift: true, shake: true, shakeAmt: 1, hitstop: 1, fade: true, plates: 'smart', tips: true, questArrow: true, partyLead: true, meter: true, meterTab: 'damage', meterOpen: true, meterOpenSmall: false };

export const ui = { scale: 1 };   // the current --ui zoom, set by ui.js applyScale
const mem = {};
function read(k) { try { return JSON.parse(globalThis.localStorage?.getItem(k) || 'null') || {}; } catch { return mem[k] || {}; } }
function write(k, v) { mem[k] = v; try { globalThis.localStorage?.setItem(k, JSON.stringify(v)); } catch { } }

let prefs = migrate({ ...DEFAULTS, ...read(KEY) });
if (prefs.shake === false) { prefs.shake = true; prefs.shakeAmt = 0; write(KEY, prefs); }   // round 2's switch -> round 3's slider
const subs = new Set();
export const get = k => (k in prefs ? prefs[k] : DEFAULTS[k]);
export const all = () => ({ ...prefs });
export function set(k, v) {
  if (prefs[k] === v) return;
  prefs[k] = v;
  write(KEY, prefs);
  for (const f of subs) { try { f(k, v); } catch (e) { console.error(e); } }
}
// several at once: readers are told when all of them are in
export function setAll(o) {
  const ks = Object.keys(o).filter(k => prefs[k] !== o[k]); if (!ks.length) return;
  Object.assign(prefs, o); write(KEY, prefs);
  for (const k of ks) for (const f of subs) { try { f(k, prefs[k]); } catch (e) { console.error(e); } }
}
// back to the defaults: everything, or only the keys given
export function reset(keys = Object.keys(DEFAULTS)) { setAll(Object.fromEntries(keys.map(k => [k, DEFAULTS[k]]))); }
export const onChange = f => { subs.add(f); return () => subs.delete(f); };

// window positions: { [panelId]: { x, y } } in UI pixels (before the --ui zoom)
let wins = read(WIN_KEY);
export const winPos = id => wins[id] || null;
export function saveWin(id, pos) { if (pos) wins[id] = pos; else delete wins[id]; write(WIN_KEY, wins); }
export function clearWins() { wins = {}; write(WIN_KEY, wins); }
