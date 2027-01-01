// Start-up, the title screen, saving, and the clock that drives whichever of the two games (map or battle) is on screen.
import * as THREE from 'three';
import { loadPacks } from './gfx/pack.js';
import { buildWorld, PLACES } from './world.js';
import { MapView } from './gfx/mapview.js';
import * as C from './campaign.js';
import { FACTIONS, LEVELS, TECHS, UNITS } from './data.js';
import { MapUI } from './mapui.js';
import { BattleScreen } from './battleui.js';
import { portrait } from './portrait.js';
import { audio } from './audio.js';
const $ = s => document.querySelector(s), LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), KEY = 'endgame-war-save', SET = 'endgame-war-settings';
export const set = { gfx: 2, size: 1, vol: 0.7, music: 0.6, edge: true, speed: 1 }; try { Object.assign(set, JSON.parse(localStorage.getItem(SET) || '{}')); } catch {}
export const keepSet = () => { try { localStorage.setItem(SET, JSON.stringify(set)); } catch {} };
export const G = { set, keepSet, S: null, mode: 'load', speed: 1, save() { if (!G.S || G.S.over || G.mode === 'title') return; try { localStorage.setItem(KEY, JSON.stringify(G.S)); } catch {} }, saved() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, clear() { try { localStorage.removeItem(KEY); } catch {} } };
const wait = ms => new Promise(r => setTimeout(r, ms)), step = async (t, k) => { $('#loadt').textContent = t; $('#loadb').style.width = k * 100 + '%'; await wait(20); };
function size() { const s = $('#stage').getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, [1, 1.25, 1.75][set.gfx]); G.r.setPixelRatio(k); G.r.setSize(s.width, s.height, false); G.view?.resize(s.width, s.height); G.battle?.resize(s.width, s.height); G.w = s.width; G.h = s.height; }
async function boot() {
  try {
    await step('Surveying the kingdom', 0.06); buildWorld(); await step('Mustering the models', 0.14); await loadPacks(k => { $('#loadb').style.width = (14 + k * 46) + '%'; }); await step('Planting the woods', 0.64);
    const r = G.r = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; G.view = new MapView(r, { quality: set.gfx }); await step('Sewing the banners', 0.86); size(); addEventListener('resize', size); new ResizeObserver(size).observe($('#stage'));
    G.ui = new MapUI(G); G.face = (f, t) => portrait(r, f, t); title(); await step('Ready', 1); G.view.update(0.01); G.view.render(); $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 650); G.ready = true; window.READY = true;
  } catch (e) { window.READY = true; console.error(e); $('#loadt').textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2, and this browser would not start it.' : 'Something broke while loading: ' + e.message; }
}
// ------------------------------------------------------------------ the title
let pick = 'crown', lvl = 1;
export function title() {
  G.mode = 'title'; G.S = C.newGame({ player: 'crown', seed: 3 }); G.ui.hide(); G.view.setSeason(1); G.ui.paint(); Object.assign(G.view.at, { x: 1230, z: 720, d: 210, yaw: 0.3, x1: 1230, z1: 720, d1: 210, yaw1: 0.3 }); const old = G.saved(), el = document.createElement('section'); el.id = 'title'; $('#title')?.remove(); $('#stage').append(el);
  el.innerHTML = `<h1>The Endgame<br>is War</h1><p class="lead">A cow the size of a barn knocked down the King’s castle on a Tuesday. By Wednesday nobody was in charge. Six peoples would like to be.</p><div id="facs">${Object.values(FACTIONS).map(f => `<button data-f="${f.id}" style="--c:${f.c1}"><img alt="" src="${G.face(f.id, 'general')}"><b>${f.name}</b></button>`).join('')}</div><div id="fdesc"></div><div class="opts"><button class="btn go" id="new" style="font:400 24px var(--h);padding:8px 30px">Begin</button>${old && !old.over ? `<button class="btn" id="cont" style="font:400 20px var(--h)">Continue: ${FACTIONS[old.player].short}, ${C.date(old)}</button>` : ''}<span>${LEVELS.map((l, i) => `<button class="btn s" data-l="${i}">${l[0]}</button>`).join('')}</span><button class="btn s" id="opt">Settings</button></div>`;
  const show = () => { const f = FACTIONS[pick], own = Object.values(TECHS).filter(t => t.only === pick).map(t => t.name).join(', '), us = Object.values(UNITS).filter(u => u.only === pick).map(u => u.name).join(', '); el.querySelector('#fdesc').innerHTML = `<p>${f.txt}</p><p><b class="brass">${f.trait}.</b> ${f.traitTxt}</p><p class="dim">Plays: ${f.hard.toLowerCase()}. Only theirs: ${us}. Learning: ${own}.</p>`; el.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === pick)); el.querySelectorAll('[data-l]').forEach(b => b.classList.toggle('on', +b.dataset.l === lvl)); const c = C.PL[f.cap]; G.view.look(c.x + 9, c.y + 3, 230); };
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; audio.start(); audio.ui(); if (b.dataset.f) { pick = b.dataset.f; show(); } else if (b.dataset.l) { lvl = +b.dataset.l; show(); } else if (b.id === 'opt') G.ui.settings(); else if (b.id === 'cont') { G.S = old; play(false); } else if (b.id === 'new') { const go = () => { G.S = C.newGame({ player: pick, level: lvl, seed: 1 + Math.floor(Math.random() * 1e6) }); play(true); }; if (old && !old.over) G.ui.ask('Start again?', 'This replaces your saved campaign.', [['Start a new campaign', go, 'go'], ['Keep the old one']]); else go(); } }; show();
}
function play(fresh) { $('#title')?.remove(); G.mode = 'map'; G.ui.begin(fresh); G.save(); audio.mood('map'); }
// ------------------------------------------------------------------ battles. spec as in battle.js; resolves with { win, n }
G.fight = (spec, info) => new Promise(res => { G.ui.hide(true); G.mode = 'battle'; const scr = new BattleScreen(G, spec, info, out => { G.battle = null; scr.dispose(); G.mode = 'map'; G.ui.show(); audio.mood('map'); res(out); }); G.battle = scr; scr.resize(G.w, G.h); audio.mood('battle'); });
let last = 0, err = 0; function tick(t) { requestAnimationFrame(tick); const dt = Math.min(0.1, (t - last) / 1000 || 0.016); last = t; if (!G.ready || G.hold) return; frame(dt); }
export function frame(dt) { try { G.r.info.reset(); if (G.mode === 'battle') G.battle.frame(dt); else { if (G.mode === 'title') G.view.at.yaw1 += dt * 0.012; else G.ui.frame(dt); G.view.update(dt); G.view.render(); G.ui.labels(); } audio.frame(dt); } catch (e) { if (err++ < 5) console.error(e); } }
if (LOCAL) window.__war = { G, C, frame, title, play, audio, start(o) { G.S = C.newGame(o); play(true); } };
requestAnimationFrame(tick); boot();
// a battle on its own, for checking: __war.fight({ x, y, place, walls, att: ['general', 'sword'], def: [...], af, df, player, season })
if (LOCAL) window.__war.fight = o => { const L = (a, f) => a.map((t, i) => ({ t, n: 1, xp: 0, fx: FACTIONS[f]?.fx || {}, id: f + i + t, f, lvl: 1 })), A = o.af || 'crown', D = o.df === undefined ? 'barrow' : o.df; $('#title')?.remove(); if (!G.S || G.mode === 'title') { G.S = C.newGame({ player: A, seed: 5 }); G.mode = 'map'; G.ui.begin(false); } window.__last = null; G.fight({ from: 0.6, size: set.size, player: 0, aiFight: 1, seed: 4, season: 1, ...o, att: L(o.att, A), def: L(o.def, D) }, { name: 'The battle of ' + (o.place ? C.PL[o.place].name : 'nowhere'), attF: A, defF: D }).then(r => window.__last = r); return G.battle.b.units.length; };
