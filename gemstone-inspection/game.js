// Screens and controls. The rules (stones, instruments, marking) are gem.wasm; the picture is eyepiece.js.
import { loadRules } from './rules.js';
import { Eyepiece } from './eyepiece.js';
import SOURCES from './sources.js';
import PICS from './pics.js';
import { refractometer, dichroscope, spectrum, within, LOW, HIGH, SPAN } from './dials.js';
import { print, paper, PER_PAGE } from './printer.js';
import { OFFLINE, SITE, picture, offlineRules, makeOffline } from './offline.js';

const $ = id => document.getElementById(id), body = document.body, SAVE = 'gemstone-inspection';
const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
// k names a control, so the keyboard keeps its place when a panel is drawn again
const button = (text, go, { on, off, tip, cls = '', small, k } = {}) => h('button', { type: 'button', className: cls, disabled: !!off, title: tip || '', 'data-k': k || text, ...(on === undefined ? {} : { 'aria-pressed': String(!!on) }), onclick: () => { go(); draw(); } }, text, small && h('small', {}, small));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LIGHTS = ['Darkfield', 'Brightfield', 'Fibre light', 'Diffused', 'Overhead'], PICTURED = [0, 1, 2, 3, 4, 12];
const [MICROSCOPE, IMMERSION, POLARISCOPE, UV, AFTERGLOW] = [0, 1, 2, 3, 4], REFRACTOMETER = 9, DICHROSCOPE = 10, SPECTROSCOPE = 11, ANALYSIS = 13, LABORATORY = 3;
// what a sign says about the stones named after it; the same word and colour everywhere
const CLAIM = ['Fits', 'Points to', 'Proves', 'Rules out'], GLOWS = [UV, AFTERGLOW, 12];

const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } } };
const canvas = $('eye'), pin = $('pin'), sayBox = $('say');
let g, T, S, eye = null, trouble = '', screen = 'title', naming = null, verdict = -2, result = null, stone = 0, sayTimer = 0, page = -1, shownFor = -1;
let stereo = false, scaleAt = 0, printed = -1;      // two eyes; where the refractometer's eyepiece points; the stone whose report has been printed
const EYE = 0.075;      // how far each eye looks in from the side, in radians

const has = t => !!((S.tools >> t) & 1);
function save() { store.set(SAVE, Array.from({ length: g.progressCount() }, (_, i) => g.progressGet(i))); }
function progress() { const p = i => g.progressGet(i); return { lessons: p(0), unlocked: p(1), streak: p(2), best: p(3), points: p(4), cases: i => p(6 + i * 2), good: i => p(7 + i * 2) }; }
function say(text) { clearTimeout(sayTimer); sayBox.textContent = text; sayBox.hidden = !text; if (text) sayTimer = setTimeout(() => { sayBox.hidden = true; }, clamp(2 + text.length * 0.06, 3, 12) * 1000); }

// what a sign looks like and means in this gem: the same words would mislead in another
const claim = a => h('span', { className: 'claim c' + a.claim }, h('b', {}, CLAIM[a.claim]), ' ' + a.fits);
const about = (o, s = S.species) => T.obs[o].in[s] || T.obs[o].in.find(Boolean);
// Two reference pictures of a sign, drawn by tools/reference.mjs from the game's own stones. Each list in pics.js holds the kind of stone in each picture.
const pictures = (o, s, named) => { const k = T.obs[o].key, l = PICS[T.species[s].key]?.[k]; return l && h('span', { className: 'pics' + (T.obs[o].tool === 11 ? ' wide' : '') + (T.obs[o].kind === 0 ? ' close' : '') }, l.map((c, i) => { const [cls, when] = [c].flat(), name = T.classes[cls].name + (when ? ', ' + when : ''); return h('span', {}, h('img', { src: picture(`pics/${T.species[s].key}/${k}-${i + 1}.webp`), alt: named ? `${T.obs[o].name}: ${name}` : '', loading: 'lazy', decoding: 'async' }), named && h('small', {}, name)); })); };

// ---------------------------------------------------------------- moving between screens
function open(to) {
  screen = to; body.dataset.screen = to; naming = null; pin.hidden = true; if (to !== 'report') { result = null; verdict = -2; }
  $('title').hidden = to !== 'title'; $('bench').hidden = to === 'title';
  (to === 'title' ? $('herohost') : $('benchhost')).prepend(canvas);
}
const known = () => S.mode !== 1 || screen === 'report';      // lessons, reference stones and signed reports show their readings; at the bench the player reads them off
function begin(start) { start(); stone++; S = g.state(); scaleAt = S.mode === 1 ? within(LOW) : within(g.scaleMiddle()); say(''); body.dataset.tab = 'side'; open('bench'); $('side').scrollTop = 0; $('book').scrollTop = 0; save(); }
const lesson = i => begin(() => g.startLesson(i)), work = i => begin(() => g.startCase(i)), // a known stone with every instrument, so one that they can settle: there is no other laboratory to send it to
  practise = c => begin(() => { for (let k = 0; k < 200; k++) { g.startPractice(c, 1 + Math.floor(Math.random() * 1e6)); if (g.facts().settled) break; } });
// the stone on the first screen: known ones, chosen for their looks
const SHOWN = [[1, 1], [6, 4], [0, 5], [10, 2], [14, 2], [20, 2]];
function home(which = Math.floor(Math.random() * SHOWN.length)) { g.startPractice(...SHOWN[which]); stone++; g.showOff(); say(''); open('title'); }
function sign() {
  result = g.submit(verdict === -1 ? 1 : 0, Math.max(0, verdict)); save(); open('report'); body.dataset.tab = 'side'; $('side').scrollTop = 0; say('');
}

// ---------------------------------------------------------------- the first screen
function drawTitle() {
  const p = progress(), off = !!trouble, quality = store.get(SAVE + '-picture') || 0;
  $('trouble').hidden = !trouble; $('trouble').textContent = trouble;
  $('heroname').hidden = !!trouble; $('heroname').textContent = 'On the stage: ' + T.classes[S.claim].name + '. Drag to turn it.';
  const kinds = s => h('div', { className: 'row' }, T.classes.map((c, i) => c.species === s && button(c.short, () => practise(i), { off, tip: c.name, k: c.key })));
  fill($('lists'),
    h('section', {}, h('h2', {}, 'Lessons'), T.lessons.map((l, i) => h('button', { type: 'button', disabled: off, 'data-k': 'l' + i, onclick: () => { lesson(i); draw(); } }, h('span', {}, `${i + 1}. ${l.title}`), (p.lessons >> i) & 1 ? h('span', { className: 'tick' }, 'Done') : null))),
    h('section', {}, h('h2', {}, 'At the bench'), T.stages.map((n, i) => { const free = i <= p.unlocked; return h('button', { type: 'button', disabled: off || !free, 'data-k': 's' + i, onclick: () => { work(i); draw(); } }, h('span', {}, n), h('small', {}, !free ? `after ${T.needed[i - 1]} sound reports at ${T.stages[i - 1]}` : p.cases(i) ? `${p.good(i)} of ${p.cases(i)} reports sound` : 'New')); }),
      h('p', { className: 'dim' }, `Points ${p.points}. Sound reports in a row: ${p.streak}, best ${p.best}.`),
      h('h2', { className: 'gap' }, OFFLINE ? 'Your offline copy' : 'Play here or offline'), OFFLINE
        ? h('p', { className: 'dim' }, 'This copy needs no internet and keeps its own progress. ', outside(SITE, 'The newest version is on the website.'))
        : [h('p', { className: 'dim' }, 'Pick a lesson or a bench to play on this page. Or download the whole game as one file, under 5 MB, and open it in Chrome, Edge or Firefox on a computer, with or without internet. It starts with your progress so far.'),
          h('button', { type: 'button', className: 'main', 'data-k': 'offline', disabled: saving === 'Preparing the file…', onclick: takeAway }, 'Download to play offline'), h('p', { className: 'dim', role: 'status' }, saving)]),
    h('section', { className: 'wide' }, h('h2', {}, 'Reference collection'), h('p', { className: 'dim' }, 'Known stones to practise on, with every instrument. Not scored.'), T.species.flatMap((s, i) => [h('h3', {}, s.many + ' and lookalikes'), kinds(i)])),
    h('section', { className: 'wide' }, h('div', { className: 'row' }, button('Handbook', () => handbook()), ['Automatic picture', 'Fast', 'Good', 'Finest'].map((n, i) => button(n, () => { store.set(SAVE + '-picture', i); quality_(); }, { on: quality === i })))),
    h('section', { className: 'wide' }, h('h2', {}, 'Create a gem'), h('p', { className: 'dim' }, 'Choose a material and a cut, switch everything such a stone can show on or off, and move what is inside. Then look at it with every instrument. Not scored.'),
      h('button', { type: 'button', className: 'main', 'data-k': 'create', disabled: off, onclick: () => { create(); draw(); } }, h('span', {}, store.get(MADE) ? 'Go on with your gem' : 'Create a gem'))));
}
let saving = '';
async function takeAway() {
  const show = t => { saving = t; if (screen === 'title') drawTitle(); }; show('Preparing the file…');
  try { save(); await makeOffline(SAVE); show('Downloaded. Open the file to play.'); } catch (e) { console.error(e); show('The download did not work. Check the connection and try again.'); }
}
function quality_() { if (eye) eye.full = [matchMedia('(max-width:900px),(pointer:coarse)').matches ? 512 : 768, 512, 768, 1100][store.get(SAVE + '-picture') || 0] || 768; }

// ---------------------------------------------------------------- a gem of your own: the same bench, with the material on the left and what is in it on the right
const MADE = SAVE + '-creation', LASER = 'ruby_laser'; let made = null, grip = null, dragging = true;      // grip: where in the picture the held thing was taken
const makes = () => S.mode === 3 && screen === 'bench', any = () => 1 + Math.floor(Math.random() * 1e6);
const nameOf = t => T.obs[t.obs].name + (made.things.filter(k => k.obs === t.obs).length > 1 ? ` ${t.n + 1}` : '');
function keep() {
  const m = made = g.making();
  store.set(MADE, { kind: T.profiles[m.profile].key, seed: m.seed, cut: T.cuts[m.cut].key, carat: m.carat, on: m.offers.filter(o => o.on && o.how > 1).map(o => T.obs[o.obs].key), moved: m.moved.map(([o, ...at]) => [T.obs[o].key, ...at]) });
}
function create(k = store.get(MADE)) {
  const kind = T.profiles.findIndex(p => p.key === k?.kind), at = key => T.obs.findIndex(o => o.key === key); grip = null;
  begin(() => {
    g.startCreate(Math.max(0, kind), kind < 0 || !Number.isInteger(k.seed) ? any() : k.seed); if (kind < 0) return;
    g.makeClear(); for (const o of (k.on || []).map(at).filter(o => o >= 0).sort((a, b) => T.obs[a].kind - T.obs[b].kind)) g.makeSet(o, 1);
    for (const [o, n, ...p] of k.moved || []) if (at(o) >= 0 && p.length === 3 && p.every(Number.isFinite)) g.makeMoved(at(o), n, ...p);
    g.makeCut(Math.max(0, T.cuts.findIndex(c => c.key === k.cut)), +k.carat || 1.5);
  });
}
// another material keeps the cut and the weight
function material(i) { const m = made, sintered = [m.profile, i].some(p => T.classes[T.profiles[p].cls].key === LASER); g.startCreate(i, m.seed); if (!sintered) g.makeCut(m.cut, m.carat); grip = null; stone++; say(''); keep(); }
// switches one thing, and says what else had to change with it
function toggle(o, on) {
  const was = new Set(made.offers.filter(k => k.on).map(k => k.obs)), scale = made.offers.find(k => k.obs === o).scale; g.makeSet(o, on ? 1 : 0); keep(); grip = null;
  const more = made.offers.filter(k => k.on && !was.has(k.obs) && k.obs !== o), less = made.offers.filter(k => !k.on && was.has(k.obs) && k.obs !== o && k.scale < 0);
  say(more.length ? `This changes with it: ${more.map(k => T.obs[k.obs].name).join('; ')}.` : less.length ? `This goes away with it: ${less.map(k => T.obs[k.obs].name).join('; ')}.` : '');
  const i = T.obs[o]; if (scale < 0 || scale === 100) { if (S.tool !== MICROSCOPE) g.tool(MICROSCOPE); } else { g.showMe(o); if (i.tool === AFTERGLOW) g.lamp(4); if (i.tool === REFRACTOMETER) scaleAt = within(g.scaleMiddle()); }
}
function find(i) {
  const seen = g.findThing(i); grip = seen ? { x: 0, y: 0, half: 0, ax: g.heldAt(0), ay: g.heldAt(1) } : null; dragging = true;
  say(seen ? '' : 'This cannot be seen well from any side in this cut, so the stone lies in the immersion cell.');
}
const instruments = () => [h('h2', {}, 'Instruments'), h('div', { className: 'tools' }, T.tools.map((n, i) => i !== IMMERSION && has(i) && button(n, () => { g.tool(i); naming = null; }, { on: S.tool === i })))];
function drawMaker() {
  const m = made, p = T.profiles[m.profile], c = T.classes[p.cls], cut = T.cuts[m.cut], kinds = T.profiles.map((q, i) => [q, i]).filter(([q]) => q.cls === p.cls);
  const choose = (label, options, go) => h('label', { className: 'choose' }, label, h('select', { 'data-k': label, onchange: e => { go(+e.target.value); draw(); } }, options)), option = (name, value, on) => h('option', { value, selected: on }, name), big = s => s[0].toUpperCase() + s.slice(1);
  const weight = h('span', {}, `Weight: ${m.carat.toFixed(2)} ct`), slide = h('input', { type: 'range', min: 0.2, max: 6, step: 0.05, value: m.carat, 'data-k': 'weight', oninput: e => { grip = null; g.makeCut(m.cut, +e.target.value); weight.textContent = `Weight: ${(+e.target.value).toFixed(2)} ct`; readout(); }, onchange: () => { keep(); draw(); } });
  fill($('side'), h('div', { className: 'parcel' }, h('small', {}, S.sender), h('h2', {}, c.name), h('small', {}, `${S.carat.toFixed(2)} ct, ${S.cut}, ${S.colour}`)),
    choose('Material', T.species.map((s, i) => h('optgroup', { label: s.many + ' and lookalikes' }, T.classes.map((k, j) => k.species === i && option(k.name, j, j === p.cls)))), j => material(T.profiles.findIndex(q => q.cls === j))),
    kinds.length > 1 && choose('Kind', kinds.map(([q, i]) => option(q.name, i, i === m.profile)), material),
    choose('Cut', T.cuts.map((k, i) => option(big(k.name), i, i === m.cut)), i => { grip = null; g.makeCut(i, m.carat); keep(); }), h('p', { className: 'dim' }, c.key === LASER && cut.key !== 'rough' ? 'Research papers describe laser-sintered ruby as an uncut lump. This cut is your own invention.' : cut.about),
    h('label', { className: 'choose' }, weight, slide),
    h('div', { className: 'row' }, button('New arrangement', () => { grip = null; g.makeSeed(any()); keep(); }, { tip: 'The same things in other places' }), button('Start this material again', () => material(m.profile), { tip: 'What such a stone usually shows' }), button('Empty the stone', () => { grip = null; g.makeClear(); keep(); }, { tip: 'Switches off everything that can be switched off' })),
    ...instruments(), h('p', { className: 'dim' }, matchMedia('(pointer:coarse)').matches
      ? 'Drag a thing with one finger to move it. Drag anywhere else to tilt the stone. Two fingers move, magnify and spin it.'
      : 'Drag a thing to move it. Drag anywhere else to tilt the stone. Mouse wheel to focus, with Ctrl to magnify. When a thing is held, the arrow keys move it, and Page Up and Page Down change its depth.'),
    h('div', { className: 'row foot' }, button('Handbook', () => handbook()), button('Leave', () => home())));
}
function drawMade() {
  const m = made, held = m.things[m.held], of = f => m.offers.filter(f), scales = [...new Set(of(o => o.how === 3).map(o => o.scale))];
  const chips = o => { const l = m.things.map((t, i) => [t, i]).filter(([t]) => t.obs === o); return l.length ? h('div', { className: 'row' }, l.map(([t, i], n) => button(l.length > 1 ? (n ? '' : 'Find ') + (n + 1) : 'Find it', () => find(i), { on: m.held === i, tip: 'Turn the microscope to it', k: `f${o}-${n}` }))) : T.obs[o].kind === 1 && h('div', { className: 'row' }, button('Show it', () => { grip = null; g.showMe(o); }, { k: 'f' + o })); };
  const line = o => h('div', { className: 'made' }, o.how === 1 ? h('b', {}, T.obs[o.obs].name) : button(T.obs[o.obs].name, () => toggle(o.obs, !o.on), { on: o.on, small: about(o.obs).look, k: 'o' + o.obs }), !!o.on && chips(o.obs));
  const part = (name, l, note) => l.length > 0 && [h('h2', {}, name), note && h('p', { className: 'dim' }, note), ...l.map(line)];
  const title = s => s === 100 ? 'Colour' : s === UV ? 'Long-wave ultraviolet' : s === UV + 50 ? 'Short-wave ultraviolet' : T.tools[s];
  fill($('book'), h('div', {},
    held && h('div', { className: 'held' }, h('h2', {}, 'Held: ' + nameOf(held)), h('p', {}, held.fixed ? 'This one belongs to the whole stone and cannot be moved.' : held.level ? 'Drag it in the picture. It stays in the glued join.' : 'Drag it in the picture. The wheel “Move deeper” changes its depth. The faces of the stone stop it.'),
      h('div', { className: 'row' }, m.moved.some(t => t[0] === held.obs && t[1] === held.n) && button('Put it back', () => { grip = null; g.putBack(); keep(); }), button('Let go', () => { g.hold(-1); grip = null; }))),
    part('Always in this material', of(o => o.how === 1)), part('Things inside', of(o => o.how === 2 && T.obs[o.obs].kind === 0)), part('The stone as a whole', of(o => o.how === 2 && T.obs[o.obs].kind === 1)),
    scales.map(s => [h('h2', {}, title(s)), h('div', { className: 'names' }, of(o => o.scale === s).map(o => button(T.obs[o.obs].name, () => toggle(o.obs, true), { on: o.on, k: 'o' + o.obs })))]).flat(),
    h('p', { className: 'dim' }, 'An instrument that is not in this list shows the same for every stone of this material.')));
}

// ---------------------------------------------------------------- the bench: left
function drawSide() {
  const c = T.classes[S.claim], out = [];
  if (screen === 'report') return drawReport();
  if (makes()) return drawMaker();
  out.push(h('div', { className: 'parcel' }, h('small', {}, S.sender), h('h2', {}, (S.mode === 1 ? 'Sold as: ' : '') + c.name), h('small', {}, `${S.carat.toFixed(2)} ct, ${S.cut}, ${S.colour}`), S.mode === 0 && h('small', {}, T.lessons[S.lesson].brief)));
  if (S.mode === 0) out.push(h('p', {}, T.lessons[S.lesson].teacher));
  out.push(...instruments());
  if (PICTURED.includes(S.tool)) out.push(h('p', { className: 'dim' }, matchMedia('(pointer:coarse)').matches
    ? 'One finger tilts the stone. Two fingers move, magnify and spin it. Slide the Focus wheel to look deeper. Tap a thing to name it.'
    : 'Drag to tilt, with Shift to spin. Right-drag to move across. Mouse wheel to focus, with Ctrl to magnify. Arrow keys move the lamp. Click a thing to name it.'));
  out.push(h('div', { className: 'row foot' }, button('Handbook', () => handbook()), button('Leave', () => home())));
  fill($('side'), ...out);
}

// ---------------------------------------------------------------- the bench: middle
const range = (label, lo, hi, value, set) => h('label', { className: 'dial' }, label, h('input', { type: 'range', min: lo, max: hi, step: (hi - lo) / 400, value, 'data-k': label, oninput: e => { set(+e.target.value); } }));
function wheel(label, text, turn) {
  const w = h('div', { className: 'wheel', role: 'slider', tabIndex: 0, 'aria-label': label, 'aria-valuenow': 0, 'aria-valuetext': text(), 'data-k': label });
  let last = null, x = 0; const by = d => { turn(d); x += d; w.style.setProperty('--x', x + 'px'); w.setAttribute('aria-valuetext', text()); readout(); };
  w.onpointerdown = e => { last = e.clientX; w.setPointerCapture(e.pointerId); }; w.onpointermove = e => { if (last !== null) { by(e.clientX - last); last = e.clientX; } }; w.onpointerup = w.onpointercancel = () => { last = null; };
  w.onkeydown = e => { const d = { ArrowRight: 8, ArrowUp: 8, ArrowLeft: -8, ArrowDown: -8 }[e.key]; if (d) { by(d); e.preventDefault(); e.stopPropagation(); } };
  return h('div', { className: 'dial' }, label, w);
}
let mag = 0, focus = 0;
// what the camera writes over its picture: magnification, focus and a scale bar of a round length
function readout() {
  const s = g.state(), on = PICTURED.includes(s.tool); mag = s.mag; focus = s.focus; pin.hidden = true; $('osd').hidden = !on; if (!on) return;
  const bar = [2, 1, 0.5, 0.2, 0.1, 0.05].find(v => v <= s.field * 0.5) || 0.05; $('bar').style.width = bar / (2 * s.field) * 100 + '%'; $('barsize').textContent = bar >= 0.1 ? bar + ' mm' : bar * 1000 + ' µm'; $('scalebar').hidden = stereo;
  $('readout').textContent = `${mag.toFixed(0)}×   field ${(2 * s.field).toFixed(1)} mm   focus ${focus >= 0 ? '+' : '−'}${Math.abs(focus).toFixed(2)} mm`; if (grip) showPin(held());
}
function setStereo(on) {
  stereo = on; naming = grip = null; $('stage').classList.toggle('two', on); $('stereo').setAttribute('aria-pressed', String(on));
  if (on) say('Cross your eyes until the two dots on top become three, then look at the picture under the middle one. The left picture is for your right eye.'); else say(''); draw();
}
function drawMiddle() {
  const t = S.tool, pictured = PICTURED.includes(t), box = [], card = $('card');
  $('benchhost').hidden = $('stereo').hidden = !pictured; card.hidden = pictured; card.className = t === ANALYSIS ? 'print' : '';
  if (pictured) {
    if (t === MICROSCOPE) {
      LIGHTS.forEach((n, i) => box.push(button(n, () => g.light(i), { on: S.light === i, tip: 'Key ' + (i + 1) })));
      if (has(IMMERSION)) box.push(button('Immersion cell', () => { grip = null; g.immersion(S.immersion ? 0 : 1); }, { on: S.immersion, tip: "Key I. A liquid close to the stone's own index makes the facets fade, so growth inside shows." }));
      if (S.light === 2 || S.light === 4) box.push(range('Lamp direction', 0, 6.2832, ((S.azimuth % 6.2832) + 6.2832) % 6.2832, v => g.moveLamp(v - g.state().azimuth, 0)), range('Lamp height', 0.15, 1.35, S.elevation, v => g.moveLamp(0, v - g.state().elevation)));
    }
    if (t === POLARISCOPE) box.push(range('Turn the stone', 0, Math.PI, S.polar, v => g.polar(v)), h('p', {}, S.species ? `Tilt the stone, then turn it. Seen along its optic axis even ${T.species[S.species].one} stays dark.` : 'Turn the stone. What stays bright in a diamond is strain, or light off its facets.'));
    if (t === UV) box.push(button('Long wave, 365 nm', () => g.lamp(1), { on: S.lamp === 1 }), button('Short wave, 254 nm', () => g.lamp(2), { on: S.lamp === 2 }));
    if (t === AFTERGLOW) box.push(button('Lamp on', () => g.lamp(2), { on: S.lamp === 2 }), button('Lamp off, and watch', () => g.lamp(4), { on: S.lamp === 4 }), h('span', { id: 'dark' }));
    box.push(wheel('Focus', () => focus.toFixed(2) + ' millimetres', d => g.focus(d / 9)), wheel('Magnify', () => mag.toFixed(0) + ' times', d => { grip = null; g.zoom(1.012 ** d, 0, 0); }), !GLOWS.includes(t) && range('Brightness', 0.4, 3, S.brightness, v => g.brightness(v)),
      button('Turn over', () => { grip = null; g.flip(); }, { tip: 'Key F' }), button('Straighten', () => { grip = null; g.straighten(); }, { tip: 'Key R' }));
    if (makes() && t === MICROSCOPE) { const k = made.things[made.held]; if (k && !k.fixed && !k.level) box.push(wheel('Move deeper', () => nameOf(k), d => { g.moveHeld(0, 0, -d / 300); keep(); })); box.push(button('Dragging moves things', () => { dragging = !dragging; }, { on: dragging, tip: 'Off: dragging always tilts the stone' })); }
    else if (screen === 'bench' && !makes()) box.push(button('Hint', () => say(g.hint()), { tip: S.mode === 1 ? 'Costs 5 points' : 'Free here' }));
    fill(card);
  } else if (t === SPECTROSCOPE) { const c = h('canvas', { width: 760, height: 96, role: 'img', 'aria-label': 'Absorption spectrum' }); spectrum(c, g); fill(card, h('h2', {}, T.tools[t]), c, h('small', { className: 'scale' }, ['700 nm', '600', '500', '400'].map(n => h('span', {}, n)))); }
  else if (t === DICHROSCOPE) { const c = h('canvas', { width: 760, height: 380, className: 'tall', role: 'img', 'aria-label': 'The two windows of the dichroscope' }), paint = () => dichroscope(c, g); paint(); fill(card, h('h2', {}, T.tools[t]), c, range('Turn the dichroscope', 0, Math.PI, S.dichro, v => { g.dichro(v); paint(); })); }
  else if (t === REFRACTOMETER) {
    const c = h('canvas', { width: 1040, height: 600, className: 'tall scan', role: 'img', 'aria-label': 'The scale of the refractometer' }), p = known() && h('p', { className: 'big', role: 'status' });
    const slide = range('Move along the scale', LOW + SPAN / 2, HIGH - SPAN / 2, scaleAt, v => { scaleAt = v; paint(); }), paint = () => { refractometer(c, g, scaleAt); if (p) p.textContent = g.dial(t); }, to = v => { scaleAt = within(v); slide.lastChild.value = scaleAt; paint(); };
    slide.lastChild.step = 0.0005; let last = null; c.onpointerdown = e => { last = e.clientY; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (last !== null) { to(scaleAt - (e.clientY - last) / c.clientHeight * SPAN); last = e.clientY; } }; c.onpointerup = c.onpointercancel = () => { last = null; };
    c.addEventListener('wheel', e => { e.preventDefault(); to(scaleAt + clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1) / 100, -3, 3) * 0.003); }, { passive: false }); paint();
    fill(card, h('h2', {}, T.tools[t]), c, p, slide, range('Turn the stone', 0, Math.PI, S.gemTurn, v => { g.gemTurn(v); paint(); }), h('p', { className: 'dim' }, 'Move along the scale until you find where the dark ends, and read it there. Then turn the stone: does the shadow split into two edges? Dark all the way to 1.81 means that the stone is over the scale.'));
  }
  else if (t === ANALYSIS) {
    const text = g.dial(t), c = h('canvas', { role: 'img', 'aria-label': 'The printed report' }), lines = text.trimEnd().split('\n').length, first = printed !== stone; print(c, text); printed = stone;
    // the text itself for screen readers and for copying
    const sheet = h('div', { className: 'sheet' + (first ? ' feeding' : '') }, c, h('pre', { className: 'unseen' }, text)); sheet.style.setProperty('--lines', lines); fill(card, sheet);
  }
  else fill(card, h('h2', {}, T.tools[t]), h('p', { className: 'big' }, g.dial(t)));
  fill($('controls'), ...box); readout(); if (naming) showPin();
}
function showPin(at = naming) { pin.hidden = Math.max(Math.abs(at.x), Math.abs(at.y)) > 1; pin.style.left = (stereo ? (at.x * 50 + 50) / 2 + at.half * 50 : at.x * 50 + 50) + '%'; pin.style.top = (50 - at.y * 50) + '%'; }
// where the held thing is now: as far from where it was taken as it has moved
const held = () => ({ x: grip.x + g.heldAt(0) - grip.ax, y: grip.y + g.heldAt(1) - grip.ay, half: grip.half }), take = (i, x, y, half) => { g.hold(i); grip = i < 0 ? null : { x, y, half, ax: g.heldAt(0), ay: g.heldAt(1) }; };
// Behind another facet a thing shows a little beside where it was dragged: the ring goes to where it is seen, or away when it is not seen near there.
function ring() {
  if (!grip) return; const { x, y, half } = held(), i = made.held, at = (u, v) => Math.max(Math.abs(u), Math.abs(v)) < 1 && from(half, () => g.thingAt(u, v)) === i;
  for (let d = 0; d < 0.24; d += 0.012) for (let a = 0; a < 6.28; a += d ? 0.012 / d : 7) { const u = x + d * Math.cos(a), v = y + d * Math.sin(a); if (at(u, v)) return take(i, u, v, half); } grip = null;
}

// ---------------------------------------------------------------- the bench: right
function write(o) {
  const kind = T.obs[o].kind, no = kind === 0 ? from(naming.half, () => g.nameAt(naming.x, naming.y, o)) : kind === 1 ? g.nameWhole(o) : g.read(o); naming = null; pin.hidden = true;
  if (no) return say(no);
  $('book').scrollTop = 0; const n = g.state().notes.find(n => n.obs === o); if (!n) return;
  say(S.mode === 1 ? 'Written down.' : n.right ? `Yes. ${CLAIM[about(o).claim]} ${about(o).fits}. ${about(o).meaning}` : 'Not this time. Look again and compare it with the handbook.');
}
function drawBook() {
  if (screen === 'report') return drawThere();
  if (makes()) return drawMade();
  const told = S.mode !== 1, list = naming ? S.picks : S.tool === MICROSCOPE ? S.whole : S.readings, noted = o => S.notes.some(n => n.obs === o);
  const ask = naming ? 'What is that?' : S.tool === MICROSCOPE ? null : S.tool === ANALYSIS ? 'What does the report show?' : 'What do you see?';
  fill($('book'),
    h('div', {}, naming ? null : h('h2', {}, 'Notebook'),
      naming ? null : S.notes.length ? S.notes.map((n, i) => h('p', { className: 'note' }, h('span', { className: told ? (n.right ? 'good' : 'bad') : '' }, T.obs[n.obs].name + (told ? (n.right ? ' (right)' : ' (no)') : '')), button('Cross out', () => g.removeNote(i), { k: 'x' + i }))) : h('p', { className: 'dim' }, 'Nothing written down yet.'),
      ask ? h('h2', { className: 'ask' }, ask) : h('p', {}, `${matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click'} a thing in the stone to name it. Or write down what runs right through the stone:`),
      naming && button('Never mind', () => { naming = null; pin.hidden = true; }),
      h('div', { className: 'names' }, list.map(o => { const b = button(T.obs[o].name, () => write(o), { on: naming ? undefined : noted(o), small: about(o).look, k: 'o' + o }), p = pictures(o, S.species); if (p) b.append(p); return b; }))),
    naming ? null : h('footer', {}, h('h2', {}, 'Your report'),
      h('div', { className: 'row' }, T.classes.map((c, i) => c.species === S.species && !!(c.benches >> S.stage & 1) && button(c.short, () => { verdict = i; }, { on: verdict === i, tip: c.name, k: c.key })), S.stage !== LABORATORY && button('Send to a laboratory', () => { verdict = -1; }, { on: verdict === -1, tip: 'This bench cannot settle it.' })),
      T.classes.some(c => c.key === 'dia_cvd' && c.species === S.species && !(c.benches >> S.stage & 1)) && h('p', { className: 'dim' }, T.cvdNote),
      button('Sign the report', sign, { cls: 'main', off: verdict === -2 })));
}

// ---------------------------------------------------------------- after signing
function drawReport() {
  const r = result, after = S.mode === 0 && h('p', {}, T.lessons[S.lesson].after), next = S.mode === 0 && S.lesson + 1 < T.lessons.length;
  fill($('side'), h('p', { className: 'score ' + (r.good ? 'good' : r.score >= 40 ? '' : 'bad') }, String(r.score)), h('h2', {}, r.headline), h('p', {}, r.detail), r.heat && [h('h2', {}, 'Heated or natural?'), h('p', {}, r.heat)], after,
    h('h2', {}, S.notes.length ? 'What your notes show' : 'No notes: what the parcel paper alone shows'),
    h('div', { className: 'odds' }, r.odds.map((p, i) => [p, i]).filter(([p, i]) => p > 0.005 && T.classes[i].species === S.species).sort((a, b) => b[0] - a[0]).map(([p, i]) => { const e = h('div', { className: i === r.truth ? 'is' : '' }, h('b', {}, p >= 0.995 && (p < 1 || r.fit) ? '>99%' : Math.round(p * 100) + '%'), h('span', {}, T.classes[i].name), h('i')); e.style.setProperty('--p', p * 100 + '%'); return e; })), r.fit && h('p', { className: 'dim' }, r.fit),
    h('div', { className: 'names push' }, S.mode === 1 && button('Next stone', () => work(S.stage), { cls: 'main' }), S.mode === 2 && button('Another of the same kind', () => practise(r.truth), { cls: 'main' }), next && button('Next lesson', () => lesson(S.lesson + 1), { cls: 'main' }),
      h('div', { className: 'row' }, button('Handbook', () => handbook()), button('Back to the start', () => home()))));
}
function drawThere() {
  const r = result;
  fill($('book'), h('div', {}, h('h2', {}, 'What was there'), h('p', { className: 'dim' }, `${matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click'} a line to be shown it.`),
    r.wrong.map(m => h('p', { className: 'bad' }, `You wrote: ${T.obs[m.called].name}. ${m.truth < 0 ? 'It is not in this stone.' : `It was: ${T.obs[m.truth].name}.`}`)),
    r.there.map(({ obs, found }) => { const o = T.obs[obs]; return h('div', { className: 'there' }, button(o.name, () => { g.showMe(obs); if (o.tool === AFTERGLOW) g.lamp(4); if (o.tool === REFRACTOMETER) scaleAt = within(g.scaleMiddle()); }, { small: found ? 'You found it' : '', k: 'o' + obs, cls: found ? 'found' : '' }), claim(about(obs)), h('small', {}, about(obs).meaning)); })));
}

// ---------------------------------------------------------------- the handbook
const ABOUT = [
  'The reference pictures are drawn by the game from its own computed stones, so they show what this microscope shows. They are not photographs from the sources.',
  "Every feature in this game is one that gemologists report. The letters after 'Source' point to the numbered list at the end of this page.",
  'How often a feature turns up is published for some stones and not for others. Where nobody has published a figure, the game uses an estimate in keeping with how strong the sign is said to be.',
  'The growth sectors of early lab-grown diamonds are drawn with a clearer edge than most real stones show, so that they can be seen on a screen. In real stones they are often fainter.',
  'Early lab-grown diamond means stones grown under high pressure from about 1970 to the 1990s: General Electric, Sumitomo, De Beers and the Russian presses.',
  'Laser-sintered ruby is a laboratory ceramic described in research papers: ruby powder fused by a laser in layers. We found no report of it being sold as a gem. The name is sometimes used loosely for flame-fusion ruby, for lead-glass filled ruby, or for old reconstructed ruby.',
  "CVD diamonds cannot be proved at an ordinary bench. At the first three benches, the report therefore has no button for CVD: sending such a stone to a laboratory is the right answer and not a way out. At the last bench you are the laboratory, and there you can name it.",
  "Most emeralds have a filler in their cracks. A microscope can show that a crack is filled. It cannot name the filler: oil or resin takes infrared or Raman analysis. Finding no filler is not proof either, because oil hides well.",
  "For a sapphire, 'no indications of heating' is as far as most reports go. Gentle heating can leave no trace. The one proof on this bench is an unbroken cavity of liquid carbon dioxide, because it would have burst.",
  "Beryllium goes right through a sapphire and shows no edge in most stones. Only a laboratory can measure it, so without one a yellow sapphire with signs of great heat has to be sent on.",
  "A deep-UV imager shows fillers in emerald as blue lines over a red or orange stone. That is published. We found no published pictures of growth patterns in emerald, so the game shows none, and the imager cannot tell a natural emerald from a lab-grown one.",
  "The laboratory reports are made up for each stone. The bands, lines and elements in them, and what they mean, come from the sources. The amounts are typical ones and not measurements of a real stone.",
  'An afterglow is the light a diamond gives after the short-wave lamp goes off. The sources describe two things that surprise people. Some HPHT diamonds look dark while the lamp is on and glow once it is off: 2 of 44 in one study. And some change from blue to yellow-orange as they fade, because the blue part fades more than three times as fast: 13 of 42 in the same study had the orange part. We found no report of a CVD diamond that stays dark under the lamp and glows after it, so the game has none.',
  'Where the afterglow changes colour, the last of the blue goes a little faster in the game than was measured. On a screen the two would mix to gray.',
  'A natural diamond can glow on too, but seldom. Blue diamonds with boron are the best-known case, and so-called chameleon diamonds glow yellow. The game has neither. In some stones the glow after the lamp is brighter here than in life, so that it shows on a screen.',
  'In a gem you create yourself, each material offers only what the sources report for it. That every combination of these has been found in one real stone is not claimed.',
  'The stones are computed, not photographed. The game is for learning and for fun. It does not replace a laboratory report on a real stone.'];
// It opens at the kind of gem on the bench. After that it opens where it was left, until another stone comes: the same page, and each page at the place it was scrolled to.
const places = [];
function handbook(p) {
  const box = $('handbook'), here = screen === 'title' ? -1 : stone; if (box.open) places[page] = $('page').scrollTop;
  const to = p ?? (here >= 0 && here !== shownFor ? S.species : Math.max(0, page)); if (here >= 0) shownFor = here; page = to; drawHandbook();
  if (!box.open) box.showModal(); $('page').scrollTop = places[page] || 0;
}
$('page').onscroll = () => { if ($('handbook').open) places[page] = $('page').scrollTop; };
const outside = (href, text, title = '') => h('a', { href, target: '_blank', rel: 'noopener noreferrer', title }, text);
const src = s => s.split(/\b([RSEBC]\d+b?)\b/).map(k => SOURCES[k]?.[1] ? outside(SOURCES[k][1], k, SOURCES[k][0]) : k);
const jump = id => { const e = $('page').querySelector(`[data-at="${id}"]`), chips = $('page').querySelector('.pins'); if (e) $('page').scrollTop += e.getBoundingClientRect().top - $('page').getBoundingClientRect().top - (chips?.offsetHeight || 0) - 8; };
// one gem: what the microscope shows, then every instrument that tells something about it
function chapter(s) {
  const mine = screen !== 'title' && s === S.species ? S.notes.map(n => n.obs) : [], groups = [];
  const entry = o => { const i = T.obs[o], a = i.in[s], on = mine.includes(o); return h('article', { className: 'entry' + (on ? ' noted' : ''), 'data-at': 'e' + o },
    h('div', {}, h('h3', {}, i.name), on && h('span', { className: 'mark' }, 'In your notebook'), claim(a)),
    h('div', {}, h('p', {}, a.look), h('p', {}, a.meaning), h('small', {}, a.source ? ['Source: ', ...src(a.source)] : 'General gemmology')), pictures(o, s, true) || h('span')); };
  const add = (name, test) => { const l = T.obs.map((o, i) => i).filter(i => T.obs[i].in[s] && test(T.obs[i])); if (l.length) groups.push([name, l]); };
  add('Things inside', o => o.tool === MICROSCOPE && o.kind === 0); add('The stone as a whole', o => o.tool === MICROSCOPE && o.kind === 1);
  T.tools.forEach((n, t) => t > 1 && add(n, o => o.tool === t));
  return [h('div', { className: 'pins' }, h('nav', { className: 'chips', 'aria-label': 'Parts of this page' }, groups.map(([n], i) => h('button', { type: 'button', onclick: () => jump('g' + i) }, n))),
      mine.length ? h('div', { className: 'mine' }, h('b', {}, 'In your notebook'), mine.map(o => h('button', { type: 'button', onclick: () => jump('e' + o) }, T.obs[o].name))) : null),
    h('dl', { className: 'legend' }, [[2, 'it is enough by itself'], [1, 'a strong sign that wants a second one'], [0, 'seen there, but it settles nothing'], [3, 'it is not one of these']].flatMap(([k, what]) => [h('dt', { className: 'claim c' + k }, h('b', {}, CLAIM[k])), h('dd', {}, what)])),
    ...groups.flatMap(([n, l], i) => [h('h2', { 'data-at': 'g' + i }, n), ...l.map(entry)])];
}
function cuts() {
  return [h('p', {}, 'How a stone is cut never tells where it came from. Old shapes are still cut today, and a lab-grown diamond can wear any of them. But a cut is part of what you see, and it changes how easily you can look inside.'),
    ...T.cuts.map(c => h('article', { className: 'entry' }, h('div', {}, h('h3', {}, c.name[0].toUpperCase() + c.name.slice(1)), h('small', {}, c.when)), h('div', {}, h('p', {}, c.about), c.source && h('small', {}, 'Source: ', src(c.source))),
      h('span', { className: 'pics' }, (PICS.cuts?.[c.key] || []).map((k, i) => h('span', {}, h('img', { src: picture(`pics/cuts/${c.key}-${i + 1}.webp`), alt: `${c.name}, ${i ? 'from the side' : 'from above'}`, loading: 'lazy', decoding: 'async' }), h('small', {}, i ? 'From the side' : 'From above'))))))];
}
function drawHandbook() {
  const kinds = T.species.length, lists = [...T.species.map(s => [s.many, s.tag]), ['Cuts', 'C']];
  fill($('pages'), [...T.species.map(s => s.many), 'Cuts', 'About the evidence'].map((n, i) => h('button', { type: 'button', 'aria-pressed': String(page === i), onclick: () => handbook(i) }, n)), h('button', { type: 'button', className: 'close', onclick: () => $('handbook').close() }, 'Close'));
  fill($('page'), ...(page < kinds ? chapter(page) : page === kinds ? cuts()
    : [...ABOUT.map(l => h('p', {}, l)), h('h2', {}, 'Sources'), lists.map(([n, tag]) => { const l = Object.entries(SOURCES).filter(([k]) => k[0] === tag); return [h('h3', {}, `${n} (${tag})`), h('dl', {}, l.flatMap(([k, [t, u]]) => [h('dt', {}, k), h('dd', {}, u ? outside(u, t) : t)]))]; })]));
}

// ---------------------------------------------------------------- drawing
function fill(box, ...kids) { const key = box.contains(document.activeElement) && document.activeElement.dataset.k; box.replaceChildren(...kids.flat(2).filter(k => k != null && k !== false)); if (key) [...box.querySelectorAll('[data-k]')].find(e => e.dataset.k === key)?.focus({ preventScroll: true }); }
function draw() {
  S = g.state(); made = S.mode === 3 ? g.making() : null;
  if (screen === 'title') return drawTitle();
  const list = $('book').firstElementChild, kept = [list?.scrollTop, naming];
  drawSide(); drawMiddle(); drawBook();
  if (draw.naming === kept[1]) $('book').firstElementChild.scrollTop = kept[0] || 0; draw.naming = naming;
  $('tabs').children[1].textContent = screen === 'report' ? 'What was there' : makes() ? 'What is in it' : `Notebook${S.notes.length ? ` (${S.notes.length})` : ''}`; $('tabs').children[0].textContent = screen === 'report' ? 'Report' : makes() ? 'Material and tools' : 'Stone and tools';
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', String(b.dataset.tab === body.dataset.tab));
}
let before = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - before) / 1000); before = now; g.tick(dt);
  const s = S, pictured = PICTURED.includes(s.tool);
  $('wait').hidden = !(eye && !eye.ready && screen !== 'title' && pictured && !trouble);
  if (s.tool === AFTERGLOW && s.lamp === 4) { const d = $('dark'); if (d) d.textContent = g.state().lampSeconds.toFixed(0) + ' s in the dark'; }
  if (eye?.ready && pictured && !document.hidden) try { eye.frame(g.version(), [stone, s.tool, s.lamp, s.light, s.immersion, twin()].join(), side => from(twin() ? 1 - side : -1, g.scene), g.exposure(), now, twin()); } catch (e) { broken(e); }
}
function broken(e) {
  console.error(e); eye = null;
  trouble = /no-webgl2|no-float/.test(e.message) ? 'This browser or graphics card cannot draw the stones: the game needs WebGL 2 with floating-point pictures. An up-to-date Chrome, Edge, Firefox or Safari on another device should work.' : 'The stones cannot be drawn on this graphics card. Another browser or device may work.';
  if (screen !== 'title') home(0); draw();
}

// Two eyes: the right eye's picture is in the left half (0), the left eye's in the right half (1), for crossed eyes. Anything asked of the rules from a half is asked with that eye.
const twin = () => stereo && screen !== 'title';
function from(half, ask) { if (!twin() || half < 0) return ask(); g.eye(half === 0 ? EYE : -EYE); try { return ask(); } finally { g.eye(0); } }

// ---------------------------------------------------------------- pointer, wheel and keys on the stone
const field = (e, stay) => { const r = canvas.getBoundingClientRect(), two = twin(), u = (e.clientX - r.left) / r.width * (two ? 2 : 1), half = stay ?? (two && u >= 1 ? 1 : 0); return { x: (u - half) * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2, half }; };
const down = new Map(); let travelled = 0, most = 0;
// the thing under the pointer in a gem of your own, when dragging moves things
const grabbed = e => { if (down.size || e.button !== 0 || !dragging || !makes() || S.tool !== MICROSCOPE) return -1; const p = field(e), i = from(p.half, () => g.thingAt(p.x, p.y)); return i < 0 || made.things[i].fixed ? -1 : i; };
canvas.onpointerdown = e => { if (!down.size) { travelled = 0; most = 0; } down.set(e.pointerId, { ...field(e), sx: e.clientX, sy: e.clientY, b: e.button, thing: grabbed(e) }); most = Math.max(most, down.size); canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => {
  const p = down.get(e.pointerId); if (!p) return; const q = field(e, p.half), dx = q.x - p.x, dy = q.y - p.y; travelled += Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
  const was = [...down.values()].map(k => ({ ...k })); Object.assign(p, q, { sx: e.clientX, sy: e.clientY }); if (travelled < 6) return;
  if (p.thing >= 0 && down.size === 1 && most === 1) {
    if (!p.taken) { take(p.thing, q.x - dx, q.y - dy, q.half); p.taken = true; draw(); }
    const at = held(); g.moveHeld(q.x - at.x, q.y - at.y, 0); return readout();      // measured from where it was taken: a thing held up by a face follows again as soon as it can
  }
  grip = null;
  if (down.size >= 2) {
    const is = [...down.values()], mid = l => [(l[0].x + l[1].x) / 2, (l[0].y + l[1].y) / 2], gap = l => [l[1].x - l[0].x, l[1].y - l[0].y], [a, b, c, d] = [mid(was), mid(is), gap(was), gap(is)];
    g.pan(b[0] - a[0], b[1] - a[1]); g.zoom(clamp(Math.hypot(...d) / Math.max(0.05, Math.hypot(...c)), 0.7, 1.4), b[0], b[1]); let t = Math.atan2(d[1], d[0]) - Math.atan2(c[1], c[0]); t -= Math.round(t / 6.2832) * 6.2832; g.turn(0, 0, t);
  } else if (most > 1) return;      // the last finger of a pinch does not tilt
  else if (p.b === 2 || p.b === 1) g.pan(dx, dy); else if (e.shiftKey) g.turn(0, 0, dx * 1.6); else { const k = 0.7 * clamp(Math.sqrt(20 / (mag || 20)), 0.35, 1); g.turn(dx * k, dy * k, 0); }
  if (naming) { naming = null; draw(); } if (screen !== 'title') readout();
};
canvas.onpointerup = e => { const p = down.get(e.pointerId); down.delete(e.pointerId); if (p?.taken) { keep(); ring(); draw(); } if (p && most === 1 && p.b === 0 && travelled < 6) point(field(e)); };
canvas.onpointercancel = e => { down.delete(e.pointerId); travelled = 99; };
canvas.oncontextmenu = e => e.preventDefault();
function point({ x, y, half = 0 }) {
  if (screen !== 'bench' || Math.max(Math.abs(x), Math.abs(y)) >= 1) return;
  if (makes()) {
    if (S.tool !== MICROSCOPE) return say('Things inside the stone are moved at the microscope.');
    take(from(half, () => g.thingAt(x, y)), x, y, half); say(''); return draw();
  }
  if (S.tool !== MICROSCOPE) return say('Things inside the stone are named at the microscope.');
  const k = from(half, () => g.pick(x, y)); naming = null; pin.hidden = true;
  if (k.stone && !k.hit) say('Nothing there but stone.'); else if (k.no) say(k.no); else if (k.hit) { naming = { x, y, half }; say(''); body.dataset.tab = 'book'; }
  draw(); if (naming) { $('book').scrollTop = 0; $('book').firstElementChild.scrollTop = 0; }
}
canvas.addEventListener('wheel', e => {
  if (screen === 'title') return; e.preventDefault(); const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, d = -(e.deltaY || e.deltaX) * unit;
  if (e.ctrlKey || e.metaKey) { const f = field(e); grip = null; g.zoom(1.15 ** clamp(d / (Math.abs(d) < 50 ? 12 : 100), -3, 3), f.x, f.y); } else g.focus(clamp(d / 100, -3, 3) * (e.shiftKey ? 0.35 : 1.5));
  if (naming) { naming = null; draw(); } readout();
}, { passive: false });
addEventListener('keydown', e => {
  if (e.key === 'Escape' && made && made.held >= 0 && !$('handbook').open) { g.hold(-1); grip = null; return draw(); }
  if (e.key === 'Escape' && naming) { naming = null; pin.hidden = true; return draw(); }
  if (screen === 'title' || $('handbook').open || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(), arrow = { arrowleft: [0.08, 0], arrowright: [-0.08, 0], arrowup: [0, 0.05], arrowdown: [0, -0.05] }[k];
  const push = makes() && made.held >= 0 && S.tool === MICROSCOPE && { arrowleft: [-0.03, 0, 0], arrowright: [0.03, 0, 0], arrowup: [0, 0.03, 0], arrowdown: [0, -0.03, 0], pageup: [0, 0, 0.03], pagedown: [0, 0, -0.03] }[k];
  if (push) { g.moveHeld(...push); e.preventDefault(); keep(); ring(); return draw(); }
  if ('fri'.includes(k)) grip = null;
  if (k >= '1' && k <= '5') g.light(+k - 1); else if (k === 'f') g.flip(); else if (k === 'r') g.straighten(); else if (k === 'i' && has(IMMERSION)) g.immersion(S.immersion ? 0 : 1); else if (k === 's' && PICTURED.includes(S.tool)) return setStereo(!stereo); else if (arrow) { g.moveLamp(...arrow); e.preventDefault(); } else return;
  naming = null; draw();
});
$('tabs').onclick = e => { const t = e.target.dataset.tab; if (t) { body.dataset.tab = t; draw(); } };
sayBox.onclick = () => say('');
$('stereo').onclick = () => setStereo(!stereo);
$('handbook').onclick = e => { if (e.target === $('handbook')) $('handbook').close(); };
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (eye) eye.ready = false; });
canvas.addEventListener('webglcontextrestored', () => { if (eye) { eye.reset(); eye.build().catch(broken); } });

// ---------------------------------------------------------------- start
try {
  g = await loadRules(offlineRules()); T = g.statics();
  const kept = store.get(SAVE) || OFFLINE?.save;      // an offline copy starts with the progress it was downloaded with
  // a save from before a new kind of stone was added is shorter: new kinds count at the end
  // Everyone's bench progress started again on 29 December 2026: from a save older than that only the lessons and the place in the row of stones are kept
  if (Array.isArray(kept) && kept.length >= 42 && kept.length <= g.progressCount() && kept.every(Number.isInteger)) kept.forEach((v, i) => { if (store.get(SAVE + '-version') >= 2 || !store.get(SAVE) || i === 0 || i === 5) g.progressSet(i, v); });
  else g.progressSet(5, 1 + Math.floor(Math.random() * 1e6));      // where this player's row of stones starts
  save(); store.set(SAVE + '-version', 2);
  S = g.state(); home(); S = g.state();
  try { eye = new Eyepiece(canvas); quality_(); eye.build().catch(broken); } catch (e) { broken(e); }
  draw(); requestAnimationFrame(loop);
  if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__gi = { g, T, get eye() { return eye; }, get state() { return S = g.state(); }, get result() { return result; }, get screen() { return screen; }, get stereo() { return stereo; }, setStereo, get scaleAt() { return scaleAt; }, home, lesson, work, practise, create, point, get made() { return made; }, get grip() { return grip && held(); },  sign: v => { verdict = v; sign(); draw(); }, draw, start(f) { begin(f); draw(); } };
} catch (e) { console.error(e); $('trouble').hidden = false; $('trouble').textContent = 'The game did not load. Check the connection and reload the page.'; }
