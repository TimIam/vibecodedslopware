// Aisle of the Damned: a tiny event bus for the interface, so other systems (sound, analytics, tests) can hear
// what the UI does without reaching into it.
//
//   import * as UI from './ui.js';
//   UI.on('click', e => sfx(e.kind));        // or window.__ad.ui.on(...), or the DOM event below
//   window.addEventListener('aotd:ui', e => console.log(e.detail.type, e.detail));
//
// Events (detail fields):
//   click   { kind, el }     kind: 'button' | 'confirm' | 'close' | 'tab' | 'skill' | 'item' | 'card' | 'key'
//   hover   { kind, el }     the pointer moved onto something clickable
//   open    { id, modal? }   a window (bag, char, map ...), a modal (popup, death, confirm) or the game menu opened
//   close   { id, modal? }
//   toast   { kind }         'quest' | 'questdone' | 'ability' | 'loot' | 'craft' | 'info'
//   levelup { level }        the level-up card went up
//   tip     { id }           a tutorial tip appeared
//   screen  { id }           front-end screen changed: 'title' | 'servers' | 'chars' | 'create' | 'world'
//   error   { text }         the game refused something (a red line in the log)
//   bind    { action, key }  a key was rebound
const subs = new Map();
export function on(type, fn) {
  if (!subs.has(type)) subs.set(type, new Set());
  subs.get(type).add(fn);
  return () => off(type, fn);
}
export function off(type, fn) { subs.get(type)?.delete(fn); }
export function emit(type, detail = {}) {
  for (const key of [type, '*']) for (const fn of subs.get(key) || []) { try { fn(detail, type); } catch (e) { console.error(e); } }
  try { globalThis.dispatchEvent?.(new CustomEvent('aotd:ui', { detail: { type, ...detail } })); } catch { }
}

// everything the pointer can press
const CLICKY = 'button, .card-opt, .ruleset, :is(#skillbar, #raisebar) .slot, .islot.has, .recipe, .panel .x, #chat .tabs b, .chan, .cs .gs, #worldmap .z.go, .srv, .cslot, [role="button"], [data-kb], .cx-tabs b';
function kindOf(t) {
  if (t.matches('.x')) return 'close';
  if (t.matches('#chat .tabs b, .cx-tabs b, .seg button')) return 'tab';
  if (t.matches(':is(#skillbar, #raisebar) .slot')) return 'skill';
  if (t.matches('.islot')) return 'item';
  if (t.matches('.card-opt, .ruleset, .srv, .cslot')) return 'card';
  if (t.matches('[data-kb]')) return 'key';
  if (t.matches('#join, .primary, #confirm-yes, #popup-ok, #death-ok, #docraft')) return 'confirm';
  return 'button';
}
let wired = false;
export function initDom(doc = globalThis.document) {
  if (wired || !doc) return;
  wired = true;
  doc.addEventListener('click', ev => { const t = ev.target.closest?.(CLICKY); if (t && !t.disabled) emit('click', { kind: kindOf(t), el: t }); }, true);
  let hov = null;
  doc.addEventListener('mouseover', ev => { const t = ev.target.closest?.(CLICKY) || null; if (t === hov) return; hov = t; if (t && !t.disabled) emit('hover', { kind: kindOf(t), el: t }); }, true);
  // modals open and close by their `hidden` class (main.js); windows report through js/ui-windows.js
  const mo = new MutationObserver(list => { for (const m of list) { const was = (m.oldValue || '').split(/\s+/).includes('hidden'), now = m.target.classList.contains('hidden'); if (was !== now) emit(now ? 'close' : 'open', { id: m.target.id, modal: true }); } });
  for (const el of doc.querySelectorAll('.modal')) mo.observe(el, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
}

// Automated runs (the smoke test, the playthrough bot, the art galleries: navigator.webdriver) get the game without
// the first-hour dressing: no menu flow in front of character creation, no opening cinematic, no tutorial tips, no
// toasts or level-up card over the screenshots. ?fullflow turns all of it back on (tools/ui-r3-shots.mjs tests it);
// ?nomenu, ?nointro and ?notutorial switch single pieces off for a person.
const q = (() => { try { return new URLSearchParams(globalThis.location?.search || ''); } catch { return new URLSearchParams(''); } })();
export const automated = !!globalThis.navigator?.webdriver && !q.has('fullflow');
export const flag = name => q.has(name);
